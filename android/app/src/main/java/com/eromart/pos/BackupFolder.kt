package com.eromart.pos

import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.core.content.edit
import androidx.core.net.toUri
import androidx.documentfile.provider.DocumentFile
import java.io.File
import java.io.IOException

/** The folder the owner chose for automatic daily backups. Android keeps the access across restarts. */
class BackupFolder(private val context: Context, private val exports: ExportFiles) {
    private val preferences = context.getSharedPreferences("backup", Context.MODE_PRIVATE)
    private val uri get() = preferences.getString("uri", null)?.toUri()
    private val folder get() = uri?.let { DocumentFile.fromTreeUri(context, it) }

    val name: String get() = if (uri == null) "" else preferences.getString("name", null) ?: "Backup"
    val ready: Boolean get() = folder?.let { it.isDirectory && it.canWrite() } ?: false

    fun remember(tree: Uri): String {
        if (tree != uri) forget()
        context.contentResolver.takePersistableUriPermission(tree, ACCESS)
        val label = DocumentFile.fromTreeUri(context, tree)?.name ?: "Backup"
        preferences.edit { putString("uri", tree.toString()); putString("name", label) }
        return label
    }

    fun forget() {
        uri?.let { runCatching { context.contentResolver.releasePersistableUriPermission(it, ACCESS) } }
        preferences.edit { clear() }
    }

    /** One file per day: a later backup on the same day replaces the earlier one. */
    fun write(source: File, name: String) {
        val directory = folder ?: throw IOException("No backup folder")
        val target = directory.findFile(name) ?: directory.createFile("application/json", name)
            ?: throw IOException("Could not create $name")
        exports.copy(source, target.uri)
        source.delete()
    }

    private companion object {
        const val ACCESS = Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION
    }
}
