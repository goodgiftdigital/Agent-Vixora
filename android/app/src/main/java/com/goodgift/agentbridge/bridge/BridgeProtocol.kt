package com.goodgift.agentbridge.bridge

import com.goodgift.agentbridge.model.AndroidChatMessage
import com.goodgift.agentbridge.model.AndroidTaskItem
import com.goodgift.agentbridge.model.AndroidTaskStep
import com.goodgift.agentbridge.model.CommandExecutionResult
import com.goodgift.agentbridge.model.PendingAndroidVerification
import com.goodgift.agentbridge.model.ScreenSnapshotMeta
import org.json.JSONArray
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
 * Builds and parses JSON messages matching the existing /ws/browser and /ws/live protocols.
 */
object BridgeProtocol {

    fun toWebSocketUrl(serverOrigin: String): String {
        val trimmed = serverOrigin.trim().trimEnd('/')
        val wsScheme = if (trimmed.startsWith("https://", ignoreCase = true)) "wss://" else "ws://"
        val withoutScheme = trimmed.replaceFirst(Regex("^https?://", RegexOption.IGNORE_CASE), "")
        return "$wsScheme$withoutScheme/ws/browser?role=android"
    }

    fun toLiveVoiceWebSocketUrl(serverOrigin: String): String {
        val trimmed = serverOrigin.trim().trimEnd('/')
        val wsScheme = if (trimmed.startsWith("https://", ignoreCase = true)) "wss://" else "ws://"
        val withoutScheme = trimmed.replaceFirst(Regex("^https?://", RegexOption.IGNORE_CASE), "")
        return "$wsScheme$withoutScheme/ws/live?client=android"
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

    fun parseTasksSync(json: JSONObject): List<AndroidTaskItem> {
        val arr = json.optJSONArray("tasks") ?: return emptyList()
        val items = mutableListOf<AndroidTaskItem>()
        for (i in 0 until arr.length()) {
            val obj = arr.optJSONObject(i) ?: continue
            val stepsArr = obj.optJSONArray("steps") ?: JSONArray()
            val steps = mutableListOf<AndroidTaskStep>()
            for (j in 0 until stepsArr.length()) {
                val sObj = stepsArr.optJSONObject(j) ?: continue
                steps.add(
                    AndroidTaskStep(
                        index = sObj.optInt("index", j + 1),
                        action = sObj.optString("action", "step"),
                        summary = sObj.optString("summary", ""),
                        status = sObj.optString("status", "ok"),
                        timestamp = sObj.optString("timestamp", "")
                    )
                )
            }
            items.add(
                AndroidTaskItem(
                    id = obj.optString("id"),
                    goal = obj.optString("goal"),
                    status = obj.optString("status", "queued"),
                    createdBy = obj.optString("createdBy", "app"),
                    createdAt = obj.optString("createdAt", ""),
                    updatedAt = obj.optString("updatedAt", ""),
                    lastSummary = obj.optString("lastSummary", ""),
                    scheduledFor = obj.optString("scheduledFor").takeIf { it.isNotBlank() && it != "null" },
                    error = obj.optString("error").takeIf { it.isNotBlank() && it != "null" },
                    steps = steps,
                    maxSteps = obj.optInt("maxSteps", 16)
                )
            )
        }
        return items
    }

    private fun parseChatMessageObject(obj: JSONObject?): AndroidChatMessage? {
        if (obj == null) return null
        val id = obj.optString("id").trim()
        val text = obj.optString("text").trim()
        if (id.isEmpty() || text.isEmpty()) return null
        return AndroidChatMessage(
            id = id,
            role = obj.optString("role", "assistant").ifBlank { "assistant" },
            text = text,
            channel = obj.optString("channel", "chat").ifBlank { "chat" },
            actionBadge = obj.optString("actionBadge").takeIf { it.isNotBlank() && it != "null" },
            taskId = obj.optString("taskId").takeIf { it.isNotBlank() && it != "null" },
            timestamp = obj.optString("timestamp", "")
        )
    }

    fun parseChatSync(json: JSONObject): List<AndroidChatMessage> {
        val arr = json.optJSONArray("messages") ?: return emptyList()
        val list = mutableListOf<AndroidChatMessage>()
        for (i in 0 until arr.length()) {
            parseChatMessageObject(arr.optJSONObject(i))?.let { list.add(it) }
        }
        return list
    }

    fun parseChatMessage(json: JSONObject): AndroidChatMessage? {
        return parseChatMessageObject(json.optJSONObject("message"))
    }

    fun parseChatStatus(json: JSONObject): Pair<Boolean, String> {
        val busy = json.optBoolean("busy", false)
        val text = json.optString("text", "")
        return busy to text
    }

    fun parseVerificationRequest(json: JSONObject): PendingAndroidVerification? {
        val obj = json.optJSONObject("verification") ?: return null
        val id = obj.optString("id").trim()
        val question = obj.optString("question").trim()
        if (id.isEmpty() || question.isEmpty()) return null
        val optionsArr = obj.optJSONArray("options")
        val options = mutableListOf<String>()
        if (optionsArr != null) {
            for (i in 0 until optionsArr.length()) {
                val opt = optionsArr.optString(i).trim()
                if (opt.isNotEmpty()) options.add(opt)
            }
        }
        return PendingAndroidVerification(
            id = id,
            taskId = obj.optString("taskId").takeIf { it.isNotBlank() && it != "null" },
            question = question,
            context = obj.optString("context").takeIf { it.isNotBlank() && it != "null" },
            options = if (options.isNotEmpty()) options else listOf("Approve & Continue", "Cancel"),
            createdAt = obj.optString("createdAt", ""),
            source = obj.optString("source", "task").ifBlank { "task" }
        )
    }

    fun parseVisionResult(json: JSONObject): Pair<Boolean, String> {
        val ok = json.optBoolean("ok", false)
        val text = if (ok) {
            json.optString("summary").ifBlank { "Screen analysis completed." }
        } else {
            json.optString("error").ifBlank { "Vision analysis failed." }
        }
        return ok to text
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

    fun buildCreateTask(
        goal: String,
        maxSteps: Int = 16,
        startImmediately: Boolean = true,
        scheduledFor: String? = null,
        delayMinutes: Int? = null
    ): String {
        return JSONObject().apply {
            put("type", "create_task")
            put("goal", goal.trim().take(500))
            put("maxSteps", maxSteps.coerceIn(1, 30))
            put("startImmediately", startImmediately)
            if (!scheduledFor.isNullOrBlank()) put("scheduledFor", scheduledFor.trim())
            if (delayMinutes != null && delayMinutes > 0) put("delayMinutes", delayMinutes)
            put("createdBy", "android_app")
        }.toString()
    }

    fun buildChatMessage(text: String, channel: String = "chat"): String {
        return JSONObject().apply {
            put("type", "chat_message")
            put("text", text.trim().take(2000))
            put("channel", channel)
        }.toString()
    }

    fun buildChatClear(): String {
        return JSONObject().apply {
            put("type", "chat_clear")
        }.toString()
    }

    fun buildVerificationResponse(
        verificationId: String,
        approved: Boolean,
        reply: String = ""
    ): String {
        return JSONObject().apply {
            put("type", "verification_response")
            put("verificationId", verificationId)
            put("approved", approved)
            put("reply", reply.trim().take(400))
        }.toString()
    }

    fun buildTaskControl(taskId: String, action: String): String {
        return JSONObject().apply {
            put("type", "task_control")
            put("taskId", taskId)
            put("action", action)
        }.toString()
    }

    fun buildListTasks(): String {
        return JSONObject().apply {
            put("type", "list_tasks")
        }.toString()
    }

    fun buildVisionAnalyze(prompt: String, showTags: Boolean = true): String {
        return JSONObject().apply {
            put("type", "vision_analyze")
            put("prompt", prompt.trim().take(500))
            put("showTags", showTags)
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
