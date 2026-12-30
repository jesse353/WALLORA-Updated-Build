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
import android.widget.Toast
import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.NoCredentialException
import com.google.android.libraries.identity.googleid.GetGoogleIdOption
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import java.net.URI

class MainActivity : Activity() {
    companion object {
        @Volatile private var active: MainActivity? = null
        fun deliverFcmToken(token: String) { active?.runOnUiThread { active?.pushTokenToWeb(token) } }
    }
    private lateinit var webView: WebView
    private val allowedHost: String by lazy { URI(BuildConfig.WALLORA_URL).host ?: "" }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        if (allowedHost.isBlank() || allowedHost == "YOUR-WALLORA-DOMAIN") {
            Toast.makeText(this, "Set WALLORA_URL in android/gradle.properties before building.", Toast.LENGTH_LONG).show()
            finish()
            return
        }

        active = this
        webView = WebView(this)
        webView.settings.javaScriptEnabled = true
        webView.settings.domStorageEnabled = true
        webView.settings.allowFileAccess = false
        webView.settings.allowContentAccess = false
        webView.webChromeClient = WebChromeClient()
        webView.addJavascriptInterface(WallpaperBridge(), "WalloraWallpaper")
        webView.addJavascriptInterface(GoogleAuthBridge(), "WalloraGoogleAuth")
        webView.webViewClient = object : WebViewClient() {
            override fun onPageFinished(view: WebView, url: String) {
                super.onPageFinished(view, url)
                FirebaseMessaging.getInstance().token.addOnSuccessListener { token ->
                    val safe = org.json.JSONObject.quote(token)
                    view.evaluateJavascript("window.WalloraPush && window.WalloraPush.registerNativeToken($safe).catch(function(e){console.warn(e)})", null)
                    val target = intent?.getStringExtra("wallora_notification_url")
                    if (!target.isNullOrBlank()) {
                        val safeTarget = org.json.JSONObject.quote(target)
                        view.evaluateJavascript("window.location.href = new URL($safeTarget, window.location.origin).href", null)
                        intent.removeExtra("wallora_notification_url")
                    }
                }
            }
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val uri = request.url
                return uri.scheme != "https" || uri.host != allowedHost
            }
        }
        createNotificationChannel()
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), 701)
        }
        setContentView(webView)
        webView.loadUrl(BuildConfig.WALLORA_URL)
    }

    private fun pushTokenToWeb(token: String) {
        if (!::webView.isInitialized) return
        val safe = org.json.JSONObject.quote(token)
        webView.evaluateJavascript("window.WalloraPush && window.WalloraPush.registerNativeToken($safe).catch(function(e){console.warn(e)})", null)
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel("wallora_updates", "WALLORA updates", NotificationManager.IMPORTANCE_DEFAULT)
            getSystemService(NotificationManager::class.java).createNotificationChannel(channel)
        }
    }

    override fun onNewIntent(intent: android.content.Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        val target = intent.getStringExtra("wallora_notification_url") ?: return
        if (::webView.isInitialized) {
            val safeTarget = org.json.JSONObject.quote(target)
            webView.evaluateJavascript("window.location.href = new URL($safeTarget, window.location.origin).href", null)
        }
    }

    inner class GoogleAuthBridge {
        @JavascriptInterface
        fun signIn(callbackId: String) {
            if (callbackId.isBlank() || callbackId.length > 100) return
            runOnUiThread {
                CoroutineScope(Dispatchers.Main).launch {
                    try {
                        // Explicitly show the account picker on every tap. Do not
                        // auto-select the last Google account for this WALLORA sign-in.
                        val clientId = getString(R.string.default_web_client_id)
                        val manager = CredentialManager.create(this@MainActivity)
                        val option = GetGoogleIdOption.Builder()
                            .setFilterByAuthorizedAccounts(false)
                            .setServerClientId(clientId)
                            .setAutoSelectEnabled(false)
                            .build()
                        val request = GetCredentialRequest.Builder()
                            .addCredentialOption(option)
                            .build()
                        val response = try {
                            manager.getCredential(this@MainActivity, request)
                        } catch (noCredential: NoCredentialException) {
                            // If the device has no selectable saved credential, retain
                            // Google's dedicated button flow so a user can add an account.
                            val fallback = GetSignInWithGoogleOption.Builder(clientId).build()
                            val fallbackRequest = GetCredentialRequest.Builder()
                                .addCredentialOption(fallback)
                                .build()
                            manager.getCredential(this@MainActivity, fallbackRequest)
                        }
                        val credential = response.credential
                        if (credential !is CustomCredential ||
                            credential.type != GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL
                        ) {
                            throw IllegalStateException("Google did not return an ID token.")
                        }
                        val googleCredential = GoogleIdTokenCredential.createFrom(credential.data)
                        deliverGoogleResult(callbackId, true, googleCredential.idToken)
                    } catch (error: Exception) {
                        deliverGoogleResult(
                            callbackId,
                            false,
                            error.message ?: "Google sign-in was cancelled or could not be completed."
                        )
                    }
                }
            }
        }
    }

    private fun deliverGoogleResult(callbackId: String, success: Boolean, value: String) {
        if (!::webView.isInitialized) return
        val safeId = org.json.JSONObject.quote(callbackId)
        val safeValue = org.json.JSONObject.quote(value)
        val ok = if (success) "true" else "false"
        webView.evaluateJavascript(
            "if(window.WalloraGoogleNativeResult)window.WalloraGoogleNativeResult($safeId,$ok,$safeValue)",
            null
        )
    }

    inner class WallpaperBridge {
        @JavascriptInterface
        fun notificationsEnabled(): Boolean {
            return if (Build.VERSION.SDK_INT >= 33) {
                checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
            } else {
                getSystemService(NotificationManager::class.java).areNotificationsEnabled()
            }
        }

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
        if (active === this) active = null
        if (::webView.isInitialized) webView.destroy()
        super.onDestroy()
    }
}
