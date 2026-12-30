const fs = require('node:fs');
const path = require('node:path');
const projectDir = path.resolve(process.argv[2] || 'wallora-seeker');
const sourcePath = path.join(projectDir, 'app/src/main/java/com/solanamobile/webshell/MainActivity.kt');
const gradlePath = path.join(projectDir, 'app/build.gradle.kts');
const googleJsonPath = path.resolve('android/app/google-services.json');
for (const file of [sourcePath, gradlePath, googleJsonPath]) if (!fs.existsSync(file)) throw new Error('Required file missing: ' + file);
const config = JSON.parse(fs.readFileSync(googleJsonPath, 'utf8'));
const clients = (config.client || []).flatMap(client => client.oauth_client || []);
const webClient = clients.find(client => client.client_type === 3)?.client_id;
if (!webClient) throw new Error('Firebase Google web OAuth client ID is missing.');
let gradle = fs.readFileSync(gradlePath, 'utf8');
if (!gradle.includes('WALLORA_GOOGLE_WEB_CLIENT_ID')) {
  const anchor = '    defaultConfig {';
  if (!gradle.includes(anchor)) throw new Error('defaultConfig block not found.');
  gradle = gradle.replace(anchor, anchor + '\n        buildConfigField("String", "WALLORA_GOOGLE_WEB_CLIENT_ID", "\\\"' + webClient + '\\\"")');
}
if (!gradle.includes('androidx.credentials:credentials:')) {
  const start = gradle.indexOf('dependencies {');
  const end = gradle.indexOf('\n}', start);
  if (start < 0 || end < 0) throw new Error('Gradle dependencies block not found.');
  const deps = [
    '    implementation("androidx.credentials:credentials:1.5.0")',
    '    implementation("androidx.credentials:credentials-play-services-auth:1.5.0")',
    '    implementation("com.google.android.libraries.identity.googleid:googleid:1.1.1")',
    '    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.10.2")',
  ];
  gradle = gradle.slice(0, end) + '\n' + deps.join('\n') + gradle.slice(end);
}
fs.writeFileSync(gradlePath, gradle);
let kotlin = fs.readFileSync(sourcePath, 'utf8');
const packageLine = 'package com.solanamobile.webshell';
if (!kotlin.includes(packageLine)) throw new Error('Generated Web Shell package name changed.');
const imports = [
  'import android.app.Activity',
  'import android.webkit.JavascriptInterface',
  'import androidx.credentials.CredentialManager',
  'import androidx.credentials.CustomCredential',
  'import androidx.credentials.GetCredentialRequest',
  'import androidx.credentials.exceptions.NoCredentialException',
  'import com.google.android.libraries.identity.googleid.GetGoogleIdOption',
  'import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption',
  'import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential',
  'import kotlinx.coroutines.CoroutineScope',
  'import kotlinx.coroutines.Dispatchers',
  'import kotlinx.coroutines.launch',
];
for (const line of imports) if (!kotlin.includes(line)) kotlin = kotlin.replace(packageLine, packageLine + '\n' + line);
const webViewAnchor = '            WebView(context).apply {';
if (!kotlin.includes('WalloraGoogleAuth')) {
  if (!kotlin.includes(webViewAnchor)) throw new Error('Generated WebView initialization anchor changed.');
  kotlin = kotlin.replace(webViewAnchor, webViewAnchor + '\n                addJavascriptInterface(GoogleAuthBridge(context as Activity, this), "WalloraGoogleAuth")');
}
if (!kotlin.includes('private class GoogleAuthBridge')) {
  const anchor = '@SuppressLint("SetJavaScriptEnabled")';
  if (!kotlin.includes(anchor)) throw new Error('Generated Web Shell composable anchor changed.');
  const bridge = `
private class GoogleAuthBridge(
    private val activity: Activity,
    private val webView: WebView,
) {
    @JavascriptInterface
    fun signIn(callbackId: String) {
        if (callbackId.isBlank() || callbackId.length > 100) return
        activity.runOnUiThread {
            CoroutineScope(Dispatchers.Main).launch {
                try {
                    val clientId = BuildConfig.WALLORA_GOOGLE_WEB_CLIENT_ID
                    val manager = CredentialManager.create(activity)
                    val option = GetGoogleIdOption.Builder()
                        .setFilterByAuthorizedAccounts(false)
                        .setServerClientId(clientId)
                        .setAutoSelectEnabled(false)
                        .build()
                    val request = GetCredentialRequest.Builder().addCredentialOption(option).build()
                    val response = try {
                        manager.getCredential(activity, request)
                    } catch (noCredential: NoCredentialException) {
                        val fallback = GetSignInWithGoogleOption.Builder(clientId).build()
                        manager.getCredential(activity, GetCredentialRequest.Builder().addCredentialOption(fallback).build())
                    }
                    val credential = response.credential
                    if (credential !is CustomCredential || credential.type != GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL) {
                        throw IllegalStateException("Google did not return an ID token.")
                    }
                    deliver(callbackId, true, GoogleIdTokenCredential.createFrom(credential.data).idToken)
                } catch (error: Exception) {
                    deliver(callbackId, false, error.message ?: "Google sign-in could not be completed.")
                }
            }
        }
    }
    private fun deliver(callbackId: String, success: Boolean, value: String) {
        val safeId = JSONObject.quote(callbackId)
        val safeValue = JSONObject.quote(value)
        val ok = success.toString()
        webView.post {
            webView.evaluateJavascript("if(window.WalloraGoogleNativeResult)window.WalloraGoogleNativeResult($safeId,$ok,$safeValue)", null)
        }
    }
}

`;
  kotlin = kotlin.replace(anchor, bridge + anchor);
}
fs.writeFileSync(sourcePath, kotlin);
console.log('Patched generated Solana Mobile Web Shell with the WALLORA Google account picker.');
