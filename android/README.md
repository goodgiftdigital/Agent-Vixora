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
Push changes under `android/` or trigger **Android Mobile Bridge Build** manually (`workflow_dispatch`) in GitHub Actions to run unit tests and download `ggd-mobile-bridge-debug-apk`. Successful builds on `main` (or `master`) also publish a signed, versioned GitHub Release with the APK attached as `vixora-android.apk`; the latest version is available at `https://github.com/goodgiftdigital/Agent-Vixora/releases/latest/download/vixora-android.apk` and from the Android Mobile Bridge panel in the web app.

Main-branch release publishing requires these GitHub repository Secrets (never commit keystores):
- `ANDROID_KEYSTORE_BASE64`
- `ANDROID_KEYSTORE_PASSWORD`
- `ANDROID_KEY_ALIAS`
- `ANDROID_KEY_PASSWORD`

## Build Locally
Requires JDK 17, Android SDK 35, and Gradle 8.9 (matching AGP 8.7.3):
```bash
cd android
gradle testDebugUnitTest assembleDebug
```

## Setup Wizard (Built-In `https://agentvixora.ai.studio`)
The Vixora agent URL (`https://agentvixora.ai.studio`) is built directly into the app (`BuildConfig.DEFAULT_AGENT_URL` and `DEFAULT_VIXORA_AGENT_URL`). On first launch, the **Setup Wizard** guides you through 5 steps:
1. Confirm the built-in `https://agentvixora.ai.studio` agent URL (or enter a custom HTTPS URL).
2. Open `https://agentvixora.ai.studio` → **Browser Agent** → **Pair Android**, then enter the 6-digit pairing code.
3. Enable **GGD AI Agent Bridge** in Android Accessibility Settings.
   - *Samsung Galaxy A16 / Android 13–15 tip*: If Android shows "Restricted setting", open **Settings → Apps → GGD Mobile Bridge → ⋮ → Allow restricted settings**, then return to Accessibility and turn it on.
4. Allow persistent Notifications (for instant **STOP** / **Disconnect**) and optional battery exemption / screen capture (`MediaProjection`).
5. Finish Setup and start controlling your phone from **Vixora Live Voice** or **Vixora Text Chat** (e.g., *"What's on my phone screen?"*, *"Open YouTube on my Android phone"*, *"Scroll down in mobile Chrome"*, *"Press Back"*).

