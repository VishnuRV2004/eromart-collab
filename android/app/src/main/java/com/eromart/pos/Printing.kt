package com.eromart.pos

import android.app.Activity
import android.print.PrintAttributes
import android.print.PrintManager
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast

/** Sends pages to Android's print dialog, which also offers Save as PDF. */
class Printing(private val activity: Activity) {
    // The print system reads from this view after print() returns, so it must not be collected.
    private var document: WebView? = null

    fun print(view: WebView, title: String, paper: String? = null) {
        val manager = activity.getSystemService(PrintManager::class.java)
        try {
            val media = when (paper) {
                "58 mm" -> PrintAttributes.MediaSize("EROMART_ROLL_58", "58 mm roll", 2283, 9843)
                "80 mm" -> PrintAttributes.MediaSize("EROMART_ROLL_80", "80 mm roll", 3150, 9843)
                else -> PrintAttributes.MediaSize.ISO_A4
            }
            val attributes = PrintAttributes.Builder().setMediaSize(media).build()
            manager!!.print(title, view.createPrintDocumentAdapter(title), attributes)
        } catch (_: RuntimeException) {
            Toast.makeText(activity, R.string.no_printing, Toast.LENGTH_LONG).show()
        }
    }

    /** Prints a standalone document that is not the page on screen. */
    fun printHtml(html: String, title: String, paper: String? = null) {
        document?.destroy()
        document = WebView(activity).apply {
            webViewClient = object : WebViewClient() {
                override fun onPageFinished(view: WebView, url: String?) {
                    webViewClient = WebViewClient()
                    print(view, title, paper)
                }
            }
            loadDataWithBaseURL(null, html, "text/html", "utf-8", null)
        }
    }

    fun destroy() {
        document?.destroy()
        document = null
    }
}
