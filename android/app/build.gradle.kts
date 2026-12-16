plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("com.google.gms.google-services")
}

val walloraUrl = providers.gradleProperty("WALLORA_URL")
    .orElse("https://YOUR-WALLORA-DOMAIN")
    .get()

android {
    namespace = "com.wallora.app"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.wallora.app"
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "0.1.0"
        buildConfigField("String", "WALLORA_URL", "\"$walloraUrl\"")
    }

    buildFeatures { buildConfig = true }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
    dependencies {
        implementation(platform("com.google.firebase:firebase-bom:33.7.0"))
        implementation("com.google.firebase:firebase-messaging")
    }
}
