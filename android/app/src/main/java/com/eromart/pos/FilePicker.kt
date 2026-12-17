package com.eromart.pos

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.MediaStore
import android.webkit.MimeTypeMap
import android.webkit.ValueCallback
import android.webkit.WebChromeClient.FileChooserParams
import androidx.activity.ComponentActivity
import androidx.activity.result.contract.ActivityResultContracts.StartActivityForResult
import androidx.core.content.FileProvider
import java.io.File

/** Answers <input type="file">: backups come from the file browser, photos also from the camera. */
class FilePicker(private val activity: ComponentActivity) {
    private var waiting: ValueCallback<Array<Uri>>? = null
    private var photo: File? = null

    private val launcher = activity.registerForActivityResult(StartActivityForResult()) { result ->
        val picked = result.data?.data
        val taken = photo?.takeIf { it.length() > 0 }?.let(::uriFor)
        val uri = if (result.resultCode == Activity.RESULT_OK) picked ?: taken else null
        waiting?.onReceiveValue(uri?.let { arrayOf(it) } ?: emptyArray())
        waiting = null
    }

    fun open(callback: ValueCallback<Array<Uri>>, params: FileChooserParams): Boolean {
        waiting?.onReceiveValue(emptyArray())
        waiting = callback
        val types = params.acceptTypes.flatMap { it.split(',') }.map(String::trim).mapNotNull(::mimeType).distinct()
        val images = types.isNotEmpty() && types.all { it.startsWith("image/") }
        val intent = Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE)
            // File managers label JSON backups inconsistently, and the register checks the content itself.
            .setType(if (images) "image/*" else "*/*")
        if (images) intent.putExtra(Intent.EXTRA_MIME_TYPES, types.toTypedArray())
        val chooser = Intent.createChooser(intent, null)
        photo = null
        if (images) chooser.putExtra(Intent.EXTRA_INITIAL_INTENTS, arrayOf(camera()))
        return try {
            launcher.launch(chooser)
            true
        } catch (_: RuntimeException) {
            waiting = null
            false
        }
    }

    private fun camera(): Intent {
        val folder = File(activity.cacheDir, "camera").apply { deleteRecursively(); mkdirs() }
        val file = File(folder, "photo-${System.currentTimeMillis()}.jpg")
        photo = file
        val uri = uriFor(file)
        return Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT, uri)
            .addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION or Intent.FLAG_GRANT_READ_URI_PERMISSION)
            .apply { clipData = android.content.ClipData.newRawUri("", uri) }
    }

    private fun uriFor(file: File) = FileProvider.getUriForFile(activity as Context, "${activity.packageName}.files", file)

    private fun mimeType(accept: String) = when {
        accept.startsWith(".") -> MimeTypeMap.getSingleton().getMimeTypeFromExtension(accept.drop(1)) ?: "application/octet-stream"
        '/' in accept -> accept
        else -> null
    }
}
