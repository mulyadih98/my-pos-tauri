package com.bagol234.mypos

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.app.AlertDialog
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothManager
import android.bluetooth.BluetoothSocket
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import android.util.Base64
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.util.UUID
import java.util.concurrent.Executors

class BluetoothPrinterBridge(
    private val activity: Activity,
    private val webView: WebView
) {
    companion object {
        private val SPP_UUID: UUID = UUID.fromString("00001101-0000-1000-8000-00805F9B34FB")
        private const val REQ_BT_PERMS = 9102
    }

    private val executor = Executors.newSingleThreadExecutor()
    @Volatile private var socket: BluetoothSocket? = null
    @Volatile private var connectedAddress: String? = null
    @Volatile private var connectedName: String? = null

    private fun getAdapter(): BluetoothAdapter? {
        val manager = activity.getSystemService(Context.BLUETOOTH_SERVICE) as? BluetoothManager
        return manager?.adapter
    }

    private fun hasBtPermission(): Boolean {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            ContextCompat.checkSelfPermission(activity, Manifest.permission.BLUETOOTH_CONNECT) ==
                PackageManager.PERMISSION_GRANTED
        } else {
            true
        }
    }

    private fun requestBtPermission() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            ActivityCompat.requestPermissions(
                activity,
                arrayOf(
                    Manifest.permission.BLUETOOTH_CONNECT,
                    Manifest.permission.BLUETOOTH_SCAN
                ),
                REQ_BT_PERMS
            )
        }
    }

    private fun resolveJs(callbackId: String, payload: JSONObject) {
        val encoded = JSONObject.quote(payload.toString())
        activity.runOnUiThread {
            webView.evaluateJavascript(
                "window.__resolveAndroidPrinter && window.__resolveAndroidPrinter(${JSONObject.quote(callbackId)}, $encoded);",
                null
            )
        }
    }

    @SuppressLint("MissingPermission")
    private fun connectInternal(address: String): Pair<Boolean, String> {
        val adapter = getAdapter() ?: return Pair(false, "Bluetooth tidak tersedia di perangkat ini.")
        if (!adapter.isEnabled) return Pair(false, "Bluetooth HP masih mati. Aktifkan Bluetooth terlebih dahulu.")
        if (!hasBtPermission()) {
            requestBtPermission()
            return Pair(false, "Izin Bluetooth belum diberikan. Izinkan akses Perangkat Terdekat lalu coba lagi.")
        }

        try {
            socket?.close()
        } catch (_: Exception) {}
        socket = null

        val device: BluetoothDevice = try {
            adapter.getRemoteDevice(address)
        } catch (e: Exception) {
            return Pair(false, "Alamat Bluetooth tidak valid: $address")
        }

        try {
            adapter.cancelDiscovery()
        } catch (_: Exception) {}

        var btSocket: BluetoothSocket? = null
        try {
            btSocket = device.createRfcommSocketToServiceRecord(SPP_UUID)
            btSocket.connect()
        } catch (firstErr: Exception) {
            try {
                btSocket?.close()
            } catch (_: Exception) {}
            // Fallback reflection method for many 58mm/80mm thermal printers (Eppos, Panda, RPP02N, VSC)
            try {
                val m = device.javaClass.getMethod("createRfcommSocket", Int::class.javaPrimitiveType)
                btSocket = m.invoke(device, 1) as BluetoothSocket
                btSocket.connect()
            } catch (secondErr: Exception) {
                try {
                    btSocket?.close()
                } catch (_: Exception) {}
                return Pair(
                    false,
                    "Gagal terhubung ke ${device.name ?: address}: ${secondErr.message ?: firstErr.message}"
                )
            }
        }

        socket = btSocket
        connectedAddress = address
        connectedName = device.name ?: address
        return Pair(true, connectedName ?: "Printer Bluetooth")
    }

    @JavascriptInterface
    fun isAvailable(): Boolean = true

    @JavascriptInterface
    fun isConnected(): Boolean = socket?.isConnected == true

    @JavascriptInterface
    fun getConnectedName(): String = connectedName ?: ""

    @JavascriptInterface
    fun getConnectedAddress(): String = connectedAddress ?: ""

    @JavascriptInterface
    @SuppressLint("MissingPermission")
    fun pickAndConnect(callbackId: String) {
        val adapter = getAdapter()
        if (adapter == null) {
            resolveJs(callbackId, JSONObject().put("success", false).put("error", "Bluetooth tidak tersedia."))
            return
        }
        if (!adapter.isEnabled) {
            resolveJs(callbackId, JSONObject().put("success", false).put("error", "Aktifkan Bluetooth di HP terlebih dahulu."))
            return
        }
        if (!hasBtPermission()) {
            requestBtPermission()
            resolveJs(callbackId, JSONObject().put("success", false).put("error", "Izinkan akses Bluetooth (Perangkat Terdekat) lalu ketuk hubungkan lagi."))
            return
        }

        val bonded = adapter.bondedDevices?.toList().orEmpty()
        if (bonded.isEmpty()) {
            resolveJs(
                callbackId,
                JSONObject().put("success", false).put(
                    "error",
                    "Belum ada perangkat Bluetooth ter-pairing. Pasangkan printer di Pengaturan Bluetooth Android dulu."
                )
            )
            return
        }

        val labels = bonded.map { "${it.name ?: "Unknown"} (${it.address})" }.toTypedArray()

        activity.runOnUiThread {
            AlertDialog.Builder(activity)
                .setTitle("Pilih Printer Thermal Bluetooth")
                .setItems(labels) { _, which ->
                    val chosen = bonded[which]
                    executor.execute {
                        val (ok, msg) = connectInternal(chosen.address)
                        val res = JSONObject().put("success", ok)
                        if (ok) {
                            res.put("name", msg).put("address", chosen.address)
                        } else {
                            res.put("error", msg)
                        }
                        resolveJs(callbackId, res)
                    }
                }
                .setNegativeButton("Batal") { _, _ ->
                    resolveJs(callbackId, JSONObject().put("success", false).put("error", "Pemilihan printer dibatalkan."))
                }
                .setOnCancelListener {
                    resolveJs(callbackId, JSONObject().put("success", false).put("error", "Pemilihan printer dibatalkan."))
                }
                .show()
        }
    }

    @JavascriptInterface
    fun connectAddress(callbackId: String, address: String) {
        executor.execute {
            val (ok, msg) = connectInternal(address)
            val res = JSONObject().put("success", ok)
            if (ok) {
                res.put("name", msg).put("address", address)
            } else {
                res.put("error", msg)
            }
            resolveJs(callbackId, res)
        }
    }

    @JavascriptInterface
    fun disconnect() {
        executor.execute {
            try {
                socket?.close()
            } catch (_: Exception) {}
            socket = null
            connectedAddress = null
            connectedName = null
        }
    }

    @JavascriptInterface
    fun printBase64(callbackId: String, b64: String, fallbackAddress: String) {
        executor.execute {
            try {
                if (socket == null || socket?.isConnected != true) {
                    val targetAddr = connectedAddress?.takeIf { it.isNotBlank() }
                        ?: fallbackAddress.takeIf { it.isNotBlank() }
                    if (targetAddr != null) {
                        val (ok, msg) = connectInternal(targetAddr)
                        if (!ok) {
                            resolveJs(callbackId, JSONObject().put("success", false).put("error", msg))
                            return@execute
                        }
                    } else {
                        resolveJs(callbackId, JSONObject().put("success", false).put("error", "Printer Bluetooth belum terhubung."))
                        return@execute
                    }
                }

                val bytes = Base64.decode(b64, Base64.DEFAULT)
                val out = socket?.outputStream ?: throw IOException("Output stream printer tidak tersedia.")
                // Write in safe chunks for thermal printer internal buffer
                val chunkSize = 256
                var offset = 0
                while (offset < bytes.size) {
                    val len = minOf(chunkSize, bytes.size - offset)
                    out.write(bytes, offset, len)
                    out.flush()
                    offset += len
                    if (offset < bytes.size) {
                        Thread.sleep(20)
                    }
                }
                Thread.sleep(100)
                resolveJs(callbackId, JSONObject().put("success", true))
            } catch (e: Exception) {
                // Close broken socket so next attempt reconnects cleanly
                try {
                    socket?.close()
                } catch (_: Exception) {}
                socket = null
                resolveJs(
                    callbackId,
                    JSONObject().put("success", false).put("error", e.message ?: "Gagal mengirim data cetak Bluetooth.")
                )
            }
        }
    }

    @JavascriptInterface
    @SuppressLint("MissingPermission")
    fun getPairedDevicesJson(): String {
        val arr = JSONArray()
        val adapter = getAdapter() ?: return arr.toString()
        if (!hasBtPermission()) return arr.toString()
        for (d in adapter.bondedDevices.orEmpty()) {
            arr.put(JSONObject().put("name", d.name ?: "Unknown").put("address", d.address))
        }
        return arr.toString()
    }
}
