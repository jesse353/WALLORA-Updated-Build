package com.wallora.app

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.WallpaperManager
import android.content.ActivityNotFoundException
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.BitmapFactory
import android.net.Uri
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
import com.solana.mobilewalletadapter.clientlib.ActivityResultSender
import com.solana.mobilewalletadapter.clientlib.ConnectionIdentity
import com.solana.mobilewalletadapter.clientlib.MobileWalletAdapter
import com.solana.mobilewalletadapter.clientlib.Solana
import com.solana.mobilewalletadapter.clientlib.TransactionResult
import kotlinx.coroutines.launch
import org.json.JSONObject
import java.net.URI

class MainActivity : ComponentActivity() {
    companion object {
        @Volatile private var active: MainActivity? = null
        private const val GOOGLE_WEB_CLIENT_ID = "900030106226-tede4rdg5tc2jjijko3bt12u3c0s4ftj.apps.googleusercontent.com"
        fun deliverFcmToken(token: String) {
            active?.runOnUiThread { active?.pushTokenToWeb(token) }
        }
    }

    private lateinit var webView: WebView
    private lateinit var mwaActivityResultSender: ActivityResultSender
    private val mobileWalletAdapter: MobileWalletAdapter by lazy {
        MobileWalletAdapter(
            connectionIdentity = ConnectionIdentity(
                identityUri = Uri.parse("https://wallorawall.com"),
                iconUri = Uri.parse("https://wallorawall.com/wallora-icon.svg"),
                identityName = "WALLORA"
            )
        ).apply {
            // This is the production WALLORA network. The SDK defaults to devnet.
            blockchain = Solana.Mainnet
        }
    }
    private val allowedHost: String by lazy { URI(BuildConfig.WALLORA_URL).host ?: "" }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        if (allowedHost.isBlank() || allowedHost == "YOUR-WALLORA-DOMAIN") {
            Toast.makeText(this, "WALLORA could not load because its production address is missing.", Toast.LENGTH_LONG).show()
            finish()
            return
        }

        active = this
        // Register the Activity Result sender during onCreate, before the Activity is started.
        mwaActivityResultSender = ActivityResultSender(this)
        webView = WebView(this)
        webView.settings.javaScriptEnabled = true
        webView.settings.domStorageEnabled = true
        webView.settings.databaseEnabled = true
        webView.settings.allowFileAccess = false
        webView.settings.allowContentAccess = false
        webView.webChromeClient = WebChromeClient()
        webView.addJavascriptInterface(WallpaperBridge(), "WalloraWallpaper")
        webView.addJavascriptInterface(NativeGoogleAuthBridge(), "WalloraGoogleAuth")
        webView.addJavascriptInterface(NativeWalletBridge(), "WalloraMobileWallet")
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

    inner class NativeWalletBridge {
        @JavascriptInterface
        fun hasCompatibleWallet(): Boolean {
            val intent = Intent(Intent.ACTION_VIEW, Uri.parse("solana-wallet://v1/associate/local"))
                .addCategory(Intent.CATEGORY_BROWSABLE)
            return packageManager.queryIntentActivities(intent, PackageManager.MATCH_DEFAULT_ONLY).isNotEmpty()
        }

        @JavascriptInterface
        fun connect(callbackId: String) {
            lifecycleScope.launch {
                try {
                    val result = mobileWalletAdapter.transact(mwaActivityResultSender) { authResult ->
                        val account = authResult.accounts.firstOrNull()
                            ?: throw IllegalStateException("The wallet did not share a Solana account.")
                        encodeBase58(account.publicKey)
                    }
                    when (result) {
                        is TransactionResult.Success -> sendNativeWalletResult(callbackId, true, result.payload)
                        is TransactionResult.NoWalletFound -> sendNativeWalletResult(callbackId, false, result.message)
                        is TransactionResult.Failure -> sendNativeWalletResult(
                            callbackId, false, result.message.ifBlank { "The wallet connection failed." }
                        )
                    }
                } catch (e: Exception) {
                    sendNativeWalletResult(callbackId, false, e.message ?: "The wallet connection failed.")
                }
            }
        }

        @JavascriptInterface
        fun signMessage(callbackId: String, message: String) {
            lifecycleScope.launch {
                try {
                    val result = mobileWalletAdapter.transact(mwaActivityResultSender) { authResult ->
                        val account = authResult.accounts.firstOrNull()
                            ?: throw IllegalStateException("The wallet account is no longer authorized.")
                        val signed = signMessagesDetached(
                            arrayOf(message.toByteArray(Charsets.UTF_8)),
                            arrayOf(account.publicKey)
                        )
                        signed.messages.firstOrNull()?.signatures?.firstOrNull()
                            ?: throw IllegalStateException("The wallet did not return a message signature.")
                    }
                    when (result) {
                        is TransactionResult.Success -> sendNativeWalletResult(
                            callbackId, true, Base64.encodeToString(result.payload, Base64.NO_WRAP)
                        )
                        is TransactionResult.NoWalletFound -> sendNativeWalletResult(callbackId, false, result.message)
                        is TransactionResult.Failure -> sendNativeWalletResult(
                            callbackId, false, result.message.ifBlank { "Message signing failed." }
                        )
                    }
                } catch (e: Exception) {
                    sendNativeWalletResult(callbackId, false, e.message ?: "Message signing failed.")
                }
            }
        }
    }

    private fun sendNativeWalletResult(callbackId: String, success: Boolean, value: String) {
        if (!::webView.isInitialized) return
        val script = "window.WalloraNativeWalletResult && window.WalloraNativeWalletResult(" +
            JSONObject.quote(callbackId) + "," + success + "," + JSONObject.quote(value) + ")"
        runOnUiThread { webView.evaluateJavascript(script, null) }
    }

    private fun encodeBase58(bytes: ByteArray): String {
        if (bytes.isEmpty()) return ""
        val alphabet = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz"
        var number = java.math.BigInteger(1, bytes)
        val radix = java.math.BigInteger.valueOf(58)
        val encoded = StringBuilder()
        while (number > java.math.BigInteger.ZERO) {
            val parts = number.divideAndRemainder(radix)
            encoded.append(alphabet[parts[1].toInt()])
            number = parts[0]
        }
        var leadingZeroes = 0
        while (leadingZeroes < bytes.size && bytes[leadingZeroes] == 0.toByte()) {
            leadingZeroes++
        }
        repeat(leadingZeroes) { encoded.append('1') }
        return encoded.reverse().toString()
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
