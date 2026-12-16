package com.wallora.app

import android.app.Activity
import android.app.WallpaperManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.os.Build
import android.content.pm.PackageManager
import android.Manifest
import com.google.firebase.messaging.FirebaseMessaging
import android.graphics.BitmapFactory
import android.os.Bundle
import android.util.Base64
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.webkit.WebViewClient.*
import android.widget.Toast
import java.net.URI

class MainActivity : Activity() {\n    companion object {\n        @Volatile private var active: MainActivity? = null\n        fun deliverFcmToken(token: String) {\n            active?.runOnUiThread {\n                val activity = active ?: return@runOnUiThread\n                if (::activity.webView.isInitialized) {\n                    val safe = org.json.JSONObject.quote(token)\n                    activity.webView.evaluateJavascript("window.WalloraPush && window.WalloraPush.registerNativeToken($safe).catch(function(e){console.warn(e)})", null)\n                }\n            }\n        }\n    }
    private lateinit var webView: WebView
    private val allowedHost: String by lazy { URI(BuildConfig.WALLORA_URL).host ?: "" }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        if (allowedHost.isBlank() || allowedHost == "YOUR-WALLORA-DOMAIN") {
            Toast.makeText(this, "Set WALLORA_URL in android/gradle.properties before building.", Toast.LENGTH_LONG).show()
            finish()
            return
        }

        active = this\n        webView = WebView(this)
        webView.settings.javaScriptEnabled = true
        webView.settings.domStorageEnabled = true
        webView.settings.allowFileAccess = false
        webView.settings.allowContentAccess = false
        webView.webChromeClient = WebChromeClient()
        webView.addJavascriptInterface(WallpaperBridge(), "WalloraWallpaper")
        webView.webViewClient = object : WebViewClient() {
            override fun onPageFinished(view: WebView, url: String) {
                super.onPageFinished(view, url)
                FirebaseMessaging.getInstance().token.addOnSuccessListener { token ->
                    val safe = org.json.JSONObject.quote(token)
                    view.evaluateJavascript("window.WalloraPush && window.WalloraPush.registerNativeToken($safe).catch(function(e){console.warn(e)})", null)
                }
            }
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val uri = request.url
                return uri.scheme != "https" || uri.host != allowedHost
            }
        }
        createNotificationChannel()\n        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {\n            requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), 701)\n        }\n        setContentView(webView)
        webView.loadUrl(BuildConfig.WALLORA_URL)
    }

    private fun createNotificationChannel() {\n        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {\n            val channel = NotificationChannel("wallora_updates", "WALLORA updates", NotificationManager.IMPORTANCE_DEFAULT)\n            getSystemService(NotificationManager::class.java).createNotificationChannel(channel)\n        }\n    }\n\n    inner class WallpaperBridge {
        @JavascriptInterface
        fun setWallpaper(base64: String, mimeType: String, fileName: String): String {
            return try {
                if (mimeType !in listOf("image/jpeg", "image/png")) return "Unsupported image format"
                if (base64.length > 24_000_000) return "Wallpaper is too large. Choose a smaller export size."
                val bytes = Base64.decode(base64, Base64.DEFAULT)
                val bitmap = BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
                    ?: return "Android could not read this wallpaper image"
                try {
                    WallpaperManager.getInstance(this@MainActivity)
                        .setBitmap(bitmap, null, true, WallpaperManager.FLAG_SYSTEM)
                } finally {
                    bitmap.recycle()
                }
                runOnUiThread {
                    Toast.makeText(this@MainActivity, "WALLORA wallpaper applied", Toast.LENGTH_SHORT).show()
                }
                "OK"
            } catch (e: Exception) {
                e.message ?: "Android could not apply this wallpaper"
            }
        }
    }

    override fun onBackPressed() {
        if (::webView.isInitialized && webView.canGoBack()) webView.goBack() else super.onBackPressed()
    }

    override fun onDestroy() {
        if (active === this) active = null\n        if (::webView.isInitialized) webView.destroy()
        super.onDestroy()
    }
}
