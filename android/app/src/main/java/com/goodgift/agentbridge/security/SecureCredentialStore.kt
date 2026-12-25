package com.goodgift.agentbridge.security

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import com.goodgift.agentbridge.model.BridgeSettings
import com.goodgift.agentbridge.model.DEFAULT_VIXORA_AGENT_URL
import com.goodgift.agentbridge.model.PairedCredentials
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * Stores pairing tokens and bridge metadata encrypted using an Android Keystore
 * AES-256-GCM key. Raw secrets are never stored in plaintext SharedPreferences.
 */
class SecureCredentialStore(context: Context) {

    private val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    private fun getOrCreateKey(): SecretKey {
        val keyStore = KeyStore.getInstance(KEYSTORE_PROVIDER).apply { load(null) }
        val existing = keyStore.getKey(KEY_ALIAS, null)
        if (existing is SecretKey) return existing

        val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, KEYSTORE_PROVIDER)
        val spec = KeyGenParameterSpec.Builder(
            KEY_ALIAS,
            KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
        )
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)
            .setUserAuthenticationRequired(false)
            .build()
        generator.init(spec)
        return generator.generateKey()
    }

    private fun encrypt(plaintext: String): String {
        val cipher = Cipher.getInstance(TRANSFORMATION)
        cipher.init(Cipher.ENCRYPT_MODE, getOrCreateKey())
        val iv = cipher.iv
        val ciphertext = cipher.doFinal(plaintext.toByteArray(Charsets.UTF_8))
        val combined = ByteArray(1 + iv.size + ciphertext.size)
        combined[0] = iv.size.toByte()
        System.arraycopy(iv, 0, combined, 1, iv.size)
        System.arraycopy(ciphertext, 0, combined, 1 + iv.size, ciphertext.size)
        return Base64.encodeToString(combined, Base64.NO_WRAP)
    }

    private fun decrypt(encoded: String): String? {
        return try {
            val combined = Base64.decode(encoded, Base64.NO_WRAP)
            if (combined.size < 14) return null
            val ivLen = combined[0].toInt() and 0xFF
            if (combined.size <= 1 + ivLen) return null
            val iv = combined.copyOfRange(1, 1 + ivLen)
            val ciphertext = combined.copyOfRange(1 + ivLen, combined.size)
            val cipher = Cipher.getInstance(TRANSFORMATION)
            cipher.init(Cipher.DECRYPT_MODE, getOrCreateKey(), GCMParameterSpec(128, iv))
            String(cipher.doFinal(ciphertext), Charsets.UTF_8)
        } catch (_: Exception) {
            null
        }
    }

    fun saveCredentials(creds: PairedCredentials) {
        prefs.edit()
            .putString(KEY_SERVER_URL, encrypt(creds.serverUrl))
            .putString(KEY_TOKEN, encrypt(creds.token))
            .putString(KEY_DEVICE_ID, encrypt(creds.deviceId))
            .putString(KEY_DEVICE_LABEL, encrypt(creds.deviceLabel))
            .putString(KEY_PAIRED_AT, encrypt(creds.pairedAtIso))
            .apply()
    }

    fun loadCredentials(): PairedCredentials? {
        val encUrl = prefs.getString(KEY_SERVER_URL, null) ?: return null
        val encToken = prefs.getString(KEY_TOKEN, null) ?: return null
        val encId = prefs.getString(KEY_DEVICE_ID, null) ?: return null
        val encLabel = prefs.getString(KEY_DEVICE_LABEL, null) ?: return null
        val encPairedAt = prefs.getString(KEY_PAIRED_AT, null) ?: ""

        val url = decrypt(encUrl) ?: return null
        val token = decrypt(encToken) ?: return null
        val deviceId = decrypt(encId) ?: return null
        val label = decrypt(encLabel) ?: "Android Mobile Bridge"
        val pairedAt = if (encPairedAt.isNotBlank()) decrypt(encPairedAt).orEmpty() else ""

        if (url.isBlank() || token.isBlank() || deviceId.isBlank()) return null
        return PairedCredentials(
            serverUrl = url,
            token = token,
            deviceId = deviceId,
            deviceLabel = label,
            pairedAtIso = pairedAt
        )
    }

    fun clearCredentials() {
        prefs.edit()
            .remove(KEY_SERVER_URL)
            .remove(KEY_TOKEN)
            .remove(KEY_DEVICE_ID)
            .remove(KEY_DEVICE_LABEL)
            .remove(KEY_PAIRED_AT)
            .apply()
    }

    fun saveSettings(settings: BridgeSettings) {
        prefs.edit()
            .putBoolean(KEY_AUTO_RECONNECT, settings.autoReconnect)
            .putBoolean(KEY_CONFIRM_SENSITIVE, settings.confirmSensitiveActions)
            .putBoolean(KEY_CAPTURE_OPT_IN, settings.screenCaptureOptIn)
            .putBoolean(KEY_VISUAL_CURSOR, settings.showVisualCursor)
            .putBoolean(KEY_SCREEN_TAGS, settings.showScreenTags)
            .putInt(KEY_HEARTBEAT_SEC, settings.heartbeatIntervalSec.coerceIn(15, 120))
            .apply()
    }

    fun loadSettings(): BridgeSettings {
        return BridgeSettings(
            autoReconnect = prefs.getBoolean(KEY_AUTO_RECONNECT, true),
            confirmSensitiveActions = prefs.getBoolean(KEY_CONFIRM_SENSITIVE, true),
            screenCaptureOptIn = prefs.getBoolean(KEY_CAPTURE_OPT_IN, false),
            showVisualCursor = prefs.getBoolean(KEY_VISUAL_CURSOR, true),
            showScreenTags = prefs.getBoolean(KEY_SCREEN_TAGS, true),
            heartbeatIntervalSec = prefs.getInt(KEY_HEARTBEAT_SEC, 25).coerceIn(15, 120)
        )
    }

    fun saveLastServerUrl(url: String) {
        val cleaned = url.trim().trimEnd('/').ifBlank { DEFAULT_VIXORA_AGENT_URL }
        prefs.edit().putString(KEY_LAST_URL, cleaned).apply()
    }

    fun loadLastServerUrl(): String {
        val saved = prefs.getString(KEY_LAST_URL, null)?.trim().orEmpty()
        return saved.ifBlank { DEFAULT_VIXORA_AGENT_URL }
    }

    fun saveSetupWizardCompleted(completed: Boolean) {
        prefs.edit().putBoolean(KEY_SETUP_WIZARD_DONE, completed).apply()
    }

    fun isSetupWizardCompleted(): Boolean {
        return prefs.getBoolean(KEY_SETUP_WIZARD_DONE, false)
    }

    companion object {
        private const val PREFS_NAME = "ggd_bridge_secure_prefs"
        private const val KEYSTORE_PROVIDER = "AndroidKeyStore"
        private const val KEY_ALIAS = "ggd_mobile_bridge_master_key_v1"
        private const val TRANSFORMATION = "AES/GCM/NoPadding"

        private const val KEY_SERVER_URL = "enc_server_url"
        private const val KEY_TOKEN = "enc_token"
        private const val KEY_DEVICE_ID = "enc_device_id"
        private const val KEY_DEVICE_LABEL = "enc_device_label"
        private const val KEY_PAIRED_AT = "enc_paired_at"
        private const val KEY_LAST_URL = "last_server_url"

        private const val KEY_AUTO_RECONNECT = "opt_auto_reconnect"
        private const val KEY_CONFIRM_SENSITIVE = "opt_confirm_sensitive"
        private const val KEY_CAPTURE_OPT_IN = "opt_capture_opt_in"
        private const val KEY_VISUAL_CURSOR = "opt_visual_cursor"
        private const val KEY_SCREEN_TAGS = "opt_screen_tags"
        private const val KEY_HEARTBEAT_SEC = "opt_heartbeat_sec"
        private const val KEY_SETUP_WIZARD_DONE = "opt_setup_wizard_done"
    }
}
