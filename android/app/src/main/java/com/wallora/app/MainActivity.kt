package com.wallora.app

import android.app.WallpaperManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.os.Build
import android.content.pm.PackageManager
import android.Manifest
import android.content.Intent
import com.google.firebase.messaging.FirebaseMessaging
import androidx.credentials.CredentialManager
import androidx.credentials.GetCredentialRequest
import androidx.credentials.CustomCredential
import androidx.credentials.exceptions.GetCredentialException
import com.google.android.libraries.identity.googleid.GetGoogleIdOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import android.graphics.BitmapFactory
import android.os.Bundle
import android.util.Base64
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.result.ActivityResultLauncher
import androidx.activity.result.contract.ActivityResultContracts
import androidx.lifecycle.lifecycleScope
import com.solana.mobilewalletadapter.clientlib.protocol.MobileWalletAdapterClient
import com.solana.mobilewalletadapter.clientlib.scenario.LocalAssociationIntentCreator
import com.solana.mobilewalletadapter.clientlib.scenario.LocalAssociationScenario
import com.solana.mobilewalletadapter.clientlib.scenario.Scenario
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.math.BigInteger
import java.io.ByteArrayInputStream
import android.webkit.WebResourceResponse
import java.net.URI
import java.util.concurrent.TimeUnit

class MainActivity : ComponentActivity() {
    companion object {
        @Volatile private var active: MainActivity? = null
        fun deliverFcmToken(token: String) { active?.runOnUiThread { active?.pushTokenToWeb(token) } }
        private const val MWA_PREFS = "wallora_native_mwa"
        private const val GOOGLE_WEB_CLIENT_ID = "900030106226-tede4rdg5tc2jjijko3bt12u3c0s4ftj.apps.googleusercontent.com"
    }

