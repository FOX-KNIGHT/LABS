@preconcurrency import CoreBluetooth
import Foundation
import Network
import Observation

public struct BlePeripheralItem: Identifiable, Sendable, Hashable {
    public let id: UUID
    public let name: String
    public let rssi: Int
}

@Observable
@MainActor
public final class BleTcpSerialService: NSObject {
    public var mode: String = "loopback" // loopback | tcp | ble
    public var baudRate: Int = 115200
    public var tcpHost: String = "192.168.4.1"
    public var tcpPort: String = "23"
    public var connectedLabel: String?
    public var bleDevices: [BlePeripheralItem] = []
    public var isScanningBle = false
    public var lines: [String] = [
        "[AURIX iOS] Serial Telemetry Console ready (Wi-Fi TCP, BLE Nordic UART, & Local Loopback).",
        "[AURIX iOS] Connect directly over ESP32 SoftAP/Wi-Fi TCP or CoreBluetooth NUS, or test commands below.",
    ]

    private var centralManager: CBCentralManager?
    private var peripherals: [UUID: CBPeripheral] = [:]
    private var activePeripheral: CBPeripheral?
    private var txCharacteristic: CBCharacteristic?
    private var tcpConnection: NWConnection?

    nonisolated(unsafe) private static let nusService = CBUUID(string: "6E400001-B5A3-F393-E0A9-E50E24DCCA9E")
    nonisolated(unsafe) private static let nusRx = CBUUID(string: "6E400002-B5A3-F393-E0A9-E50E24DCCA9E")
    nonisolated(unsafe) private static let nusTx = CBUUID(string: "6E400003-B5A3-F393-E0A9-E50E24DCCA9E")

    public func startBleScan() {
        bleDevices.removeAll()
        isScanningBle = true
        if centralManager == nil {
            centralManager = CBCentralManager(delegate: self, queue: nil)
        } else if centralManager?.state == .poweredOn {
            centralManager?.scanForPeripherals(withServices: nil)
            append("[BLE] Scanning nearby ESP32 / Nordic UART devices...")
        }
    }

    public func stopBleScan() {
        centralManager?.stopScan()
        isScanningBle = false
    }

    public func connectBle(_ id: UUID) {
        stopBleScan()
        guard let p = peripherals[id] else { return }
        activePeripheral = p
        p.delegate = self
        centralManager?.connect(p)
        append("[BLE] Connecting to \(p.name ?? id.uuidString)...")
    }

    public func connectTcp() {
        disconnect()
        guard let portNum = UInt16(tcpPort.trimmingCharacters(in: .whitespaces)),
              let port = NWEndpoint.Port(rawValue: portNum) else {
            append("[TCP ERR] Invalid port.")
            return
        }
        let host = NWEndpoint.Host(tcpHost.trimmingCharacters(in: .whitespaces))
        let conn = NWConnection(host: host, port: port, using: .tcp)
        tcpConnection = conn
        conn.stateUpdateHandler = { [weak self] (st: NWConnection.State) in
            Task { @MainActor [weak self] in
                guard let service = self else { return }
                switch st {
                case .ready:
                    service.connectedLabel = "TCP \(host):\(portNum)"
                    service.append("[TCP] Connected to \(host):\(portNum)")
                    service.receiveTcpLoop()
                case .failed(let err):
                    service.append("[TCP ERR] \(err.localizedDescription)")
                    service.disconnect()
                case .cancelled:
                    service.connectedLabel = nil
                default:
                    break
                }
            }
        }
        conn.start(queue: .main)
    }

    private func receiveTcpLoop() {
        tcpConnection?.receive(minimumIncompleteLength: 1, maximumLength: 4096) { [weak self] data, _, isComplete, err in
            Task { @MainActor in
                if let data, let text = String(data: data, encoding: .utf8) {
                    for line in text.split(separator: "\n") {
                        self?.append(String(line).trimmingCharacters(in: .newlines))
                    }
                }
                if err == nil && !isComplete {
                    self?.receiveTcpLoop()
                }
            }
        }
    }

