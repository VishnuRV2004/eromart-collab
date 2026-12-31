package com.eromart.pos

import android.util.Log
import android.webkit.JavascriptInterface

/** Methods that assets/native/bridge.js can call. WebView runs them on a background thread. */
class WebBridge(
    private val styles: String,
    private val exports: ExportFiles,
    private val backups: BackupFolder,
    private val printer: BluetoothPrinter,
    private val host: Host,
) {
    /** Work that needs the activity. Implementations switch to the main thread themselves. */
    interface Host {
        fun print(title: String)
        fun printHtml(html: String, title: String)
        fun printRollHtml(html: String, title: String, paper: String)
        fun save(id: String, name: String, type: String)
        fun saveFailed()
        fun openLink(url: String)
        fun pickBackupFolder()
        fun allowPrinter()
        fun openBluetoothSettings()
        fun openAppSettings()
        fun printBytes(job: String, address: String, base64: String, pauseMs: Int, printMs: Int)
    }

    @JavascriptInterface fun version(): String = BuildConfig.VERSION_NAME
    @JavascriptInterface fun accountServer(): String = BuildConfig.QUICKBILL_ACCOUNT_SERVER
    @JavascriptInterface fun styles(): String = styles

    @JavascriptInterface fun print(title: String) = host.print(title)
    @JavascriptInterface fun printHtml(html: String, title: String) = host.printHtml(html, title)
    @JavascriptInterface fun printRollHtml(html: String, title: String, paper: String) = host.printRollHtml(html, title, paper)
    @JavascriptInterface fun openLink(url: String) = host.openLink(url)

    @JavascriptInterface fun printerState(): String = printer.state()
    @JavascriptInterface fun allowPrinter() = host.allowPrinter()
    @JavascriptInterface fun openBluetoothSettings() = host.openBluetoothSettings()
    @JavascriptInterface fun openAppSettings() = host.openAppSettings()
    @JavascriptInterface fun printBytes(job: String, address: String, base64: String, pauseMs: Int, printMs: Int) =
        host.printBytes(job, address, base64, pauseMs, printMs)

    @JavascriptInterface fun beginFile(): String = attempt("") { exports.begin() }
    @JavascriptInterface fun appendFile(id: String, base64: String): Boolean = attempt(false) { exports.append(id, base64); true }
    @JavascriptInterface fun saveFile(id: String, name: String, type: String) = host.save(id, name, type)
    @JavascriptInterface fun saveFailed() = host.saveFailed()

    @JavascriptInterface fun pickBackupFolder() = host.pickBackupFolder()
    @JavascriptInterface fun backupFolderName(): String = backups.name
    @JavascriptInterface fun backupFolderReady(): Boolean = attempt(false) { backups.ready }
    @JavascriptInterface fun forgetBackupFolder() = backups.forget()
    @JavascriptInterface fun writeBackup(id: String, name: String): Boolean =
        attempt(false) { backups.write(exports.received(id), name); true }

    private fun <T> attempt(fallback: T, action: () -> T): T = try {
        action()
    } catch (error: Exception) {
        Log.w("Eromart", "Device storage request failed", error)
        fallback
    }
}
