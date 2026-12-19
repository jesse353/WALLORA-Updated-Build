package com.wallora.app

import android.app.WallpaperManager
import android.graphics.BitmapFactory
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import androidx.activity.ComponentActivity
import androidx.activity.result.contract.ActivityResultContracts
import androidx.lifecycle.lifecycleScope
import com.funkatronics.encoders.Base58
import com.solana.mobilewalletadapter.clientlib.ActivityResultSender
import com.solana.mobilewalletadapter.clientlib.ConnectionIdentity
import com.solana.mobilewalletadapter.clientlib.MobileWalletAdapter
import com.solana.mobilewalletadapter.clientlib.TransactionResult
import com.solana.mobilewalletadapter.clientlib.successPayload
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.text.NumberFormat
import java.util.Locale

class MainActivity : ComponentActivity() {
    private val amber = Color.rgb(239, 145, 55)
    private val background = Color.rgb(10, 10, 11)
    private val panel = Color.rgb(27, 27, 29)
    private lateinit var root: LinearLayout
    private lateinit var walletStatus: TextView
    private lateinit var walletDetails: TextView
    private lateinit var marketDetails: TextView
    private lateinit var eventsDetails: TextView
    private lateinit var connectButton: Button
    private lateinit var signButton: Button
    private lateinit var sender: ActivityResultSender
    private var connectedPublicKey: ByteArray? = null

    private val walletAdapter by lazy {
        MobileWalletAdapter(
            connectionIdentity = ConnectionIdentity(
                identityUri = Uri.parse("https://wallorawall.com"),
                iconUri = Uri.parse("https://wallorawall.com/favicon.ico"),
                identityName = "WALLORA"
            )
        )
    }

    private val imagePicker = registerForActivityResult(ActivityResultContracts.GetContent()) { uri ->
        if (uri != null) applyWallpaper(uri)
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.statusBarColor = background
        window.navigationBarColor = background
        sender = ActivityResultSender(this)
        buildScreen()
        refreshMarket()
        refreshEvents()
    }

    private fun buildScreen() {
        val scroll = ScrollView(this).apply { setBackgroundColor(this@MainActivity.background) }
        root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(22, 28, 22, 36)
        }
        scroll.addView(root)
        setContentView(scroll)

        root.addView(label("WALLORA", 32f, amber, true))
        root.addView(label("NATIVE SOLANA EXPERIENCE", 11f, Color.LTGRAY, true).apply {
            setPadding(0, 3, 0, 24)
        })
        root.addView(label("Your wallpaper universe.", 23f, Color.WHITE, true))
        root.addView(label("Made for Solana Mobile. Native wallet authorization, live Solana data and Android wallpaper controls.", 14f, Color.LTGRAY, false).apply {
            setPadding(0, 8, 0, 22)
        })

        sectionTitle("WALLET")
        walletStatus = label("Not connected", 14f, Color.LTGRAY, true)
        root.addView(walletStatus)
        walletDetails = panelText("Connect a compatible Solana Mobile Wallet Adapter wallet.")
        root.addView(walletDetails, matchWrap())
        connectButton = actionButton("CONNECT SOLANA WALLET").apply { setOnClickListener { connectWallet() } }
        root.addView(connectButton, matchWrap())
        signButton = actionButton("SIGN WALLORA VERIFICATION MESSAGE").apply {
            isEnabled = false
            alpha = 0.45f
            setOnClickListener { signMessage() }
        }
        root.addView(signButton, matchWrap())
        root.addView(label("Wallet connection and signing are approved in your wallet. WALLORA never requests your recovery phrase or private key.", 11f, Color.LTGRAY, false).apply {
            setPadding(0, 0, 0, 8)
        })

        sectionTitle("SOLANA PULSE")
        marketDetails = panelText("Loading live SOL market data…")
        root.addView(marketDetails, matchWrap())
        root.addView(actionButton("REFRESH MARKET DATA").apply { setOnClickListener { refreshMarket() } }, matchWrap())
        root.addView(label("Source: CoinGecko via WALLORA server. Updated when refreshed.", 11f, Color.LTGRAY, false).apply {
            setPadding(0, 0, 0, 8)
        })