    public func send(_ cmd: String) {
        let clean = cmd.trimmingCharacters(in: .newlines)
        guard !clean.isEmpty else { return }
        append("> \(clean)")
        if mode == "tcp", let conn = tcpConnection, let data = "\(clean)\r\n".data(using: .utf8) {
            conn.send(content: data, completion: .contentProcessed { _ in })
            return
        }
        if mode == "ble", let p = activePeripheral, let char = txCharacteristic, let data = "\(clean)\n".data(using: .utf8) {
            p.writeValue(data, for: char, type: .withResponse)
            return
        }
        switch clean.uppercased() {
        case "AT":
            append("< OK (baud=\(baudRate), mode=\(mode))")
        case "PINOUT":
            append("< SDA=GPIO21 SCL=GPIO22 SCK=18 MISO=19 MOSI=23 SS=5 ADC1=32..39")
        case "TEMP":
            append("< DS18B20=24.6 C | BME280=1012.4 hPa | VBAT=4.08 V")
        case "SIMULATE BROWNOUT":
            append("rst:0xf (BROWNOUT_RESET),boot:0x13 (SPI_FAST_FLASH_BOOT)")
            append("Brownout detector was triggered")
        case "PANIC":
            append("Guru Meditation Error: Core  1 panic'ed (LoadProhibited). Exception was unhandled.")
            append("Backtrace: 0x400d12a4:0x3ffb1f50 0x400d139c:0x3ffb1f70")
        case "ADC2":
            append("Wi-Fi started: ADC2 pins (GPIO0/2/4/12-15/25-27) busy; MQ2 AO = 0 on GPIO13")
        default:
            append("< ECHO: \(clean)")
        }
    }

    public func injectSampleCrash(_ kind: String) {
        if kind == "brownout" {
            send("SIMULATE BROWNOUT")
        } else if kind == "panic" {
            send("PANIC")
        } else {
            send("ADC2")
        }
    }

    public func exportLogText() -> String {
        lines.joined(separator: "\n")
    }

    public func disconnect() {
        tcpConnection?.cancel()
        tcpConnection = nil
        if let p = activePeripheral {
            centralManager?.cancelPeripheralConnection(p)
        }
        activePeripheral = nil
        txCharacteristic = nil
        connectedLabel = nil
    }

    public func clearLog() {
        lines.removeAll()
    }

    private func append(_ text: String) {
        let df = DateFormatter()
        df.dateFormat = "HH:mm:ss"
        lines.append("[\(df.string(from: Date()))] \(text)")
        if lines.count > 250 { lines.removeFirst(lines.count - 250) }
    }
}

extension BleTcpSerialService: CBCentralManagerDelegate {
    nonisolated public func centralManagerDidUpdateState(_ central: CBCentralManager) {
        Task { @MainActor in
            if central.state == .poweredOn && isScanningBle {
                central.scanForPeripherals(withServices: nil)
                append("[BLE] Radio powered on, scanning...")
            }
        }
    }

    nonisolated public func centralManager(_ central: CBCentralManager, didDiscover peripheral: CBPeripheral, advertisementData: [String: Any], rssi RSSI: NSNumber) {
        let id = peripheral.identifier
        let name = peripheral.name ?? (advertisementData[CBAdvertisementDataLocalNameKey] as? String) ?? "BLE Device"
        let rssi = RSSI.intValue
        Task { @MainActor in
            peripherals[id] = peripheral
            if !bleDevices.contains(where: { $0.id == id }) {
                bleDevices.append(BlePeripheralItem(id: id, name: name, rssi: rssi))
            }
        }
    }

    nonisolated public func centralManager(_ central: CBCentralManager, didConnect peripheral: CBPeripheral) {
        Task { @MainActor in
            connectedLabel = "BLE \(peripheral.name ?? "ESP32")"
            append("[BLE] Connected. Discovering UART services...")
            peripheral.discoverServices([Self.nusService])
        }
    }
}

extension BleTcpSerialService: CBPeripheralDelegate {
    nonisolated public func peripheral(_ peripheral: CBPeripheral, didDiscoverServices error: Error?) {
        let svcs = peripheral.services ?? []
        for s in svcs {
            peripheral.discoverCharacteristics([Self.nusRx, Self.nusTx], for: s)
        }
    }

    nonisolated public func peripheral(_ peripheral: CBPeripheral, didDiscoverCharacteristicsFor service: CBService, error: Error?) {
        let chars = service.characteristics ?? []
        Task { @MainActor in
            for c in chars {
                if c.uuid == Self.nusRx { txCharacteristic = c }
                if c.uuid == Self.nusTx { peripheral.setNotifyValue(true, for: c) }
            }
        }
    }

    nonisolated public func peripheral(_ peripheral: CBPeripheral, didUpdateValueFor characteristic: CBCharacteristic, error: Error?) {
        guard let data = characteristic.value, let msg = String(data: data, encoding: .utf8) else { return }
        Task { @MainActor in
            append(msg.trimmingCharacters(in: .newlines))
        }
    }
}
