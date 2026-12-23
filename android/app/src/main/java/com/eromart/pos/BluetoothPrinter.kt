package com.eromart.pos

import android.Manifest
import android.annotation.SuppressLint
import android.bluetooth.BluetoothClass
import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothManager
import android.bluetooth.BluetoothSocket
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import android.os.SystemClock
import android.util.Log
import androidx.core.content.ContextCompat
import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.util.UUID
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

/** Sends ready-made ESC/POS bytes to a receipt printer paired in Android's Bluetooth settings. */
@SuppressLint("MissingPermission") // Every entry point checks `allowed` first.
class BluetoothPrinter(private val context: Context) {
    // One thread, so receipts print whole and in order.
    private val jobs = Executors.newSingleThreadExecutor()
    private val watchdog = Executors.newSingleThreadScheduledExecutor()
    private val adapter get() = context.getSystemService(BluetoothManager::class.java)?.adapter

    val allowed: Boolean
        get() = Build.VERSION.SDK_INT < Build.VERSION_CODES.S || ContextCompat.checkSelfPermission(
            context, Manifest.permission.BLUETOOTH_CONNECT,
        ) == PackageManager.PERMISSION_GRANTED

    /** What the settings page needs to know, as JSON, with likely printers listed first. */
    fun state(): String {
        val adapter = adapter
        val on = adapter != null && allowed && adapter.isEnabled
        val devices = JSONArray()
        if (adapter != null && on) {
            adapter.bondedDevices.orEmpty()
                // Receipt printers use Bluetooth Classic. A low-energy-only device cannot take these jobs.
                .filter { it.type != BluetoothDevice.DEVICE_TYPE_LE }
                .map { Triple(it.name ?: it.address, it.address, isPrinter(it)) }
                .sortedWith(compareBy({ !it.third }, { it.first.lowercase() }))
                .forEach { (name, address, printer) ->
                    devices.put(JSONObject().put("name", name).put("address", address).put("printer", printer))
                }
        }
        return JSONObject().put("supported", adapter != null).put("allowed", allowed).put("on", on)
            .put("devices", devices).toString()
    }

    private fun isPrinter(device: BluetoothDevice) =
        device.bluetoothClass?.majorDeviceClass == BluetoothClass.Device.Major.IMAGING

    /**
     * Waits [pauseMs] after each kilobyte and stays connected for at least [printMs]; see printTiming in
     * bluetooth-printer.mjs. Calls [done] on a background thread with an empty string, or a problem code
     * the register explains.
     */
    fun print(address: String, data: ByteArray, pauseMs: Long, printMs: Long, done: (String) -> Unit) {
        jobs.execute {
            done(
                try {
                    send(address, data, pauseMs, printMs)
                } catch (error: Exception) {
                    Log.w(TAG, "Receipt printing failed", error)
                    "write"
                },
            )
        }
    }

    private fun send(address: String, data: ByteArray, pauseMs: Long, printMs: Long): String {
        if (!allowed) return "permission"
        val adapter = adapter
        if (adapter == null || !adapter.isEnabled) return "off"
        val device = adapter.bondedDevices.orEmpty().firstOrNull { it.address == address } ?: return "unpaired"
        val socket = connect(device) ?: return "connect"
        socket.use {
            val output = it.outputStream
            val started = SystemClock.elapsedRealtime()
            // Low-cost printers drop data that arrives faster than they print, so keep to their pace.
            for (start in data.indices step CHUNK_BYTES) {
                // A printer that is out of paper can stay connected but stop reading, and a write has no time
                // limit of its own. Closing the connection ends it, so later receipts are not held up.
                val stalled = watchdog.schedule({ runCatching { it.close() } }, STALL_MS, TimeUnit.MILLISECONDS)
                try {
                    output.write(data, start, minOf(CHUNK_BYTES, data.size - start))
                    output.flush()
                } finally {
                    stalled.cancel(false)
                }
                Thread.sleep(pauseMs)
            }
            // Closing discards whatever the printer has not taken yet, so give a slow one time to catch up.
            Thread.sleep(maxOf(CLOSE_PAUSE_MS, printMs - (SystemClock.elapsedRealtime() - started)))
        }
        return ""
    }

    /** Only connecting is retried. Repeating a write could print the same receipt twice. */
    private fun connect(device: BluetoothDevice): BluetoothSocket? {
        val attempts = listOf(
            { device.createRfcommSocketToServiceRecord(SERIAL_PORT) },
            { device.createInsecureRfcommSocketToServiceRecord(SERIAL_PORT) },
        )
        for (open in attempts) {
            var socket: BluetoothSocket? = null
            try {
                socket = open()
                socket.connect()
                return socket
            } catch (error: IOException) {
                Log.w(TAG, "The printer did not accept a connection", error)
                runCatching { socket?.close() }
                Thread.sleep(RETRY_PAUSE_MS)
            }
        }
        return null
    }

    /** Lets a receipt that is already printing finish. */
    fun close() {
        // The watchdog must outlive that receipt, so the last job stops it.
        jobs.execute { watchdog.shutdown() }
        jobs.shutdown()
    }

    private companion object {
        const val TAG = "Eromart"
        const val CHUNK_BYTES = 1024
        const val STALL_MS = 20_000L
        const val CLOSE_PAUSE_MS = 1_000L
        const val RETRY_PAUSE_MS = 400L
        val SERIAL_PORT: UUID = UUID.fromString("00001101-0000-1000-8000-00805F9B34FB")
    }
}
