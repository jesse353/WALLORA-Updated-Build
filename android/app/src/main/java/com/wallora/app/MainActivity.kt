package com.wallora.app

import androidx.activity.ComponentActivity
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.view.Gravity
import android.view.ViewGroup
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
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
import java.net.HttpURLConnection
import java.net.URL

class MainActivity : ComponentActivity() {
    private val amber = Color.rgb(239, 145, 55)
    private val background = Color.rgb(12, 12, 13)
    private val panel = Color.rgb(27, 27, 29)
    private lateinit var status: TextView
    private lateinit var walletText: TextView
    private lateinit var marketText: TextView
    private lateinit var connectButton: Button
    private lateinit var signButton: Button
    private lateinit var sender: ActivityResultSender

    private val walletAdapter by lazy {
        MobileWalletAdapter(
            connectionIdentity = ConnectionIdentity(
                identityUri = Uri.parse("https://wallora-pink.vercel.app"),
                iconUri = Uri.parse("https://wallora-pink.vercel.app/favicon.ico"),
                identityName = "WALLORA"
            )
        )
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        sender = ActivityResultSender(this)
        buildScreen()
        loadSolanaMarket()
    }

    private fun buildScreen() {
        val scroll = ScrollView(this).apply { setBackgroundColor(this@MainActivity.background) }
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(24, 36, 24, 32)
        }
        scroll.addView(root)
        setContentView(scroll)

        root.addView(label("WALLORA", 30f, amber, true))
        root.addView(label("NATIVE SOLANA EDITION", 11f, Color.LTGRAY, true).apply {
            setPadding(0, 4, 0, 28)
        })
        root.addView(label("Your wallpaper universe.", 22f, Color.WHITE, true))
        root.addView(label("A native Android experience with Solana Mobile Wallet Adapter.", 14f, Color.LTGRAY, false).apply {
            setPadding(0, 8, 0, 26)
        })

        status = label("Wallet not connected", 14f, Color.LTGRAY, false)
        status.setPadding(0, 0, 0, 12)
        root.addView(status)

        walletText = label("Connect Jupiter Mobile to get started.", 13f, Color.WHITE, false)
        walletText.setBackgroundColor(panel)
        walletText.setPadding(16, 18, 16, 18)
        root.addView(walletText, matchWrap())

        connectButton = actionButton("CONNECT JUPITER WALLET")
        connectButton.setOnClickListener { connectWallet() }
        root.addView(connectButton, matchWrap())

        signButton = actionButton("SIGN A WALLORA MESSAGE").apply {
            isEnabled = false
            alpha = 0.45f
            setOnClickListener { signMessage() }
        }
        root.addView(signButton, matchWrap())

        root.addView(label("SOLANA PULSE", 18f, amber, true).apply {
            setPadding(0, 32, 0, 10)
        })
        marketText = label("Loading SOL market data…", 14f, Color.WHITE, false).apply {
            setBackgroundColor(panel)
            setPadding(16, 18, 16, 18)
        }
        root.addView(marketText, matchWrap())

        root.addView(label("CoinGecko data is requested from WALLORA's server endpoint. No CoinGecko API key is stored in this APK.", 11f, Color.LTGRAY, false).apply {
            setPadding(0, 10, 0, 0)
        })
    }

    private fun label(text: String, size: Float, color: Int, bold: Boolean): TextView =
        TextView(this).apply {
            this.text = text
            textSize = size
            setTextColor(color)
            if (bold) setTypeface(typeface, android.graphics.Typeface.BOLD)
        }

    private fun actionButton(text: String): Button = Button(this).apply {
        this.text = text
        setTextColor(Color.BLACK)
        setBackgroundColor(amber)
        isAllCaps = false
        gravity = Gravity.CENTER
    }

    private fun matchWrap() = LinearLayout.LayoutParams(
        ViewGroup.LayoutParams.MATCH_PARENT,
        ViewGroup.LayoutParams.WRAP_CONTENT
    ).apply { bottomMargin = 14 }

    private fun connectWallet() {
        connectButton.isEnabled = false
        status.text = "Waiting for wallet approval…"
        lifecycleScope.launch {
            when (val result = walletAdapter.connect(sender)) {
                is TransactionResult.Success -> {
                    val publicKey = Base58.encodeToString(result.authResult.publicKey)
                    walletText.text = "Wallet: ${result.authResult.accountLabel ?: "Jupiter"}\n\n$publicKey"
                    status.text = "Wallet connected"
                    signButton.isEnabled = true
                    signButton.alpha = 1f
                    connectButton.text = "WALLET CONNECTED"
                }
                is TransactionResult.NoWalletFound -> {
                    status.text = "No compatible MWA wallet found. Open/update Jupiter Mobile and try again."
                    connectButton.isEnabled = true
                }
                is TransactionResult.Failure -> {
                    status.text = "Connection failed: ${result.e.message ?: "Please try again."}"
                    connectButton.isEnabled = true
                }
            }
        }
    }

    private fun signMessage() {
        signButton.isEnabled = false
        status.text = "Approve the message-signing request in your wallet…"
        lifecycleScope.launch {
            when (val result = walletAdapter.transact(sender) { auth ->
                signMessagesDetached(
                    arrayOf("WALLORA native MWA verification".toByteArray(Charsets.UTF_8)),
                    arrayOf(auth.accounts.first().publicKey)
                )
            }) {
                is TransactionResult.Success -> {
                    val signature = result.successPayload?.messages?.firstOrNull()?.signatures?.firstOrNull()
                    status.text = if (signature != null) {
                        "Message signed successfully. Signature: ${Base58.encodeToString(signature)}"
                    } else {
                        "Wallet returned no message signature. Please retry."
                    }
                    signButton.isEnabled = true
                }
                is TransactionResult.NoWalletFound -> {
                    status.text = "Wallet not found. Reconnect and try again."
                    signButton.isEnabled = true
                }
                is TransactionResult.Failure -> {
                    status.text = "Signing failed: ${result.e.message ?: "Please try again."}"
                    signButton.isEnabled = true
                }
            }
        }
    }

    private fun loadSolanaMarket() {
        lifecycleScope.launch {
            try {
                val summary = withContext(Dispatchers.IO) {
                    val connection = (URL("https://wallora-pink.vercel.app/api/coingecko?type=market").openConnection() as HttpURLConnection)
                    connection.requestMethod = "GET"
                    connection.connectTimeout = 12000
                    connection.readTimeout = 12000
                    try {
                        if (connection.responseCode !in 200..299) error("Market endpoint returned ${connection.responseCode}")
                        val body = connection.inputStream.bufferedReader().use { it.readText() }
                        val coin = JSONArray(body).optJSONObject(0) ?: error("No SOL market data")
                        val price = coin.optDouble("current_price")
                        val change = coin.optDouble("price_change_percentage_24h")
                        "SOL  $" + String.format("%.2f", price) + "\n24h change  " + String.format("%+.2f%%", change)
                    } finally {
                        connection.disconnect()
                    }
                }
                marketText.text = summary
            } catch (e: Exception) {
                marketText.text = "SOL market data is temporarily unavailable.\n${e.message ?: "Try again later."}"
            }
        }
    }
}
