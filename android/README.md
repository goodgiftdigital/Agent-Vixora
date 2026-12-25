# GGD Autonomous AI Agent — Native Android Mobile Bridge

Native Kotlin + Jetpack Compose + Material 3 companion app (`minSdk 26` / Android 8.0+, compatible with Samsung Galaxy A16) that extends the existing Goodgift Digital Cloud Run AI agent with authorized Android Accessibility capabilities.

## Architecture
- Reuses the existing agent pairing endpoints:
  - `POST /api/browser-agent/pair/code`
  - `POST /api/browser-agent/pair/exchange` (with `deviceType: "android"`)
  - `POST /api/browser-agent/revoke` (supports optional `{ deviceId }` for single-device revocation)
- Connects alongside the Chrome Companion extension via `wss://<server>/ws/browser?role=android` authenticated with `Authorization: Bearer <token>`.
- Stores pairing tokens encrypted using Android Keystore (`AES/GCM/NoPadding`) with cloud backups disabled.
- Zero backend API keys or secrets are embedded in the APK.

## Build via GitHub Actions
Push changes under `android/` or trigger **Android Mobile Bridge Build** manually (`workflow_dispatch`) in GitHub Actions to run unit tests and download `ggd-mobile-bridge-debug-apk`.

To enable signed release APK builds, configure these GitHub repository Secrets (never commit keystores):
- `ANDROID_KEYSTORE_BASE64`
- `ANDROID_KEYSTORE_PASSWORD`
- `ANDROID_KEY_ALIAS`
- `ANDROID_KEY_PASSWORD`

## Build Locally
Requires JDK 17, Android SDK 35, and Gradle 8.11+:
```bash
cd android
gradle testDebugUnitTest assembleDebug
```

## Setup on Samsung Galaxy A16 / Android 8.0+
1. Install the built debug/release APK.
2. Open **Pair** tab, enter your Cloud Run HTTPS server URL and the 6-digit pairing code generated in `/browser`.
3. Open **Access** tab and explicitly enable **GGD AI Agent Bridge** inside Android Accessibility Settings.
4. Optionally allow Notifications (recommended for the persistent status notification with instant **STOP** / **Disconnect**) and battery optimization exemption.
5. Screen capture (`MediaProjection`) is strictly optional and only activates after explicit Android consent; accessibility tree inspection is always the primary mechanism.
