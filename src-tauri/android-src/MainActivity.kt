package com.bagol234.mypos

import android.webkit.WebView

class MainActivity : TauriActivity() {
    override fun onWebViewCreate(webView: WebView) {
        super.onWebViewCreate(webView)
        webView.addJavascriptInterface(BluetoothPrinterBridge(this, webView), "AndroidPrinter")
        webView.addJavascriptInterface(AndroidFilePrintBridge(this, webView), "AndroidNative")
        webView.addJavascriptInterface(AndroidUpdaterBridge(this, webView), "AndroidUpdater")
    }
}
