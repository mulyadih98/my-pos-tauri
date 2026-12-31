package com.bagol234.mypos

import android.app.Activity
import android.content.ContentValues
import android.content.Context
import android.os.Build
import android.os.Environment
import android.print.PrintAttributes
import android.print.PrintManager
import android.provider.MediaStore
import android.util.Base64
import android.webkit.JavascriptInterface
import android.webkit.WebView
import android.webkit.WebViewClient
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream

class AndroidFilePrintBridge(
    private val activity: Activity,
    private val webView: WebView
) {
    private var activePrintWebView: WebView? = null
    @JavascriptInterface
    fun isAvailable(): Boolean = true

    @JavascriptInterface
    fun saveBase64File(filename: String, mimeType: String, b64: String): String {
        return try {
            val bytes = Base64.decode(b64, Base64.DEFAULT)
            val safeName = filename.replace(Regex("[^a-zA-Z0-9._-]"), "_")
            val effectiveMime = mimeType.ifBlank { "application/octet-stream" }

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                val values = ContentValues().apply {
                    put(MediaStore.Downloads.DISPLAY_NAME, safeName)
                    put(MediaStore.Downloads.MIME_TYPE, effectiveMime)
                    put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS)
                    put(MediaStore.Downloads.IS_PENDING, 1)
                }
                val resolver = activity.contentResolver
                val uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
                    ?: throw IllegalStateException("Gagal membuat entri file di Downloads.")
                resolver.openOutputStream(uri)?.use { it.write(bytes) }
                    ?: throw IllegalStateException("Gagal membuka output stream Downloads.")
                values.clear()
                values.put(MediaStore.Downloads.IS_PENDING, 0)
                resolver.update(uri, values, null, null)
            } else {
                @Suppress("DEPRECATION")
                val dir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS)
                if (!dir.exists()) dir.mkdirs()
                val outFile = File(dir, safeName)
                FileOutputStream(outFile).use { it.write(bytes) }
            }

            JSONObject()
                .put("success", true)
                .put("savedAs", "Downloads/$safeName")
                .toString()
        } catch (e: Exception) {
            JSONObject()
                .put("success", false)
                .put("error", e.message ?: "Gagal menyimpan file ke Downloads.")
                .toString()
        }
    }

    @JavascriptInterface
    fun printPage(jobName: String): String {
        return try {
            val title = jobName.ifBlank { "MY POS Document" }
            activity.runOnUiThread {
                val printManager = activity.getSystemService(Context.PRINT_SERVICE) as? PrintManager
                if (printManager != null) {
                    val adapter = webView.createPrintDocumentAdapter(title)
                    printManager.print(title, adapter, PrintAttributes.Builder().build())
                }
            }
            JSONObject().put("success", true).toString()
        } catch (e: Exception) {
            JSONObject()
                .put("success", false)
                .put("error", e.message ?: "Gagal membuka dialog cetak Android.")
                .toString()
        }
    }

    @JavascriptInterface
    fun printHtml(htmlContent: String, jobName: String): String {
        return try {
            val title = jobName.ifBlank { "MY POS Struk" }
            activity.runOnUiThread {
                val printWebView = WebView(activity)
                activePrintWebView = printWebView
                printWebView.webViewClient = object : WebViewClient() {
                    override fun onPageFinished(view: WebView?, url: String?) {
                        val printManager =
                            activity.getSystemService(Context.PRINT_SERVICE) as? PrintManager
                        if (printManager != null && view != null) {
                            val adapter = view.createPrintDocumentAdapter(title)
                            printManager.print(title, adapter, PrintAttributes.Builder().build())
                        }
                    }
                }
                printWebView.loadDataWithBaseURL(null, htmlContent, "text/html", "UTF-8", null)
            }
            JSONObject().put("success", true).toString()
        } catch (e: Exception) {
            JSONObject()
                .put("success", false)
                .put("error", e.message ?: "Gagal membuka dialog cetak struk Android.")
                .toString()
        }
    }
}
