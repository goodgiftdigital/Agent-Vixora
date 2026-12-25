package com.goodgift.agentbridge.bridge

import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.os.BatteryManager
import android.os.Build
import com.goodgift.agentbridge.BuildConfig
import com.goodgift.agentbridge.model.AndroidChatMessage
import com.goodgift.agentbridge.model.AndroidTaskItem
import com.goodgift.agentbridge.model.ConnectionState
import com.goodgift.agentbridge.model.PairedCredentials
import com.goodgift.agentbridge.model.PendingAndroidVerification
import com.goodgift.agentbridge.safety.SafetyPolicy
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import org.json.JSONObject
import java.util.concurrent.TimeUnit

data class PairingExchangeResult(
    val ok: Boolean,
    val credentials: PairedCredentials? = null,
    val error: String? = null
)

/**
 * Manages HTTPS pairing and resilient WebSocket communication with the existing
 * Google Cloud Run agent (/api/browser-agent/pair/exchange and /ws/browser?role=android).
 * Authenticates via Authorization: Bearer header so tokens are not placed in URL logs.
 */
class BridgeClient(
    private val context: Context,
    private val scope: CoroutineScope,
    private val onStateChange: (ConnectionState, String?) -> Unit,
    private val onCommandReceived: (IncomingAgentCommand) -> Unit,
    private val onEmergencyStopSignal: (Boolean) -> Unit,
    private val onHeartbeatAck: () -> Unit,
    private val onConnectedReady: () -> Unit,
    private val onTasksSync: (List<AndroidTaskItem>) -> Unit = {},
    private val onVisionResult: (Boolean, String) -> Unit = { _, _ -> },
    private val onChatSync: (List<AndroidChatMessage>) -> Unit = {},
    private val onChatMessage: (AndroidChatMessage) -> Unit = {},
    private val onChatStatus: (Boolean, String) -> Unit = { _, _ -> },
    private val onVerificationRequest: (PendingAndroidVerification) -> Unit = {},
    private val onVerificationCleared: (String) -> Unit = {}
) {
    private val httpClient = OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(25, TimeUnit.SECONDS)
        .writeTimeout(15, TimeUnit.SECONDS)
        .pingInterval(30, TimeUnit.SECONDS)
        .build()

    private val backoff = BackoffCalculator()
    private var webSocket: WebSocket? = null
    private var reconnectJob: Job? = null
    private var heartbeatJob: Job? = null
    private var activeCreds: PairedCredentials? = null
    private var autoReconnectEnabled = true
    private var heartbeatIntervalSec = 25
    private var manuallyStopped = false
    private var networkCallbackRegistered = false

    private val connectivityManager =
        context.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager

    private val networkCallback = object : ConnectivityManager.NetworkCallback() {
        override fun onAvailable(network: Network) {
            if (!manuallyStopped && autoReconnectEnabled && webSocket == null && activeCreds != null) {
                backoff.reset()
                scheduleReconnect(immediate = true)
            }
        }
    }

    suspend fun exchangePairingCode(
        serverUrl: String,
        code: String,
        deviceLabel: String
    ): PairingExchangeResult = withContext(Dispatchers.IO) {
        val cleanUrl = serverUrl.trim().trimEnd('/')
        if (!SafetyPolicy.isSafeServerOrigin(cleanUrl)) {
            return@withContext PairingExchangeResult(
                ok = false,
                error = "Server URL must use https:// (http:// allowed only for localhost/10.0.2.2)."
            )
        }
        val cleanCode = code.trim()
        if (cleanCode.length < 6) {
            return@withContext PairingExchangeResult(ok = false, error = "Enter the 6-digit pairing code from Vixora.")
        }

        val resolvedLabel = deviceLabel.trim().ifBlank {
            "${Build.MANUFACTURER} ${Build.MODEL}".trim()
        }.take(60)

        val payload = JSONObject().apply {
            put("code", cleanCode)
            put("browserLabel", resolvedLabel)
            put("deviceLabel", resolvedLabel)
            put("deviceType", "android")
            put("model", "${Build.MANUFACTURER} ${Build.MODEL}".trim().take(80))
            put("osVersion", Build.VERSION.RELEASE ?: "unknown")
            put("appVersion", BuildConfig.VERSION_NAME)
        }

        val request = Request.Builder()
            .url("$cleanUrl/api/browser-agent/pair/exchange")
            .post(payload.toString().toRequestBody("application/json; charset=utf-8".toMediaType()))
            .build()

        return@withContext try {
            httpClient.newCall(request).execute().use { response ->
                val raw = response.body?.string().orEmpty()
                val json = if (raw.isNotBlank()) JSONObject(raw) else JSONObject()
                if (!response.isSuccessful || !json.optBoolean("ok", false)) {
                    val err = json.optString("error").ifBlank { "Pairing failed (HTTP ${response.code})." }
                    return@withContext PairingExchangeResult(ok = false, error = err)
                }
                val token = json.optString("token").trim()
                val deviceId = json.optString("deviceId").trim()
                if (token.isEmpty() || deviceId.isEmpty()) {
                    return@withContext PairingExchangeResult(ok = false, error = "Server returned incomplete pairing credentials.")
                }
                PairingExchangeResult(
                    ok = true,
                    credentials = PairedCredentials(
                        serverUrl = cleanUrl,
                        token = token,
                        deviceId = deviceId,
                        deviceLabel = resolvedLabel,
                        pairedAtIso = java.time.Instant.now().toString()
                    )
                )
            }
        } catch (e: Exception) {
            PairingExchangeResult(ok = false, error = e.message ?: "Unable to reach agent server.")
        }
    }

    fun updateOptions(autoReconnect: Boolean, heartbeatSec: Int) {
        autoReconnectEnabled = autoReconnect
        heartbeatIntervalSec = heartbeatSec.coerceIn(15, 120)
    }

    fun connect(creds: PairedCredentials) {
        if (!SafetyPolicy.isSafeServerOrigin(creds.serverUrl)) {
            onStateChange(ConnectionState.AUTH_FAILED, "Insecure server URL blocked (use https://).")
            return
        }
        activeCreds = creds
        manuallyStopped = false
        registerNetworkCallback()
        openSocket(creds)
    }

    private fun openSocket(creds: PairedCredentials) {
        closeSocketOnly()
        onStateChange(ConnectionState.CONNECTING, null)

        val wsUrl = BridgeProtocol.toWebSocketUrl(creds.serverUrl)
        val request = Request.Builder()
            .url(wsUrl)
            .header("Authorization", "Bearer ${creds.token}")
            .build()

        webSocket = httpClient.newWebSocket(request, object : WebSocketListener() {
            override fun onOpen(webSocket: WebSocket, response: Response) {
                backoff.reset()
                onStateChange(ConnectionState.CONNECTED, null)
                startHeartbeatLoop()
                onConnectedReady()
            }

            override fun onMessage(webSocket: WebSocket, text: String) {
                handleMessage(text)
            }

            override fun onClosing(webSocket: WebSocket, code: Int, reason: String) {
                webSocket.close(1000, null)
            }

            override fun onClosed(webSocket: WebSocket, code: Int, reason: String) {
                handleSocketTerminated(code, reason)
            }

            override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) {
                val httpCode = response?.code
                if (httpCode == 401 || httpCode == 403) {
                    handleSocketTerminated(4001, "Unauthorized pairing token")
                } else {
                    handleSocketTerminated(1006, t.message ?: "Connection interrupted")
                }
            }
        })
    }

    private fun handleMessage(raw: String) {
        if (raw.length > 2_000_000) return
        val json = try {
            JSONObject(raw)
        } catch (_: Exception) {
            return
        }
        when (json.optString("type")) {
            "pong" -> onHeartbeatAck()
            "connected" -> onConnectedReady()
            "emergency_stop" -> onEmergencyStopSignal(json.optBoolean("active", true))
            "tasks_sync" -> onTasksSync(BridgeProtocol.parseTasksSync(json))
            "chat_sync" -> onChatSync(BridgeProtocol.parseChatSync(json))
            "chat_message" -> {
                BridgeProtocol.parseChatMessage(json)?.let { onChatMessage(it) }
            }
            "chat_status" -> {
                val (busy, text) = BridgeProtocol.parseChatStatus(json)
                onChatStatus(busy, text)
            }
            "verification_request" -> {
                BridgeProtocol.parseVerificationRequest(json)?.let { onVerificationRequest(it) }
            }
            "verification_cleared" -> {
                onVerificationCleared(json.optString("verificationId"))
            }
            "vision_result" -> {
                val (ok, text) = BridgeProtocol.parseVisionResult(json)
                onVisionResult(ok, text)
            }
            "command" -> {
                val parsed = BridgeProtocol.parseCommand(json) ?: return
                onCommandReceived(parsed)
            }
        }
    }

    private fun handleSocketTerminated(code: Int, reason: String) {
        stopHeartbeatLoop()
        webSocket = null

        if (code == 4001) {
            manuallyStopped = true
            onStateChange(ConnectionState.AUTH_FAILED, "Pairing token revoked or invalid. Please pair again.")
            return
        }

        if (manuallyStopped || !autoReconnectEnabled || activeCreds == null) {
            onStateChange(ConnectionState.DISCONNECTED, reason.takeIf { it.isNotBlank() })
            return
        }

        scheduleReconnect(immediate = false, reason = reason)
    }

    private fun scheduleReconnect(immediate: Boolean = false, reason: String? = null) {
        reconnectJob?.cancel()
        val creds = activeCreds ?: return
        val delayMs = if (immediate) 400L else backoff.nextDelayMs()
        onStateChange(
            ConnectionState.RECONNECTING,
            reason?.ifBlank { null } ?: "Reconnecting in ${delayMs / 1000}s..."
        )
        reconnectJob = scope.launch {
            delay(delayMs)
            if (!manuallyStopped && autoReconnectEnabled && webSocket == null) {
                openSocket(creds)
            }
        }
    }

    private fun startHeartbeatLoop() {
        stopHeartbeatLoop()
        heartbeatJob = scope.launch {
            while (isActive) {
                delay(heartbeatIntervalSec * 1000L)
                sendJson(BridgeProtocol.buildPing(readBatteryLevel(), readNetworkType()))
            }
        }
    }

    private fun stopHeartbeatLoop() {
        heartbeatJob?.cancel()
        heartbeatJob = null
    }

    fun sendJson(payload: String): Boolean {
        return try {
            webSocket?.send(payload) ?: false
        } catch (_: Exception) {
            false
        }
    }

    fun disconnectGracefully() {
        manuallyStopped = true
        reconnectJob?.cancel()
        reconnectJob = null
        stopHeartbeatLoop()
        closeSocketOnly()
        unregisterNetworkCallback()
        onStateChange(ConnectionState.DISCONNECTED, null)
    }

    private fun closeSocketOnly() {
        val current = webSocket
        webSocket = null
        try {
            current?.close(1000, "Client disconnect")
        } catch (_: Exception) {}
    }

    private fun registerNetworkCallback() {
        if (networkCallbackRegistered) return
        try {
            connectivityManager.registerDefaultNetworkCallback(networkCallback)
            networkCallbackRegistered = true
        } catch (_: Exception) {}
    }

    private fun unregisterNetworkCallback() {
        if (!networkCallbackRegistered) return
        try {
            connectivityManager.unregisterNetworkCallback(networkCallback)
        } catch (_: Exception) {}
        networkCallbackRegistered = false
    }

    fun readBatteryLevel(): Int? {
        return try {
            val bm = context.getSystemService(Context.BATTERY_SERVICE) as BatteryManager
            val pct = bm.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY)
            if (pct in 0..100) pct else null
        } catch (_: Exception) {
            null
        }
    }

    fun readNetworkType(): String {
        return try {
            val network = connectivityManager.activeNetwork ?: return "offline"
            val caps = connectivityManager.getNetworkCapabilities(network) ?: return "unknown"
            when {
                caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) -> "wifi"
                caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) -> "cellular"
                caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET) -> "ethernet"
                else -> "other"
            }
        } catch (_: Exception) {
            "unknown"
        }
    }
}
