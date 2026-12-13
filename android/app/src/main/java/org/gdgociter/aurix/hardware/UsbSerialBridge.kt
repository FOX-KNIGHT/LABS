package org.gdgociter.aurix.hardware

import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.hardware.usb.UsbDevice
import android.hardware.usb.UsbManager
import android.os.Build
import com.hoho.android.usbserial.driver.UsbSerialPort
import com.hoho.android.usbserial.driver.UsbSerialProber
import com.hoho.android.usbserial.util.SerialInputOutputManager
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import java.nio.charset.StandardCharsets
import java.time.LocalTime
import java.time.format.DateTimeFormatter

data class UsbDeviceSummary(
    val deviceId: Int,
    val title: String,
    val vendorId: Int,
    val productId: Int,
    val hasPermission: Boolean,
)

class UsbSerialBridge(context: Context) {
    private val appContext = context.applicationContext
    private val usbManager = appContext.getSystemService(Context.USB_SERVICE) as UsbManager
    private val timeFmt = DateTimeFormatter.ofPattern("HH:mm:ss")

    private val _devices = MutableStateFlow<List<UsbDeviceSummary>>(emptyList())
    val devices: StateFlow<List<UsbDeviceSummary>> = _devices.asStateFlow()

    private val _connectedLabel = MutableStateFlow<String?>(null)
    val connectedLabel: StateFlow<String?> = _connectedLabel.asStateFlow()

    private val _baudRate = MutableStateFlow(115200)
    val baudRate: StateFlow<Int> = _baudRate.asStateFlow()

    private val _lines = MutableStateFlow(
        listOf(
            "[AURIX] USB-OTG Serial Monitor ready (CP2102 / CH340 / FTDI / CDC).",
            "[AURIX] Plug an ESP32 over USB-C OTG to stream hardware logs, or use Local Loopback below.",
        ),
    )
    val lines: StateFlow<List<String>> = _lines.asStateFlow()

    private var activePort: UsbSerialPort? = null
    private var ioManager: SerialInputOutputManager? = null
    private var lineBuffer = StringBuilder()

    private val permissionAction = "${appContext.packageName}.USB_PERMISSION"
    private val receiver = object : BroadcastReceiver() {
        override fun onReceive(ctx: Context?, intent: Intent?) {
            if (intent?.action == permissionAction) {
                refreshDevices()
                val granted = intent.getBooleanExtra(UsbManager.EXTRA_PERMISSION_GRANTED, false)
                val device: UsbDevice? = if (Build.VERSION.SDK_INT >= 33) {
                    intent.getParcelableExtra(UsbManager.EXTRA_DEVICE, UsbDevice::class.java)
                } else {
                    @Suppress("DEPRECATION")
                    intent.getParcelableExtra(UsbManager.EXTRA_DEVICE)
                }
                if (granted && device != null) openDevice(device.deviceId)
                else appendLine("[AURIX] USB permission denied.")
            } else if (intent?.action == UsbManager.ACTION_USB_DEVICE_ATTACHED || intent?.action == UsbManager.ACTION_USB_DEVICE_DETACHED) {
                refreshDevices()
            }
        }
    }

    init {
        val filter = IntentFilter().apply {
            addAction(permissionAction)
            addAction(UsbManager.ACTION_USB_DEVICE_ATTACHED)
            addAction(UsbManager.ACTION_USB_DEVICE_DETACHED)
        }
        if (Build.VERSION.SDK_INT >= 33) {
            appContext.registerReceiver(receiver, filter, Context.RECEIVER_NOT_EXPORTED)
        } else {
            appContext.registerReceiver(receiver, filter)
        }
        refreshDevices()
    }

    fun setBaudRate(rate: Int) {
        _baudRate.value = rate
    }

    fun refreshDevices() {
        val drivers = UsbSerialProber.getDefaultProber().findAllDrivers(usbManager)
        _devices.value = drivers.map { drv ->
            val d = drv.device
            UsbDeviceSummary(
                deviceId = d.deviceId,
                title = d.productName ?: "USB-UART (${d.vendorId}:${d.productId})",
                vendorId = d.vendorId,
                productId = d.productId,
                hasPermission = usbManager.hasPermission(d),
            )
        }
    }