        sectionTitle("SOLANA EVENTS")
        eventsDetails = panelText("Loading verified event feed…")
        root.addView(eventsDetails, matchWrap())
        root.addView(actionButton("REFRESH EVENTS").apply { setOnClickListener { refreshEvents() } }, matchWrap())
        root.addView(label("Source attribution and event links are supplied by the Solana Foundation public calendar feed.", 11f, Color.LTGRAY, false).apply {
            setPadding(0, 0, 0, 8)
        })

        sectionTitle("WALLPAPER")
        root.addView(panelText("Choose an image from your phone and apply it directly as your Android home-screen wallpaper."))
        root.addView(actionButton("CHOOSE PHONE IMAGE").apply { setOnClickListener { imagePicker.launch("image/*") } }, matchWrap())
        root.addView(label("Native Android wallpaper control. The image stays on your device.", 11f, Color.LTGRAY, false).apply {
            setPadding(0, 0, 0, 8)
        })

        root.addView(label("WALLORA · Native Android foundation", 11f, Color.GRAY, false).apply {
            gravity = Gravity.CENTER
            setPadding(0, 24, 0, 0)
        })
    }

    private fun sectionTitle(text: String) {
        root.addView(label(text, 17f, amber, true).apply { setPadding(0, 24, 0, 10) })
    }

    private fun label(text: String, size: Float, color: Int, bold: Boolean): TextView =
        TextView(this).apply {
            this.text = text
            textSize = size
            setTextColor(color)
            if (bold) setTypeface(typeface, android.graphics.Typeface.BOLD)
        }

    private fun panelText(text: String) = label(text, 14f, Color.WHITE, false).apply {
        setBackgroundColor(panel)
        setPadding(16, 16, 16, 16)
    }

    private fun actionButton(text: String) = Button(this).apply {
        this.text = text
        setTextColor(Color.BLACK)
        setBackgroundColor(amber)
        isAllCaps = false
        gravity = Gravity.CENTER
        minHeight = 52
    }

    private fun matchWrap() = LinearLayout.LayoutParams(
        ViewGroup.LayoutParams.MATCH_PARENT,
        ViewGroup.LayoutParams.WRAP_CONTENT
    ).apply { bottomMargin = 10 }

    private fun connectWallet() {
        connectButton.isEnabled = false
        walletStatus.text = "Waiting for wallet approval…"
        lifecycleScope.launch {
            when (val result = walletAdapter.connect(sender)) {
                is TransactionResult.Success -> {
                    connectedPublicKey = result.authResult.publicKey
                    walletDetails.text = "Account\n" + Base58.encodeToString(result.authResult.publicKey)
                    walletStatus.text = "Wallet connected"
                    connectButton.text = "WALLET CONNECTED"
                    signButton.isEnabled = true
                    signButton.alpha = 1f
                }
                is TransactionResult.NoWalletFound -> {
                    walletStatus.text = "No compatible wallet found. Install or update a Solana MWA wallet."
                    connectButton.isEnabled = true
                }
                is TransactionResult.Failure -> {
                    walletStatus.text = "Connection failed: ${result.e.message ?: "Please try again."}"
                    connectButton.isEnabled = true
                }
            }
        }
    }

    private fun signMessage() {
        if (connectedPublicKey == null) return
        signButton.isEnabled = false
        walletStatus.text = "Approve the signing request in your wallet…"
        lifecycleScope.launch {
            when (val result = walletAdapter.transact(sender) { auth ->
                signMessagesDetached(
                    arrayOf("WALLORA native Seeker verification".toByteArray(Charsets.UTF_8)),
                    arrayOf(auth.accounts.first().publicKey)
                )
            }) {
                is TransactionResult.Success -> {
                    val signature = result.successPayload?.messages?.firstOrNull()?.signatures?.firstOrNull()
                    walletStatus.text = if (signature != null) "Message signature approved by wallet." else "Wallet returned no signature."
                    signButton.isEnabled = true
                }
                is TransactionResult.NoWalletFound -> {
                    walletStatus.text = "Wallet not found. Reconnect and retry."
                    signButton.isEnabled = true
                }
                is TransactionResult.Failure -> {
                    walletStatus.text = "Signing failed: ${result.e.message ?: "Please try again."}"
                    signButton.isEnabled = true
                }
            }
        }
    }

    private fun refreshMarket() {
        marketDetails.text = "Refreshing CoinGecko market data…"
        lifecycleScope.launch {
            try {
                val data = withContext(Dispatchers.IO) {
                    val connection = (URL("https://wallorawall.com/api/coingecko?type=market").openConnection() as HttpURLConnection).apply {
                        connectTimeout = 12000
                        readTimeout = 12000
                        requestMethod = "GET"
                    }
                    try {
                        if (connection.responseCode !in 200..299) {
                            val error = connection.errorStream?.bufferedReader()?.use { it.readText() }
                            throw IllegalStateException(JSONObject(error ?: "{}").optString("error", "Market service unavailable (HTTP ${connection.responseCode})."))
                        }
                        val array = JSONArray(connection.inputStream.bufferedReader().use { it.readText() })
                        array.optJSONObject(0) ?: throw IllegalStateException("SOL market data was empty.")
                    } finally { connection.disconnect() }
                }
                val price = data.optDouble("current_price", Double.NaN)
                val change = data.optDouble("price_change_percentage_24h", Double.NaN)
                val cap = data.optDouble("market_cap", Double.NaN)
                val volume = data.optDouble("total_volume", Double.NaN)
                if (price.isNaN()) throw IllegalStateException("CoinGecko returned incomplete SOL data.")
                val money = NumberFormat.getCurrencyInstance(Locale.US)
                marketDetails.text = "SOL  ${money.format(price)}\n24-hour movement  ${if (change.isNaN()) "Unavailable" else String.format(Locale.US, "%+.2f%%", change)}\nMarket cap  ${if (cap.isNaN()) "Unavailable" else money.format(cap)}\n24-hour volume  ${if (volume.isNaN()) "Unavailable" else money.format(volume)}\n\nSource: CoinGecko\nUpdated: ${java.text.SimpleDateFormat("yyyy-MM-dd HH:mm:ss z", Locale.getDefault()).format(java.util.Date())}"
            } catch (error: Exception) {
                marketDetails.text = "SOL market data unavailable.\n${error.message ?: "Check your connection and retry."}"
            }
        }
    }

    private fun refreshEvents() {
        eventsDetails.text = "Refreshing official Solana event feed…"
        lifecycleScope.launch {
            try {
                val result = withContext(Dispatchers.IO) {
                    val connection = (URL("https://wallorawall.com/api/solana-events").openConnection() as HttpURLConnection).apply {
                        connectTimeout = 10000
                        readTimeout = 12000
                        requestMethod = "GET"
                    }
                    try {
                        if (connection.responseCode !in 200..299) throw IllegalStateException("Calendar service returned HTTP ${connection.responseCode}.")
                        JSONObject(connection.inputStream.bufferedReader().use { it.readText() })
                    } finally { connection.disconnect() }
                }
                if (!result.optBoolean("success")) throw IllegalStateException(result.optString("error", "Event feed unavailable."))
                val events = result.optJSONArray("events") ?: JSONArray()
                val lines = mutableListOf<String>()
                for (i in 0 until minOf(events.length(), 8)) {
                    val event = events.optJSONObject(i) ?: continue
                    val title = event.optString("title", "Solana event")
                    val date = event.optString("startAt")
                    val place = event.optString("place")
                    lines.add("• $title\n  ${date.ifBlank { "Date not supplied" }}${if (place.isBlank()) "" else " · $place"}")
                }
                eventsDetails.text = if (lines.isEmpty()) "No upcoming dated events are currently listed.\nSource checked: ${result.optString("checkedAt", "just now")}" else lines.joinToString("\n\n") + "\n\nSource: Solana Foundation · Luma\nChecked: ${result.optString("checkedAt", "just now")}"
            } catch (error: Exception) {
                eventsDetails.text = "Solana events unavailable.\n${error.message ?: "Check your connection and retry."}"
            }
        }
    }

    private fun applyWallpaper(uri: Uri) {
        lifecycleScope.launch {
            try {
                val bitmap = withContext(Dispatchers.IO) {
                    contentResolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it) }
                        ?: throw IllegalStateException("Could not read the selected image.")
                }
                try {
                    withContext(Dispatchers.IO) {
                        WallpaperManager.getInstance(this@MainActivity).setBitmap(bitmap, null, true, WallpaperManager.FLAG_SYSTEM)
                    }
                    walletStatus.text = "Wallpaper applied successfully."
                } finally {
                    bitmap.recycle()
                }
            } catch (error: Exception) {
                walletStatus.text = "Could not apply wallpaper: ${error.message ?: "Please try another image."}"
            }
        }
    }
}
