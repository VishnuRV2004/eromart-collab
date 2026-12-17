package com.eromart.pos

import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import android.util.Base64
import androidx.annotation.RequiresApi
import androidx.core.content.FileProvider
import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import java.util.UUID

/** Receives files from the web page in chunks, then saves or shares them. */
class ExportFiles(private val context: Context) {
    private val directory get() = File(context.cacheDir, "exports").apply { mkdirs() }

    /** Removes copies left over from earlier exports, which can hold customer details. */
    fun clearOld() {
        val cutoff = System.currentTimeMillis() - KEEP_MS
        directory.listFiles()?.filter { it.lastModified() < cutoff }?.forEach { it.deleteRecursively() }
    }

    fun begin(): String = UUID.randomUUID().toString().also { File(directory, it).createNewFile() }

    fun append(id: String, base64: String) =
        FileOutputStream(received(id), true).use { it.write(Base64.decode(base64, Base64.DEFAULT)) }

    /** Gives a finished transfer its real name, in a folder of its own so names never clash. */
    fun finish(id: String, name: String): File {
        val source = received(id)
        val folder = File(directory, "$id.d").apply { mkdirs() }
        val target = File(folder, safeName(name))
        if (!source.renameTo(target)) throw IOException("Could not prepare $name")
        return target
    }

    @RequiresApi(Build.VERSION_CODES.Q)
    fun saveToDownloads(file: File, type: String) {
        val resolver = context.contentResolver
        val values = ContentValues().apply {
            put(MediaStore.MediaColumns.DISPLAY_NAME, file.name)
            put(MediaStore.MediaColumns.MIME_TYPE, type)
            put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/Eromart")
            put(MediaStore.MediaColumns.IS_PENDING, 1)
        }
        val uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
            ?: throw IOException("Downloads is unavailable")
        try {
            copy(file, uri)
            resolver.update(uri, ContentValues().apply { put(MediaStore.MediaColumns.IS_PENDING, 0) }, null, null)
        } catch (error: Exception) {
            resolver.delete(uri, null, null)
            throw error
        }
    }

    fun copy(file: File, target: Uri) {
        val output = context.contentResolver.openOutputStream(target, "wt") ?: throw IOException("Could not open $target")
        output.use { stream -> file.inputStream().use { it.copyTo(stream) } }
    }

    fun share(file: File, type: String): Intent {
        val uri = FileProvider.getUriForFile(context, "${context.packageName}.files", file)
        val send = Intent(Intent.ACTION_SEND).setType(type).putExtra(Intent.EXTRA_STREAM, uri)
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        send.clipData = android.content.ClipData.newRawUri(file.name, uri)
        return Intent.createChooser(send, file.name)
    }

    fun received(id: String): File {
        require(UUID_PATTERN.matches(id)) { "Unknown transfer" }
        return File(directory, id)
    }

    private fun safeName(name: String) = name.replace(Regex("""[\\/:*?"<>|\p{Cntrl}]"""), "_").trim('.', ' ').ifEmpty { "eromart-export" }

    private companion object {
        const val KEEP_MS = 24 * 60 * 60 * 1000L
        val UUID_PATTERN = Regex("[0-9a-f-]{36}")
    }
}
