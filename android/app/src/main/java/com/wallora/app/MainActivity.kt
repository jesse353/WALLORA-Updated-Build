package com.wallora.app

import android.app.Activity
import android.app.WallpaperManager
import android.graphics.BitmapFactory
import android.os.Bundle
import android.util.Base64
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast
import java.net.URI

class MainActivity : Activity() {
    private lateinit var webView: WebView
    private val allowedHost: String by lazy { URI(BuildConfig.WALLORA_URL).host ?: "" }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        if (allowedHost.isBlank() || allowedHost == "YOUR-WALLORA-DOMAIN") {
            Toast.makeText(this, "Set WALLORA_URL in android/gradle.properties before building.", Toast.LENGTH_LONG).show()
            finish()
            return
        }

        webView = WebView(this)
        webView.settings.javaScriptEnabled = true
        webView.settings.domStorageEnabled = true
        webView.settings.allowFileAccess = false
        webView.settings.allowContentAccess = false
        webView.webChromeClient = WebChromeClient()
        webView.addJavascriptInterface(WallpaperBridge(), "WalloraWallpaper")
        webView.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val uri = request.url
                return uri.scheme != "https" || uri.host != allowedHost
            }
        }
        setContentView(webView)
        webView.loadUrl(BuildConfig.WALLORA_URL)
    }

    inner class WallpaperBridge {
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
        if (::webView.isInitialized) webView.destroy()
        super.onDestroy()
    }
}
