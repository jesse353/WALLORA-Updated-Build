plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("com.google.gms.google-services")
}

val walloraUrl = providers.gradleProperty("WALLORA_URL")
    .orElse("https://wallorawall.com")
    .get()

val walloraKeystorePath = System.getenv("WALLORA_KEYSTORE_PATH")
val walloraStorePassword = System.getenv("SOLANA_MOBILE_KEYSTORE_PASSWORD")
val walloraKeyPassword = System.getenv("SOLANA_MOBILE_KEY_PASSWORD")

android {
    namespace = "com.wallora.app"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.wallora.app"
        minSdk = 26
        targetSdk = 35
        versionCode = 6
        versionName = "1.0.3"
        buildConfigField("String", "WALLORA_URL", "\"$walloraUrl\"")
    }

    signingConfigs {
        create("release") {
            if (walloraKeystorePath.isNullOrBlank() ||
                walloraStorePassword.isNullOrBlank() ||
                walloraKeyPassword.isNullOrBlank()
            ) {
                throw GradleException("Permanent WALLORA release signing configuration is missing.")
            }
            storeFile = file(walloraKeystorePath)
            storePassword = walloraStorePassword
            keyAlias = "android"
            keyPassword = walloraKeyPassword
        }
    }

    buildTypes {
        getByName("release") {
            signingConfig = signingConfigs.getByName("release")
            isMinifyEnabled = false
        }
    }

    buildFeatures { buildConfig = true }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
}

dependencies {
    implementation(platform("com.google.firebase:firebase-bom:33.7.0"))
    implementation("com.google.firebase:firebase-messaging")
    implementation("androidx.credentials:credentials:1.5.0")
    implementation("androidx.credentials:credentials-play-services-auth:1.5.0")
    implementation("com.google.android.libraries.identity.googleid:googleid:1.1.1")
    implementation("androidx.activity:activity-ktx:1.10.1")
    implementation("androidx.lifecycle:lifecycle-runtime-ktx:2.8.7")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.9.0")
    implementation("com.solanamobile:mobile-wallet-adapter-clientlib-ktx:2.0.7")
}
