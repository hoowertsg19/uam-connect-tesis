package com.example.bolsa_trabajo_uam

import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import android.os.Handler
import android.os.Looper
import androidx.core.content.FileProvider
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel
import java.io.File
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.util.UUID

class MainActivity : FlutterActivity() {
    private val cvOpenerChannel = "uam_connect/cv_opener"
    private var cvSessionToken: String? = null
    private var cvSessionGeneration: Long = 0
    private val maxCvBytes = 5 * 1024 * 1024
    private val sharedCvs = mutableMapOf<Uri, File>()
    private val cvFormats = mapOf(
        "application/pdf" to "pdf",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document" to "docx",
        "image/jpeg" to "jpg",
        "image/png" to "png"
    )

    private data class DownloadedCv(val file: File, val mimeType: String)


    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        if (android.os.Build.VERSION.SDK_INT >= 26) {
            val channel = android.app.NotificationChannel("uam_updates", "Postulaciones y vacantes", android.app.NotificationManager.IMPORTANCE_HIGH)
            getSystemService(android.app.NotificationManager::class.java).createNotificationChannel(channel)
        }


        MethodChannel(
            flutterEngine.dartExecutor.binaryMessenger,
            cvOpenerChannel
        ).setMethodCallHandler { call, result ->
            when (call.method) {
                "setSession" -> {
                    cvSessionToken = call.argument<String>("token")
                    cvSessionGeneration++
                    sharedCvs.keys.toList().forEach(::releaseCv)
                    result.success(null)
                }
                "openUrl" -> {
                    val url = call.argument<String>("url")
                    val authToken = call.argument<String>("authToken")
                    if (url.isNullOrBlank() || authToken.isNullOrBlank() || authToken != cvSessionToken) {
                        result.success(false)
                        return@setMethodCallHandler
                    }
                    val generation = cvSessionGeneration

                    Thread {
                        try {
                            val cv = downloadCvToCache(url, authToken)
                            runOnUiThread {
                                if (generation != cvSessionGeneration || authToken != cvSessionToken) {
                                    cv.file.delete()
                                    result.error("SESSION_CHANGED", "La sesión cambió durante la descarga.", null)
                                } else {
                                    openLocalCv(cv, result)
                                }
                            }
                        } catch (error: Exception) {
                            runOnUiThread {
                                result.error(
                                    "OPEN_CV_FAILED",
                                    error.message ?: "No se pudo abrir el CV.",
                                    null
                                )
                            }
                        }
                    }.start()
                }
                else -> result.notImplemented()
            }
        }
    }

    private fun downloadCvToCache(
        url: String,
        authToken: String?
    ): DownloadedCv {
        val cacheDirectory = File(cacheDir, "shared_cvs").apply {
            if (!exists()) mkdirs()
        }
        cacheDirectory.listFiles()?.filter { System.currentTimeMillis() - it.lastModified() > 3600000 }?.forEach { it.delete() }
        var outputFile: File? = null
        val connection = (URL(url).openConnection() as HttpURLConnection).apply {
            instanceFollowRedirects = false
            connectTimeout = 15000
            readTimeout = 30000
            requestMethod = "GET"
            setRequestProperty("Accept", cvFormats.keys.joinToString(", "))
            if (!authToken.isNullOrBlank()) {
                setRequestProperty("Authorization", "Bearer $authToken")
            }
        }

        try {
            val statusCode = connection.responseCode
            if (statusCode !in 200..299) {
                throw IOException("No se pudo descargar el CV. Codigo $statusCode.")
            }

            val mime = connection.contentType?.substringBefore(';')?.trim()?.lowercase().orEmpty()
            val extension = cvFormats[mime] ?: throw IOException("El formato del CV no es válido.")
            if (connection.contentLengthLong > maxCvBytes) throw IOException("El CV supera 5 MB.")
            val file = File(cacheDirectory, "${UUID.randomUUID()}_curriculum.$extension")
            outputFile = file

            connection.inputStream.use { input ->
                file.outputStream().use { output ->
                    val chunk = ByteArray(8192)
                    var total = 0
                    while (true) {
                        val count = input.read(chunk)
                        if (count < 0) break
                        total += count
                        if (total > maxCvBytes) throw IOException("El CV supera 5 MB.")
                        output.write(chunk, 0, count)
                    }
                    if (total == 0) throw IOException("El CV descargado está vacío.")
                }
            }

            return DownloadedCv(file, mime)
        } catch (error: Exception) {
            outputFile?.delete()
            throw error
        } finally {
            connection.disconnect()
        }
    }

    private fun openLocalCv(cv: DownloadedCv, result: MethodChannel.Result) {
        val file = cv.file
        try {
            val contentUri = FileProvider.getUriForFile(
                this,
                "${applicationContext.packageName}.fileprovider",
                file
            )
            val intent = Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(contentUri, cv.mimeType)
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            startActivity(intent)
            // Ventana temporal para lectura externa; la app no publica el documento.
            sharedCvs[contentUri] = file
            Handler(Looper.getMainLooper()).postDelayed({ releaseCv(contentUri) }, 15 * 60 * 1000L)
            result.success(true)
        } catch (_: ActivityNotFoundException) {
            file.delete()
            result.success(false)
        } catch (error: Exception) {
            file.delete()
            result.error("OPEN_CV_FAILED", error.message, null)
        }
    }

    private fun releaseCv(uri: Uri) {
        val file = sharedCvs.remove(uri) ?: return
        revokeUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION)
        file.delete()
    }
}