    fun connectOrRequest(deviceId: Int) {
        val drivers = UsbSerialProber.getDefaultProber().findAllDrivers(usbManager)
        val driver = drivers.firstOrNull { it.device.deviceId == deviceId } ?: return
        if (!usbManager.hasPermission(driver.device)) {
            val pi = PendingIntent.getBroadcast(
                appContext,
                0,
                Intent(permissionAction).setPackage(appContext.packageName),
                PendingIntent.FLAG_MUTABLE,
            )
            usbManager.requestPermission(driver.device, pi)
            return
        }
        openDevice(deviceId)
    }

    private fun openDevice(deviceId: Int) {
        disconnect()
        val drivers = UsbSerialProber.getDefaultProber().findAllDrivers(usbManager)
        val driver = drivers.firstOrNull { it.device.deviceId == deviceId } ?: return
        val conn = usbManager.openDevice(driver.device) ?: run {
            appendLine("[ERR] Failed to open USB interface.")
            return
        }
        runCatching {
            val port = driver.ports.first()
            port.open(conn)
            port.setParameters(_baudRate.value, 8, UsbSerialPort.STOPBITS_1, UsbSerialPort.PARITY_NONE)
            activePort = port
            val io = SerialInputOutputManager(
                port,
                object : SerialInputOutputManager.Listener {
                    override fun onNewData(data: ByteArray) {
                        val text = String(data, StandardCharsets.UTF_8)
                        lineBuffer.append(text)
                        var nl = lineBuffer.indexOf("\n")
                        while (nl >= 0) {
                            val ln = lineBuffer.substring(0, nl).trimEnd('\r')
                            lineBuffer.delete(0, nl + 1)
                            if (ln.isNotEmpty()) appendLine(ln)
                            nl = lineBuffer.indexOf("\n")
                        }
                    }

                    override fun onRunError(e: Exception) {
                        appendLine("[DISC] ${e.message ?: "USB serial disconnected"}")
                        disconnect()
                    }
                },
            )
            ioManager = io
            io.start()
            _connectedLabel.value = "${driver.device.productName ?: "ESP32 USB"} @ ${_baudRate.value}"
            appendLine("[OK] Connected to ${_connectedLabel.value}")
        }.onFailure {
            appendLine("[ERR] ${it.message}")
            disconnect()
        }
    }

    fun send(command: String) {
        val clean = command.trimEnd('\r', '\n')
        if (clean.isEmpty()) return
        appendLine("> $clean")
        val port = activePort
        if (port != null) {
            runCatching { port.write("$clean\r\n".toByteArray(StandardCharsets.UTF_8), 500) }
                .onFailure { appendLine("[TX ERR] ${it.message}") }
        } else {
            // Helpful built-in loopback test mode when testing bench commands offline without OTG cable
            val reply = when {
                clean.equals("AT", true) -> "OK (baud=${_baudRate.value}, local loopback)"
                clean.equals("PINOUT", true) -> "SDA=GPIO21 SCL=GPIO22 SCK=18 MISO=19 MOSI=23 SS=5 ADC1=32..39"
                clean.equals("TEMP", true) -> "DS18B20=24.6 C | BME280=1012.4 hPa | VBAT=4.08 V"
                clean.equals("SIMULATE BROWNOUT", true) -> {
                    appendLine("rst:0xf (BROWNOUT_RESET),boot:0x13 (SPI_FAST_FLASH_BOOT)")
                    "Brownout detector was triggered"
                }
                clean.equals("PANIC", true) -> {
                    appendLine("Guru Meditation Error: Core  1 panic'ed (LoadProhibited). Exception was unhandled.")
                    "Backtrace: 0x400d12a4:0x3ffb1f50 0x400d139c:0x3ffb1f70"
                }
                clean.equals("ADC2", true) -> "Wi-Fi started: ADC2 pins busy; MQ2 AO = 0 on GPIO13"
                else -> "ECHO: $clean"
            }
            appendLine("< $reply")
        }
    }

    fun injectSampleCrash(kind: String) {
        when (kind) {
            "brownout" -> send("SIMULATE BROWNOUT")
            "panic" -> send("PANIC")
            else -> send("ADC2")
        }
    }

    fun exportLogText(): String = _lines.value.joinToString("\n")

    fun clearLog() {
        _lines.value = emptyList()
    }

    fun disconnect() {
        runCatching { ioManager?.stop() }
        runCatching { activePort?.close() }
        ioManager = null
        activePort = null
        _connectedLabel.value = null
    }

    private fun appendLine(msg: String) {
        val ts = LocalTime.now().format(timeFmt)
        _lines.value = (_lines.value + "[$ts] $msg").takeLast(250)
    }
}

