import java.io.FileInputStream
import java.util.Properties

plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.android)
    alias(libs.plugins.kotlin.compose)
}

val signingPropsFile = rootProject.file("key.properties")
val signingProps = Properties().apply {
    if (signingPropsFile.exists()) {
        FileInputStream(signingPropsFile).use { load(it) }
    }
}

val envKeystorePath: String? = System.getenv("ANDROID_KEYSTORE_PATH")
val envKeystorePass: String? = System.getenv("ANDROID_KEYSTORE_PASSWORD")
val envKeyAlias: String? = System.getenv("ANDROID_KEY_ALIAS")
val envKeyPass: String? = System.getenv("ANDROID_KEY_PASSWORD")
val appVersionCode = providers.gradleProperty("appVersionCode").orNull?.toIntOrNull() ?: 1
val appVersionName = providers.gradleProperty("appVersionName").orNull ?: "1.0.0"

val releaseStoreFile: File? = when {
    !envKeystorePath.isNullOrBlank() -> file(envKeystorePath)
    !signingProps.getProperty("storeFile").isNullOrBlank() -> file(signingProps.getProperty("storeFile"))
    else -> null
}
val hasReleaseSigning: Boolean = releaseStoreFile != null &&
    releaseStoreFile.exists() &&
    !(envKeystorePass ?: signingProps.getProperty("storePassword")).isNullOrBlank() &&
    !(envKeyAlias ?: signingProps.getProperty("keyAlias")).isNullOrBlank() &&
    !(envKeyPass ?: signingProps.getProperty("keyPassword")).isNullOrBlank()

android {
    namespace = "com.goodgift.agentbridge"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.goodgift.agentbridge"
        minSdk = 26
        targetSdk = 35
        versionCode = appVersionCode
        versionName = appVersionName

        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
        buildConfigField("String", "DEFAULT_AGENT_URL", "\"https://agentvixora.ai.studio\"")
        vectorDrawables {
            useSupportLibrary = true
        }
    }

    signingConfigs {
        if (hasReleaseSigning) {
            create("release") {
                storeFile = releaseStoreFile
                storePassword = envKeystorePass ?: signingProps.getProperty("storePassword")
                keyAlias = envKeyAlias ?: signingProps.getProperty("keyAlias")
                keyPassword = envKeyPass ?: signingProps.getProperty("keyPassword")
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
            if (hasReleaseSigning) {
                signingConfig = signingConfigs.getByName("release")
            }
        }
        debug {
            applicationIdSuffix = ".debug"
            versionNameSuffix = "-debug"
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }

    buildFeatures {
        compose = true
        buildConfig = true
    }

    testOptions {
        unitTests.isReturnDefaultValues = true
    }

    packaging {
        resources {
            excludes += "/META-INF/{AL2.0,LGPL2.1}"
        }
    }
}

dependencies {
    implementation(libs.androidx.core.ktx)
    implementation(libs.androidx.lifecycle.runtime.ktx)
    implementation(libs.androidx.lifecycle.runtime.compose)
    implementation(libs.androidx.activity.compose)
    implementation(platform(libs.androidx.compose.bom))
    implementation(libs.androidx.compose.ui)
    implementation(libs.androidx.compose.ui.graphics)
    implementation(libs.androidx.compose.ui.tooling.preview)
    implementation(libs.androidx.compose.material3)
    implementation(libs.androidx.compose.material.icons.extended)
    implementation(libs.okhttp)
    implementation(libs.kotlinx.coroutines.android)

    testImplementation(libs.junit)
    testImplementation(libs.kotlinx.coroutines.core)
    testImplementation(libs.org.json)

    debugImplementation(libs.androidx.compose.ui.tooling)
}
