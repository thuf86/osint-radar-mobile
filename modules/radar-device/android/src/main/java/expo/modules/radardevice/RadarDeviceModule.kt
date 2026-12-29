package expo.modules.radardevice

import android.app.ActivityManager
import android.app.DownloadManager
import android.content.Context
import android.database.Cursor
import android.net.Uri
import android.provider.OpenableColumns
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.io.InputStream
import java.security.MessageDigest

private class DeviceException(code: String, message: String) : CodedException(code, message, null)

/** Memória do aparelho e arquivos de modelos (GGUF): baixar, conferir, importar e apagar. */
class RadarDeviceModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  private val downloads: DownloadManager
    get() = context.getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager

  /** Pasta privada do app. Outros aplicativos não têm acesso, e ela some se o app for desinstalado. */
  private fun folder(): File {
    val base = context.getExternalFilesDir(null) ?: throw DeviceException("NO_STORAGE", "Armazenamento indisponível")
    return File(base, FOLDER).apply { mkdirs() }
  }

  private fun checked(name: String): String {
    if (!NAME.matches(name)) throw DeviceException("BAD_NAME", "Nome de arquivo inválido")
    return name
  }

  private fun isGguf(file: File): Boolean = file.inputStream().use { input ->
    val head = ByteArray(4)
    input.read(head) == 4 && String(head, Charsets.US_ASCII) == "GGUF"
  }

  private fun sha256(input: InputStream): String {
    val digest = MessageDigest.getInstance("SHA-256")
    val buffer = ByteArray(1 shl 20)
    while (true) {
      val n = input.read(buffer)
      if (n < 0) break
      digest.update(buffer, 0, n)
    }
    return digest.digest().joinToString("") { "%02x".format(it) }
  }

  private fun describe(c: Cursor?): Map<String, Any> {
    if (c == null || !c.moveToFirst()) return mapOf("state" to "missing", "reason" to 0, "bytes" to 0.0, "total" to 0.0)
    fun long(column: String) = c.getLong(c.getColumnIndexOrThrow(column))
    val state = when (long(DownloadManager.COLUMN_STATUS).toInt()) {
      DownloadManager.STATUS_SUCCESSFUL -> "done"
      DownloadManager.STATUS_FAILED -> "failed"
      DownloadManager.STATUS_PAUSED -> "paused"
      DownloadManager.STATUS_PENDING -> "pending"
      else -> "running"
    }
    return mapOf(
      "state" to state,
      "reason" to long(DownloadManager.COLUMN_REASON).toInt(),
      "bytes" to long(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR).toDouble(),
      "total" to long(DownloadManager.COLUMN_TOTAL_SIZE_BYTES).toDouble()
    )
  }

  override fun definition() = ModuleDefinition {
    Name("RadarDevice")

    Function("memory") {
      val info = ActivityManager.MemoryInfo()
      (context.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager).getMemoryInfo(info)
      mapOf("total" to info.totalMem.toDouble(), "available" to info.availMem.toDouble())
    }

    Function("storage") {
      val dir = folder()
      mapOf("folder" to dir.absolutePath, "free" to dir.usableSpace.toDouble())
    }

    AsyncFunction("list") {
      folder().listFiles().orEmpty().filter { it.extension == "gguf" }.map { mapOf("name" to it.name, "size" to it.length().toDouble()) }
    }

    // O gerenciador do Android continua o download com o app fechado, mostra o andamento e retoma se a rede cair.
    AsyncFunction("enqueue") { url: String, name: String, title: String, metered: Boolean ->
      if (!url.startsWith("https://huggingface.co/")) throw DeviceException("BAD_URL", "Origem não permitida")
      val part = File(folder(), checked(name) + PART)
      part.delete()
      val request = DownloadManager.Request(Uri.parse(url))
        .setTitle(title)
        .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE)
        .setDestinationInExternalFilesDir(context, null, "$FOLDER/${part.name}")
        .setAllowedOverMetered(metered)
        .setAllowedOverRoaming(false)
      downloads.enqueue(request).toDouble()
    }

    AsyncFunction("progress") { id: Double ->
      downloads.query(DownloadManager.Query().setFilterById(id.toLong())).use { c -> describe(c) }
    }

    AsyncFunction("cancel") { id: Double, name: String ->
      downloads.remove(id.toLong())
      File(folder(), checked(name) + PART).delete()
      Unit
    }

    // Um arquivo só vira modelo depois de conferidos tamanho, formato e SHA-256.
    AsyncFunction("finish") { id: Double, name: String, size: Double, hash: String? ->
      val part = File(folder(), checked(name) + PART)
      val problem = when {
        !part.exists() -> "MISSING"
        size > 0 && part.length() != size.toLong() -> "BAD_SIZE"
        !isGguf(part) -> "NOT_GGUF"
        hash != null && !part.inputStream().use { sha256(it) }.equals(hash, ignoreCase = true) -> "BAD_HASH"
        else -> null
      }
      if (problem != null) {
        downloads.remove(id.toLong())
        part.delete()
        throw DeviceException(problem, "O arquivo baixado não passou na conferência")
      }
      val target = File(folder(), name)
      target.delete()
      if (!part.renameTo(target)) throw DeviceException("RENAME", "Não foi possível guardar o modelo")
      downloads.remove(id.toLong())
      target.length().toDouble()
    }

    /** Nome e tamanho que a pessoa vê no seletor. O endereço content:// traz só um código interno. */
    AsyncFunction("describe") { uri: String ->
      val parsed = Uri.parse(uri)
      var name: String? = null
      var size: Long? = null
      if (parsed.scheme == "content") {
        context.contentResolver.query(parsed, arrayOf(OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE), null, null, null)?.use { cursor ->
          if (cursor.moveToFirst()) {
            name = cursor.getString(0)
            if (!cursor.isNull(1)) size = cursor.getLong(1)
          }
        }
      }
      mapOf("name" to (name ?: parsed.lastPathSegment?.substringAfterLast('/') ?: ""), "size" to (size?.toDouble() ?: -1.0))
    }

    AsyncFunction("importModel") { uri: String, name: String ->
      val part = File(folder(), checked(name) + PART)
      try {
        val input = context.contentResolver.openInputStream(Uri.parse(uri)) ?: throw DeviceException("MISSING", "Arquivo não encontrado")
        input.use { source -> part.outputStream().use { source.copyTo(it, 1 shl 20) } }
        if (!isGguf(part)) throw DeviceException("NOT_GGUF", "O arquivo não é um modelo GGUF")
        val target = File(folder(), name)
        target.delete()
        if (!part.renameTo(target)) throw DeviceException("RENAME", "Não foi possível guardar o modelo")
        target.length().toDouble()
      } finally {
        part.delete()
      }
    }

    AsyncFunction("remove") { name: String ->
      File(folder(), checked(name)).delete()
    }
  }

  private companion object {
    const val FOLDER = "models"
    const val PART = ".part"
    val NAME = Regex("^[A-Za-z0-9][A-Za-z0-9._-]{0,180}\\.gguf$")
  }
}
