package com.bagol234.mypos

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.core.content.FileProvider
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.atomic.AtomicBoolean

class AndroidUpdaterBridge(
    private val activity: Activity,
    private val webView: WebView
) {
    private val isDownloading = AtomicBoolean(false)

    @JavascriptInterface
    fun isAvailable(): Boolean = true

    @JavascriptInterface
    fun getAppVersion(): String {
        return try {
            val pm = activity.packageManager
            val info = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                pm.getPackageInfo(activity.packageName, android.content.pm.PackageManager.PackageInfoFlags.of(0))
            } else {
                @Suppress("DEPRECATION")
                pm.getPackageInfo(activity.packageName, 0)
            }
            info.versionName ?: "0.1.0"
        } catch (_: Exception) {
            "0.1.0"
        }
    }

    @JavascriptInterface
    fun canInstallPackages(): Boolean {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            activity.packageManager.canRequestPackageInstalls()
        } else {
            true
        }
    }

    @JavascriptInterface
    fun openInstallPermissionSettings(): Boolean {
        return try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                val intent = Intent(
                    Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:${activity.packageName}")
                ).apply {
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                activity.runOnUiThread {
                    activity.startActivity(intent)
                }
            }
            true
        } catch (_: Exception) {
            false
        }
    }

    @JavascriptInterface
    fun downloadAndInstall(apkUrl: String, versionTag: String): String {
        if (apkUrl.isBlank()) {
            return JSONObject().put("success", false).put("error", "URL APK tidak valid.").toString()
        }
        if (!canInstallPackages()) {
            return JSONObject()
                .put("success", false)
                .put("needsPermission", true)
                .put("error", "Izinkan 'Install aplikasi tidak dikenal' terlebih dahulu.")
                .toString()
        }
        if (!isDownloading.compareAndSet(false, true)) {
            return JSONObject()
                .put("success", false)
                .put("error", "Proses download update sedang berjalan.")
                .toString()
        }

        Thread {
            try {
                emitProgress("downloading", 0, 0, 0, null)

                val updateDir = File(activity.cacheDir, "updates")
                if (!updateDir.exists()) updateDir.mkdirs()
                // Bersihkan APK lama di folder cache updates
                updateDir.listFiles()?.forEach { it.delete() }

                val safeVer = versionTag.replace(Regex("[^a-zA-Z0-9._-]"), "_")
                val apkFile = File(updateDir, "my-pos-$safeVer.apk")

                val conn = openFollowedConnection(apkUrl)
                val code = conn.responseCode
                if (code !in 200..299) {
                    throw IllegalStateException("Gagal mengunduh APK (HTTP $code)")
                }

                val totalBytes = conn.contentLengthLong
                var downloadedBytes = 0L
                var lastPercent = -1

                conn.inputStream.use { input ->
                    FileOutputStream(apkFile).use { output ->
                        val buffer = ByteArray(16 * 1024)
                        while (true) {
                            val read = input.read(buffer)
                            if (read == -1) break
                            output.write(buffer, 0, read)
                            downloadedBytes += read

                            val percent = if (totalBytes > 0) {
                                ((downloadedBytes * 100) / totalBytes).toInt().coerceIn(0, 100)
                            } else {
                                -1
                            }
                            if (percent != lastPercent) {
                                lastPercent = percent
                                emitProgress("downloading", percent, downloadedBytes, totalBytes, null)
                            }
                        }
                        output.flush()
                    }
                }
                conn.disconnect()

                emitProgress("installing", 100, downloadedBytes, totalBytes, null)

                val apkUri = FileProvider.getUriForFile(
                    activity,
                    "${activity.packageName}.updaterprovider",
                    apkFile
                )
                val installIntent = Intent(Intent.ACTION_VIEW).apply {
                    setDataAndType(apkUri, "application/vnd.android.package-archive")
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                }

                activity.runOnUiThread {
                    activity.startActivity(installIntent)
                }
            } catch (e: Exception) {
                emitProgress("error", 0, 0, 0, e.message ?: "Gagal mengunduh atau memasang update.")
            } finally {
                isDownloading.set(false)
            }
        }.start()

        return JSONObject().put("success", true).toString()
    }

    private fun openFollowedConnection(initialUrl: String): HttpURLConnection {
        var currentUrl = initialUrl
        var redirects = 0
        while (redirects < 6) {
            val conn = (URL(currentUrl).openConnection() as HttpURLConnection).apply {
                instanceFollowRedirects = false
                connectTimeout = 15000
                readTimeout = 30000
                setRequestProperty("User-Agent", "MY-POS-Android-Updater")
                setRequestProperty("Accept", "application/octet-stream, */*")
            }
            val code = conn.responseCode
            if (code == HttpURLConnection.HTTP_MOVED_PERM ||
                code == HttpURLConnection.HTTP_MOVED_TEMP ||
                code == HttpURLConnection.HTTP_SEE_OTHER ||
                code == 307 || code == 308
            ) {
                val location = conn.getHeaderField("Location")
                    ?: throw IllegalStateException("Redirect tanpa header Location")
                conn.disconnect()
                currentUrl = URL(URL(currentUrl), location).toString()
                redirects += 1
            } else {
                return conn
            }
        }
        throw IllegalStateException("Terlalu banyak redirect saat mengunduh APK")
    }

    private fun emitProgress(
        status: String,
        percent: Int,
        downloadedBytes: Long,
        totalBytes: Long,
        error: String?
    ) {
        val payload = JSONObject()
            .put("status", status)
            .put("percent", percent)
            .put("downloadedBytes", downloadedBytes)
            .put("totalBytes", totalBytes)
        if (error != null) {
            payload.put("error", error)
        }
        val js = "window.dispatchEvent(new CustomEvent('mypos:update-progress', { detail: ${payload} }));"
        webView.post {
            webView.evaluateJavascript(js, null)
        }
    }
}