    private lateinit var webView: WebView
    private val allowedHost: String by lazy { URI(BuildConfig.WALLORA_URL).host ?: "" }
    private val mwaLauncher: ActivityResultLauncher<Intent> =
        registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { }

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
        webView.addJavascriptInterface(NativeWalletBridge(), "WalloraNativeMWA")
        webView.addJavascriptInterface(NativeGoogleAuthBridge(), "WalloraGoogleAuth")
        webView.webViewClient = object : WebViewClient() {
            override fun onPageFinished(view: WebView, url: String) {
                super.onPageFinished(view, url)
                FirebaseMessaging.getInstance().token.addOnSuccessListener { token ->
                    val safe = JSONObject.quote(token)
                    view.evaluateJavascript("window.WalloraPush && window.WalloraPush.registerNativeToken($safe).catch(function(e){console.warn(e)})", null)
                    val target = intent?.getStringExtra("wallora_notification_url")
                    if (!target.isNullOrBlank()) {
                        val safeTarget = JSONObject.quote(target)
                        view.evaluateJavascript("window.location.href = new URL($safeTarget, window.location.origin).href", null)
                        intent.removeExtra("wallora_notification_url")
                    }
                }
            }
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? {
                val uri = request.url
                // The APK loads the live site, whose config asset may be stale or misrouted.
                // Pin the existing public Firebase web config inside the native app so Google
                // sign-in always selects Firebase and reaches the native Credential Manager bridge.
                if (uri.scheme == "https" && uri.host == allowedHost && uri.path == "/wallora-config.js") {
                    val config = """
                        window.WALLORA_CONFIG = {
                          AUTH_PROVIDER: 'firebase',
                          FIREBASE_VAPID_KEY: 'BFss9_RBQtxj8wk_Wx7Phr749c7XOZOw2jyYVYMEi4QKtAoiVkpngaj1fZubYREjDDZrQ3yvQYq_Y-QyyjFjOSg',
                          FIREBASE_CONFIG: {
                            apiKey: 'AIzaSyDh47nP5KzUVPN8QTkcMIi1SwBy8wX2NdU',
                            authDomain: 'wallorawall.com',
                            projectId: 'wallora-9c038',
                            storageBucket: 'wallora-9c038.firebasestorage.app',
                            messagingSenderId: '900030106226',
                            appId: '1:900030106226:web:363bb580bd5fbea0bd50eb',
                            measurementId: 'G-JEHWG4EXNE'
                          }
                        };
                    """.trimIndent()
                    return WebResourceResponse(
                        "application/javascript",
                        "UTF-8",
                        ByteArrayInputStream(config.toByteArray(Charsets.UTF_8))
                    )
                }
                return super.shouldInterceptRequest(view, request)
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
        val safe = JSONObject.quote(token)
        webView.evaluateJavascript("window.WalloraPush && window.WalloraPush.registerNativeToken($safe).catch(function(e){console.warn(e)})", null)
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel("wallora_updates", "WALLORA updates", NotificationManager.IMPORTANCE_DEFAULT)
            getSystemService(NotificationManager::class.java).createNotificationChannel(channel)
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        val target = intent.getStringExtra("wallora_notification_url") ?: return
        if (::webView.isInitialized) {
            val safeTarget = JSONObject.quote(target)
            webView.evaluateJavascript("window.location.href = new URL($safeTarget, window.location.origin).href", null)
        }
    }

    private fun walletIdentityUri() = android.net.Uri.parse(BuildConfig.WALLORA_URL)
    private fun walletIconUri() = android.net.Uri.parse("/favicon.ico")

    private suspend fun <T> withWalletSession(action: (MobileWalletAdapterClient) -> T): T =
        withContext(Dispatchers.IO) {
            val scenario = LocalAssociationScenario(Scenario.DEFAULT_CLIENT_TIMEOUT_MS)
            try {
                val associationIntent = LocalAssociationIntentCreator.createAssociationIntent(
                    null, scenario.port, scenario.session
                )
                withContext(Dispatchers.Main) { mwaLauncher.launch(associationIntent) }
                val client = scenario.start().get(60, TimeUnit.SECONDS)
                action(client)
            } finally {
                try { scenario.close().get(2, TimeUnit.SECONDS) } catch (_: Exception) { }
            }
        }

    private fun connectNativeWallet(callbackId: String) {
        lifecycleScope.launch {
            try {
                if (!LocalAssociationIntentCreator.isWalletEndpointAvailable(packageManager)) {
                    throw IllegalStateException("No compatible Solana Mobile wallet was detected on this device.")
                }
                val address = withWalletSession { client ->
                    val result = client.authorize(
                        walletIdentityUri(), walletIconUri(), "WALLORA",
                        "solana:mainnet", null, null, null, null
                    ).get(60, TimeUnit.SECONDS)
                    val account = result.accounts.firstOrNull()
                        ?: throw IllegalStateException("The wallet did not return an authorized account.")
                    getSharedPreferences(MWA_PREFS, MODE_PRIVATE).edit()
                        .putString("auth_token", result.authToken)
                        .putString("public_key", Base64.encodeToString(account.publicKey, Base64.NO_WRAP))
                        .apply()
                    encodeBase58(account.publicKey)
                }
                sendNativeWalletResult(callbackId, true, address)
            } catch (e: Exception) {
                sendNativeWalletResult(callbackId, false, e.message ?: "Wallet connection failed.")
            }
        }
    }

    private fun signNativeWalletMessage(callbackId: String, messageBase64: String) {
        lifecycleScope.launch {
            try {
                val prefs = getSharedPreferences(MWA_PREFS, MODE_PRIVATE)
                val authToken = prefs.getString("auth_token", null)
                    ?: throw IllegalStateException("Connect your wallet again before signing.")
                val publicKeyBase64 = prefs.getString("public_key", null)
                    ?: throw IllegalStateException("No connected wallet account was found.")
                val publicKey = Base64.decode(publicKeyBase64, Base64.DEFAULT)
                val message = Base64.decode(messageBase64, Base64.DEFAULT)
                val signature = withWalletSession { client ->
                    client.reauthorize(walletIdentityUri(), walletIconUri(), "WALLORA", authToken)
                        .get(60, TimeUnit.SECONDS)
                    client.signMessagesDetached(arrayOf(message), arrayOf(publicKey))
                        .get(60, TimeUnit.SECONDS).messages.first().signatures.first()
                }
                sendNativeWalletResult(callbackId, true, Base64.encodeToString(signature, Base64.NO_WRAP))
            } catch (e: Exception) {
                sendNativeWalletResult(callbackId, false, e.message ?: "Wallet message signing failed.")
            }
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
                val request = GetCredentialRequest.Builder().addCredentialOption(option).build()
                val result = CredentialManager.create(this@MainActivity).getCredential(this@MainActivity, request)
                val credential = result.credential as? CustomCredential
                    ?: throw IllegalStateException("Google did not return a supported sign-in credential.")
                if (credential.type != GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL) {
                    throw IllegalStateException("Google returned an unexpected sign-in credential.")
                }
                val idToken = GoogleIdTokenCredential.createFrom(credential.data).idToken
                sendNativeGoogleResult(callbackId, true, idToken)
            } catch (e: GetCredentialException) {
                val message = if (e is androidx.credentials.exceptions.GetCredentialCancellationException) "Google sign-in was cancelled."
                    else e.message ?: "Google sign-in could not be completed. Check Google Play services and try again."
                sendNativeGoogleResult(callbackId, false, message)
            } catch (e: Exception) {
                sendNativeGoogleResult(callbackId, false, e.message ?: "Google sign-in failed.")
            }
        }
    }

