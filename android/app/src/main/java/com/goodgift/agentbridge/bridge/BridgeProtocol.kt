package com.goodgift.agentbridge.bridge

import com.goodgift.agentbridge.model.CommandExecutionResult
import com.goodgift.agentbridge.model.ScreenSnapshotMeta
import org.json.JSONObject
import kotlin.math.min
import kotlin.math.pow
import kotlin.random.Random

data class IncomingAgentCommand(
    val requestId: String,
    val command: String,
    val params: Map<String, Any?>
)

/**
 * Builds and parses JSON messages matching the existing /ws/browser protocol.
 */
object BridgeProtocol {

    fun toWebSocketUrl(serverOrigin: String): String {
        val trimmed = serverOrigin.trim().trimEnd('/')
        val wsScheme = if (trimmed.startsWith("https://", ignoreCase = true)) "wss://" else "ws://"
        val withoutScheme = trimmed.replaceFirst(Regex("^https?://", RegexOption.IGNORE_CASE), "")
        return "$wsScheme$withoutScheme/ws/browser?role=android"
    }

    fun parseCommand(json: JSONObject): IncomingAgentCommand? {
        if (json.optString("type") != "command") return null
        val requestId = json.optString("requestId").trim()
        val command = json.optString("command").trim()
        if (requestId.isEmpty() || command.isEmpty()) return null

        val paramsObj = json.optJSONObject("params")
        val params = mutableMapOf<String, Any?>()
        if (paramsObj != null) {
            val keys = paramsObj.keys()
            while (keys.hasNext()) {
                val k = keys.next()
                val v = paramsObj.opt(k)
                params[k] = if (v == JSONObject.NULL) null else v
            }
        }
        return IncomingAgentCommand(requestId = requestId, command = command, params = params)
    }

    fun buildPing(batteryLevel: Int?, networkType: String): String {
        return JSONObject().apply {
            put("type", "ping")
            if (batteryLevel != null) put("batteryLevel", batteryLevel)
            put("networkType", networkType)
        }.toString()
    }

    fun buildDeviceStatus(
        accessibilityEnabled: Boolean,
        screenCaptureEnabled: Boolean,
        screenCaptureActive: Boolean,
        emergencyStop: Boolean,
        foregroundServiceRunning: Boolean,
        batteryLevel: Int?,
        networkType: String,
        model: String,
        osVersion: String,
        appVersion: String
    ): String {
        return JSONObject().apply {
            put("type", "device_status")
            put("accessibilityEnabled", accessibilityEnabled)
            put("screenCaptureEnabled", screenCaptureEnabled)
            put("screenCaptureActive", screenCaptureActive)
            put("emergencyStop", emergencyStop)
            put("foregroundServiceRunning", foregroundServiceRunning)
            if (batteryLevel != null) put("batteryLevel", batteryLevel)
            put("networkType", networkType)
            put("model", model)
            put("osVersion", osVersion)
            put("appVersion", appVersion)
        }.toString()
    }

    fun buildScreenEvent(meta: ScreenSnapshotMeta): String {
        return JSONObject().apply {
            put("type", "screen_event")
            put("packageName", meta.packageName)
            put("activityName", meta.activityName)
            put("windowTitle", meta.windowTitle)
            put("isChrome", meta.isChrome)
            put("elementCount", meta.elementCount)
        }.toString()
    }

    fun buildCommandAck(requestId: String, status: String = "accepted"): String {
        return JSONObject().apply {
            put("type", "command_ack")
            put("requestId", requestId)
            put("status", status)
        }.toString()
    }

    fun buildCommandResult(requestId: String, result: CommandExecutionResult): String {
        return JSONObject().apply {
            put("type", "command_result")
            put("requestId", requestId)
            put("ok", result.ok)
            if (result.ok) {
                put("result", JSONObject(result.result))
            } else {
                put("error", result.error ?: "Android command failed.")
            }
        }.toString()
    }

    fun buildEmergencyStop(active: Boolean): String {
        return JSONObject().apply {
            put("type", "emergency_stop")
            put("active", active)
        }.toString()
    }

    fun buildScreenFrame(dataUrl: String): String {
        return JSONObject().apply {
            put("type", "screen_frame")
            put("dataUrl", dataUrl)
        }.toString()
    }
}

/**
 * Exponential backoff with jitter for battery-friendly WebSocket reconnection.
 */
class BackoffCalculator(
    private val baseDelayMs: Long = 2_000L,
    private val maxDelayMs: Long = 60_000L,
    private val randomJitter: () -> Double = { Random.nextDouble(0.0, 0.25) }
) {
    private var attempt = 0

    fun nextDelayMs(): Long {
        val exp = baseDelayMs * 2.0.pow(attempt.coerceAtMost(6)).toLong()
        val capped = min(exp, maxDelayMs)
        val jitter = (capped * randomJitter()).toLong()
        attempt += 1
        return min(capped + jitter, maxDelayMs)
    }

    fun reset() {
        attempt = 0
    }

    fun currentAttempt(): Int = attempt
}
