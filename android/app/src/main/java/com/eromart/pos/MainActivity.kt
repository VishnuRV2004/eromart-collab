package com.eromart.pos

import android.Manifest
import android.annotation.SuppressLint
import android.content.ActivityNotFoundException
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.SystemClock
import android.provider.Settings
import android.util.Base64
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.webkit.RenderProcessGoneDetail
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.Toast
import androidx.activity.addCallback
import androidx.activity.enableEdgeToEdge
import androidx.activity.SystemBarStyle
import androidx.activity.result.contract.ActivityResultContracts.CreateDocument
import androidx.activity.result.contract.ActivityResultContracts.OpenDocumentTree
import androidx.activity.result.contract.ActivityResultContracts.RequestPermission
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.core.net.toUri
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.updatePadding
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import com.google.android.material.dialog.MaterialAlertDialogBuilder
import com.google.android.material.snackbar.Snackbar
import org.json.JSONObject
import java.io.File
import kotlin.concurrent.thread

/** Hosts the bundled register and connects it to the device. */
class MainActivity : AppCompatActivity(), WebBridge.Host {
    private lateinit var root: FrameLayout
    private var web: WebView? = null
    private val assets by lazy { WebAssets(applicationContext.assets) }
    private val exports by lazy { ExportFiles(applicationContext) }
    private val backups by lazy { BackupFolder(applicationContext, exports) }
    private val printing = Printing(this)
    private val printer by lazy { BluetoothPrinter(applicationContext) }
    private val picker = FilePicker(this)
    private var loaded = false
    private var lastBack = 0L
    private var unsaved: File? = null

    private val folderPicker = registerForActivityResult(OpenDocumentTree()) { tree ->
        val name = tree?.let { runCatching { backups.remember(it) }.getOrNull() }.orEmpty()
        web?.evaluateJavascript("eromartAndroid.folderPicked(${JSONObject.quote(name)})", null)
    }

    private val printerPermission = registerForActivityResult(RequestPermission()) { printerAllowed(it) }

    // Android 9 and older have no permission-free way into Downloads, so the user picks the place.
    private val documentCreator = registerForActivityResult(CreateDocument("*/*")) { target ->
        val file = unsaved
        unsaved = null
        if (target != null && file != null) store(file, "*/*", R.string.file_saved) { exports.copy(file, target) }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        val splash = installSplashScreen()
        super.onCreate(savedInstanceState)
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.light(Color.TRANSPARENT, Color.TRANSPARENT),
            navigationBarStyle = SystemBarStyle.light(Color.TRANSPARENT, Color.TRANSPARENT),
        )
        val started = SystemClock.uptimeMillis()
        splash.setKeepOnScreenCondition { !loaded && SystemClock.uptimeMillis() - started < SPLASH_LIMIT_MS }

