package org.gdgociter.aurix

import android.app.Application
import org.gdgociter.aurix.data.AurixRepository
import org.gdgociter.aurix.hardware.UsbSerialBridge
import org.gdgociter.aurix.model.AurixContentBundle

class AurixApplication : Application() {
    lateinit var content: AurixContentBundle
        private set
    lateinit var repository: AurixRepository
        private set
    lateinit var usbBridge: UsbSerialBridge
        private set

    override fun onCreate() {
        super.onCreate()
        content = AurixContentBundle.loadFromAssets(this)
        repository = AurixRepository(this, content)
        usbBridge = UsbSerialBridge(this)
    }
}
