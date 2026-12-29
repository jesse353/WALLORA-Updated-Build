package com.wallora.app

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.WallpaperManager
import android.content.ActivityNotFoundException
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.BitmapFactory
import android.os.Build
import android.os.Bundle
import android.util.Base64
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.GetCredentialException
import androidx.lifecycle.lifecycleScope
import com.google.android.libraries.identity.googleid.GetGoogleIdOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import com.google.firebase.messaging.FirebaseMessaging
import kotlinx.coroutines.launch
import org.json.JSONObject
import java.net.URI

class MainActivity : ComponentActivity() {
    companion object {
        @Volatile private var active: MainActivity? = null
        private const val GOOGLE_WEB_CLIENT_ID = "900030106226-tede4rdg5tc2jjijko3bt12u3c4s0ftj.apps.googleusercontent.com"
        fun deliverFcmToken(token: String) {
            active?.runOnUiThread { active?.pushTokenToWeb(token) }
        }
    }

    private lateinit var webView: WebView
    private val allowedHost: String by lazy { URI(BuildConfig.WALLORA_URL).host ?: "" }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        if (allowedHost.isBlank() || allowedHost == "YOUR-WALLORA-DOMAIN") {
            Toast.makeText(this, "WALLORA could not load because its production address is missing.", Toast.LENGTH_LONG).show()
            finish()
            return
        }

        active = this
        webView = WebView(this)
        webView.settings.javaScriptEnabled = true
        webView.settings.domStorageEnabled = true
        webView.settings.databaseEnabled = true
        webView.settings.allowFileAccess = false
        webView.settings.allowContentAccess = false
        webView.webChromeClient = WebChromeClient()
        webView.addJavascriptInterface(WallpaperBridge(), "WalloraWallpaper")
        webView.addJavascriptInterface(NativeGoogleAuthBridge(), "WalloraGoogleAuth")
        webView.webViewClient = object : WebViewClient() {
            override fun onPageFinished(view: WebView, url: String) {
                super.onPageFinished(view, url)
                FirebaseMessaging.getInstance().token.addOnSuccessListener { token ->
                    val safe = JSONObject.quote(token)
                    view.evaluateJavascript(
                        "window.WalloraPush && window.WalloraPush.registerNativeToken($safe).catch(function(e){console.warn(e)})",
                        null
                    )
                    val target = intent?.getStringExtra("wallora_notification_url")
                    if (!target.isNullOrBlank()) {
                        val safeTarget = JSONObject.quote(target)
                        view.evaluateJavascript(
                            "window.location.href = new URL($safeTarget, window.location.origin).href",
                            null
                        )
                        intent.removeExtra("wallora_notification_url")
                    }
                }
            }

            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val uri = request.url
                if (uri.scheme == "https" && uri.host == allowedHost) return false

                // Pass the official Solana Mobile Wallet Adapter association URI
                // to Android instead of allowing WebView to swallow the wallet launch.
                if (uri.scheme == "solana-wallet") {
                    try {
                        startActivity(Intent(Intent.ACTION_VIEW, uri).addCategory(Intent.CATEGORY_BROWSABLE))
                    } catch (_: ActivityNotFoundException) {
                        Toast.makeText(
                            this@MainActivity,
                            "No compatible Solana wallet was found on this device.",
                            Toast.LENGTH_LONG
                        ).show()
                    }
                    return true
                }

                // Keep external websites outside the privileged WALLORA WebView.
                if (uri.scheme == "https") {
                    try {
                        startActivity(Intent(Intent.ACTION_VIEW, uri))
                    } catch (_: ActivityNotFoundException) {
                        Toast.makeText(this@MainActivity, "No browser is available to open this link.", Toast.LENGTH_SHORT).show()
                    }
                }
                return true
            }
        }

        createNotificationChannel()
        if (Build.VERSION.SDK_INT >= 33 &&
            checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) {
            requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), 701)
        }

        setContentView(webView)
        webView.loadUrl(BuildConfig.WALLORA_URL)
    }

    private fun pushTokenToWeb(token: String) {
        if (!::webView.isInitialized) return
        val safe = JSONObject.quote(token)
        webView.evaluateJavascript(
            "window.WalloraPush && window.WalloraPush.registerNativeToken($safe).catch(function(e){console.warn(e)})",
            null
        )
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                "wallora_updates",
                "WALLORA updates",
                NotificationManager.IMPORTANCE_DEFAULT
            )
            getSystemService(NotificationManager::class.java).createNotificationChannel(channel)
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        val target = intent.getStringExtra("wallora_notification_url") ?: return
        if (::webView.isInitialized) {
            val safeTarget = JSONObject.quote(target)
            webView.evaluateJavascript(
                "window.location.href = new URL($safeTarget, window.location.origin).href",
                null
            )
        }
    }

    private fun requestNativeGoogleToken(callbackId: String) {
        lifecycleScope.launch {
            try {
                val option = GetGoogleIdOption.Builder()
                    .setFilterByAuthorizedAccounts(false)
                    .setServerClientId(GOOGLE_WEB_CLIENT_ID)
                    .setAutoSelectEnabled(false)
                    .build()
                val request = GetCredentialRequest.Builder()
                    .addCredentialOption(option)
                    .build()
                val result = CredentialManager.create(this@MainActivity)
                    .getCredential(this@MainActivity, request)
                val credential = result.credential as? CustomCredential
                    ?: throw IllegalStateException("Google did not return a supported sign-in credential.")
                if (credential.type != GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL) {
                    throw IllegalStateException("Google returned an unexpected sign-in credential.")
                }
                val idToken = GoogleIdTokenCredential.createFrom(credential.data).idToken
                sendNativeGoogleResult(callbackId, true, idToken)
            } catch (_: GetCredentialCancellationException) {
                sendNativeGoogleResult(callbackId, false, "Google sign-in was cancelled.")
            } catch (e: GetCredentialException) {
                sendNativeGoogleResult(
                    callbackId,
                    false,
                    e.message ?: "Google sign-in could not be completed. Check Google Play services and try again."
                )
            } catch (e: Exception) {
                sendNativeGoogleResult(callbackId, false, e.message ?: "Google sign-in failed.")
            }
        }
    }

    private fun sendNativeGoogleResult(callbackId: String, success: Boolean, value: String) {
        if (!::webView.isInitialized) return
        val script = "window.WalloraNativeGoogleResult && window.WalloraNativeGoogleResult(" +
            JSONObject.quote(callbackId) + "," + success + "," + JSONObject.quote(value) + ")"
        runOnUiThread { webView.evaluateJavascript(script, null) }
    }

    inner class NativeGoogleAuthBridge {
        @JavascriptInterface
        fun signIn(callbackId: String) {
            runOnUiThread { requestNativeGoogleToken(callbackId) }
        }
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

    @Deprecated("Deprecated in Android")
    override fun onBackPressed() {
        if (::webView.isInitialized && webView.canGoBack()) webView.goBack() else super.onBackPressed()
    }

    override fun onDestroy() {
        if (active === this) active = null
        if (::webView.isInitialized) webView.destroy()
        super.onDestroy()
    }
}