        root = FrameLayout(this).apply { setBackgroundColor(ContextCompat.getColor(context, R.color.canvas)) }
        setContentView(root)
        ViewCompat.setOnApplyWindowInsetsListener(root) { view, insets ->
            val edges = insets.getInsets(
                WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout() or WindowInsetsCompat.Type.ime(),
            )
            view.updatePadding(edges.left, edges.top, edges.right, edges.bottom)
            WindowInsetsCompat.CONSUMED
        }
        onBackPressedDispatcher.addCallback(this) { goBack() }
        thread { exports.clearOld() }
        openRegister()
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun openRegister() {
        val view = try {
            WebView(this)
        } catch (_: RuntimeException) {
            loaded = true
            MaterialAlertDialogBuilder(this).setMessage(R.string.webview_missing)
                .setPositiveButton(R.string.ok) { _, _ -> finish() }.setCancelable(false).show()
            return
        }
        web = view
        root.addView(view, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT) || chromeVersion(view) < MIN_CHROME) {
            loaded = true
            askForWebViewUpdate()
            return
        }
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG)
        view.setBackgroundColor(ContextCompat.getColor(this, R.color.canvas))
        view.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = false
            allowContentAccess = false
        }
        view.addJavascriptInterface(WebBridge(assets.text("native/app.css"), exports, backups, printer, this), "EromartNative")
        WebViewCompat.addDocumentStartJavaScript(view, assets.text("native/bridge.js"), setOf(WebAssets.ORIGIN))
        view.webViewClient = Client()
        view.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(view: WebView, callback: ValueCallback<Array<Uri>>, params: FileChooserParams) =
                picker.open(callback, params)
        }
        view.loadUrl(WebAssets.HOME)
    }

    private inner class Client : WebViewClient() {
        override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest) = assets.respond(request.url)

        // Nothing but the bundled page may load in this view, because the page can call WebBridge.
        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
            if (WebAssets.isLocal(request.url) && request.url.path == "/") return false
            openLink(request.url.toString())
            return true
        }

        override fun onPageFinished(view: WebView, url: String?) {
            loaded = true
        }

        // Android can stop the page's process to free memory. Bills are already on disk, so reopen it.
        override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
            root.removeView(view)
            view.destroy()
            web = null
            openRegister()
            return true
        }
    }

    private fun goBack() {
        val view = web ?: return finish()
        view.evaluateJavascript("window.eromartAndroid?.back() ?? false") { handled ->
            val now = SystemClock.uptimeMillis()
            when {
                handled == "true" -> lastBack = 0
                lastBack != 0L && now - lastBack < EXIT_WINDOW_MS -> { lastBack = 0; moveTaskToBack(true) }
                else -> {
                    lastBack = now
                    Toast.makeText(this, R.string.exit_hint, Toast.LENGTH_SHORT).show()
                }
            }
        }
    }

    override fun print(title: String) = runOnUiThread { web?.let { printing.print(it, title) } }

    override fun printHtml(html: String, title: String) = runOnUiThread { printing.printHtml(html, title) }

    override fun printRollHtml(html: String, title: String, paper: String) =
        runOnUiThread { printing.printHtml(html, title, paper) }

    override fun openLink(url: String) = runOnUiThread {
        val uri = url.toUri()
        when {
            WebAssets.isLocal(uri) && uri.path == "/images/credits.md" ->
                MaterialAlertDialogBuilder(this).setTitle(R.string.photo_credits)
                    .setMessage(assets.text("web/images/credits.md")).setPositiveButton(R.string.ok, null).show()
            WebAssets.isLocal(uri) -> message(R.string.needs_server).show()
            uri.scheme in EXTERNAL_SCHEMES -> try {
                startActivity(Intent(Intent.ACTION_VIEW, uri).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            } catch (_: ActivityNotFoundException) {
                message(R.string.no_app).show()
            }
        }
    }

    override fun save(id: String, name: String, type: String) {
        val file = try {
            exports.finish(id, name)
        } catch (_: Exception) {
            return saveFailed()
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            store(file, type, R.string.saved_to_downloads) { exports.saveToDownloads(file, type) }
        } else runOnUiThread {
            unsaved = file
            try { documentCreator.launch(file.name) } catch (_: ActivityNotFoundException) { saveFailed() }
        }
    }

    override fun saveFailed() = runOnUiThread { message(R.string.save_failed).show() }

    private fun store(file: File, type: String, done: Int, write: () -> Unit) {
        thread {
            val saved = runCatching(write).isSuccess
            if (!saved) saveFailed() else runOnUiThread {
                message(done).setAction(R.string.share) { startActivity(exports.share(file, type)) }.show()
            }
        }
    }

    override fun pickBackupFolder() = runOnUiThread {
        try {
            folderPicker.launch(null)
        } catch (_: ActivityNotFoundException) {
            web?.evaluateJavascript("eromartAndroid.folderPicked('')", null)
            message(R.string.no_app).show()
        }
    }

    override fun allowPrinter() = runOnUiThread {
        // Android 11 and older grant Bluetooth when the app is installed.
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S || printer.allowed) printerAllowed(true)
        else printerPermission.launch(Manifest.permission.BLUETOOTH_CONNECT)
    }

    private fun printerAllowed(granted: Boolean) {
        web?.evaluateJavascript("eromartAndroid.printerAllowed($granted)", null)
    }

    override fun openBluetoothSettings() = openSettings(Intent(Settings.ACTION_BLUETOOTH_SETTINGS))

    override fun openAppSettings() =
        openSettings(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, "package:$packageName".toUri()))

    private fun openSettings(intent: Intent) = runOnUiThread {
        try {
            startActivity(intent)
        } catch (_: ActivityNotFoundException) {
            message(R.string.no_app).show()
        }
    }

    override fun printBytes(job: String, address: String, base64: String, pauseMs: Int, printMs: Int) {
        printer.print(address, Base64.decode(base64, Base64.DEFAULT), pauseMs.toLong(), printMs.toLong()) { problem ->
            runOnUiThread {
                web?.evaluateJavascript("eromartAndroid.printerDone(${JSONObject.quote(job)}, ${JSONObject.quote(problem)})", null)
            }
        }
    }

    private fun message(text: Int) = Snackbar.make(root, text, Snackbar.LENGTH_LONG)

    private fun askForWebViewUpdate() {
        MaterialAlertDialogBuilder(this).setTitle(R.string.webview_old_title).setMessage(R.string.webview_old)
            .setPositiveButton(R.string.webview_update) { _, _ ->
                openLink("https://play.google.com/store/apps/details?id=com.google.android.webview")
                finish()
            }.setCancelable(false).show()
    }

    private fun chromeVersion(view: WebView) =
        Regex("""Chrome/(\d+)""").find(view.settings.userAgentString)?.groupValues?.get(1)?.toIntOrNull() ?: 0

    override fun onDestroy() {
        printing.destroy()
        printer.close()
        web?.let { root.removeView(it); it.destroy() }
        web = null
        super.onDestroy()
    }

    private companion object {
        const val SPLASH_LIMIT_MS = 5_000L
        const val EXIT_WINDOW_MS = 2_500L
        const val MIN_CHROME = 105 // The register's styles need container queries and :has().
        val EXTERNAL_SCHEMES = setOf("https", "http", "mailto", "tel", "sms", "whatsapp", "upi")
    }
}
