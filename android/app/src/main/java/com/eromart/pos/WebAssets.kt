package com.eromart.pos

import android.content.res.AssetManager
import android.net.Uri
import android.webkit.WebResourceResponse
import java.io.ByteArrayInputStream
import java.io.IOException

/** Serves the bundled register at a private HTTPS origin, so it works without a network. */
class WebAssets(private val assets: AssetManager) {

    /** Returns null for other origins, which then load over the network as normal. */
    fun respond(url: Uri): WebResourceResponse? {
        if (!isLocal(url)) return null
        val path = url.path.orEmpty()
        if (path.startsWith("/api/")) return response(404, "application/json", NO_SERVER.toByteArray())
        val file = if (path == "/") "/index.html" else path
        return try {
            response(200, mimeType(file), assets.open("web$file").use { it.readBytes() })
        } catch (_: IOException) {
            response(404, "text/plain", "Not found".toByteArray())
        }
    }

    fun text(path: String): String = assets.open(path).bufferedReader().use { it.readText() }

    private fun response(status: Int, type: String, body: ByteArray) = WebResourceResponse(
        type,
        if (type.startsWith("image/") || type.startsWith("font/")) null else "utf-8",
        status,
        if (status == 200) "OK" else "Not Found",
        mapOf(
            "Cache-Control" to "no-store",
            "X-Content-Type-Options" to "nosniff",
            "Content-Security-Policy" to POLICY,
        ),
        ByteArrayInputStream(body),
    )

    private fun mimeType(path: String) = when (path.substringAfterLast('.')) {
        "html" -> "text/html"
        "css" -> "text/css"
        "mjs", "js" -> "text/javascript"
        "json" -> "application/json"
        "png" -> "image/png"
        "jpg" -> "image/jpeg"
        "svg" -> "image/svg+xml"
        "woff2" -> "font/woff2"
        else -> "text/plain"
    }

    companion object {
        // Bills are stored against this origin. Changing it would orphan every register's data.
        private const val HOST = "appassets.androidplatform.net"
        const val ORIGIN = "https://$HOST"
        const val HOME = "$ORIGIN/"

        fun isLocal(url: Uri) = url.scheme == "https" && url.host == HOST

        private const val NO_SERVER =
            """{"error":"Enter your Eromart server address. The Android app has no server of its own."}"""

        // Only bundled scripts may run, because they can reach the native bridge.
        private const val POLICY = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; " +
            "img-src 'self' data: blob: https:; connect-src 'self' https: http://localhost:* http://127.0.0.1:*; " +
            "object-src 'none'; base-uri 'none'; form-action 'self'"
    }
}