    private fun sendNativeGoogleResult(callbackId: String, success: Boolean, value: String) {
        if (!::webView.isInitialized) return
        val script = "window.WalloraNativeGoogleResult && window.WalloraNativeGoogleResult(" +
            "${JSONObject.quote(callbackId)},$success,${JSONObject.quote(value)})"
        runOnUiThread { webView.evaluateJavascript(script, null) }
    }

    inner class NativeGoogleAuthBridge {
        @JavascriptInterface
        fun signIn(callbackId: String) {
            runOnUiThread { requestNativeGoogleToken(callbackId) }
        }
    }
    private fun sendNativeWalletResult(callbackId: String, success: Boolean, value: String) {
        if (!::webView.isInitialized) return
        val script = "window.WalloraNativeWalletResult && window.WalloraNativeWalletResult(" +
            "${JSONObject.quote(callbackId)},$success,${JSONObject.quote(value)})"
        runOnUiThread { webView.evaluateJavascript(script, null) }
    }

    private fun encodeBase58(input: ByteArray): String {
        val alphabet = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz"
        var number = BigInteger(1, input)
        val encoded = StringBuilder()
        val radix = BigInteger.valueOf(58)
        while (number > BigInteger.ZERO) {
            val parts = number.divideAndRemainder(radix)
            encoded.append(alphabet[parts[1].toInt()])
            number = parts[0]
        }
        input.takeWhile { it == 0.toByte() }.forEach { encoded.append('1') }
        return encoded.reverse().toString()
    }

    private fun decodeBase58(value: String): ByteArray {
        val alphabet = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz"
        var number = BigInteger.ZERO
        val radix = BigInteger.valueOf(58)
        value.forEach { char ->
            val digit = alphabet.indexOf(char)
            require(digit >= 0) { "Invalid Solana wallet address." }
            number = number.multiply(radix).add(BigInteger.valueOf(digit.toLong()))
        }
        val raw = number.toByteArray().let { if (it.size > 1 && it[0] == 0.toByte()) it.copyOfRange(1, it.size) else it }
        val leadingZeroes = value.takeWhile { it == '1' }.length
        return ByteArray(leadingZeroes) + raw
    }

    inner class NativeWalletBridge {
        @JavascriptInterface
        fun isWalletAvailable(): Boolean =
            LocalAssociationIntentCreator.isWalletEndpointAvailable(packageManager)

        @JavascriptInterface
        fun connectWallet(callbackId: String) {
            runOnUiThread { connectNativeWallet(callbackId) }
        }

        @JavascriptInterface
        fun signMessage(callbackId: String, messageBase64: String) {
            runOnUiThread { signNativeWalletMessage(callbackId, messageBase64) }
        }

        @JavascriptInterface
        fun disconnectWallet(callbackId: String) {
            getSharedPreferences(MWA_PREFS, MODE_PRIVATE).edit().clear().apply()
            sendNativeWalletResult(callbackId, true, "OK")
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

    override fun onBackPressed() {
        if (::webView.isInitialized && webView.canGoBack()) webView.goBack() else super.onBackPressed()
    }

    override fun onDestroy() {
        if (active === this) active = null
        if (::webView.isInitialized) webView.destroy()
        super.onDestroy()
    }
}
