package com.goodgift.agentbridge.model

enum class ConnectionState {
    DISCONNECTED,
    CONNECTING,
    CONNECTED,
    RECONNECTING,
    AUTH_FAILED,
    EMERGENCY_STOPPED
}

enum class ActivityStatus {
    OK,
    INFO,
    BLOCKED,
    ERROR
}

data class PairedCredentials(
    val serverUrl: String,
    val token: String,
    val deviceId: String,
    val deviceLabel: String,
    val pairedAtIso: String
)

data class ActivityEntry(
    val id: String,
    val timestampMs: Long,
    val action: String,
    val detail: String,
    val status: ActivityStatus
)

data class ScreenSnapshotMeta(
    val packageName: String,
    val activityName: String = "",
    val windowTitle: String = "",
    val isChrome: Boolean = false,
    val elementCount: Int = 0,
    val updatedAtMs: Long = System.currentTimeMillis()
)

data class BridgeSettings(
    val autoReconnect: Boolean = true,
    val confirmSensitiveActions: Boolean = true,
    val screenCaptureOptIn: Boolean = false,
    val showVisualCursor: Boolean = true,
    val showScreenTags: Boolean = true,
    val heartbeatIntervalSec: Int = 25
)

data class AndroidTaskStep(
    val index: Int,
    val action: String,
    val summary: String = "",
    val status: String = "ok",
    val timestamp: String = ""
)

data class AndroidTaskItem(
    val id: String,
    val goal: String,
    val status: String,
    val createdBy: String = "android_app",
    val createdAt: String = "",
    val updatedAt: String = "",
    val lastSummary: String = "",
    val error: String? = null,
    val steps: List<AndroidTaskStep> = emptyList(),
    val maxSteps: Int = 8
)

const val DEFAULT_VIXORA_AGENT_URL = "https://agentvixora.ai.studio"

data class BridgeUiState(
    val connectionState: ConnectionState = ConnectionState.DISCONNECTED,
    val isPaired: Boolean = false,
    val setupWizardCompleted: Boolean = false,
    val serverUrl: String = DEFAULT_VIXORA_AGENT_URL,
    val deviceId: String = "",
    val deviceLabel: String = "",
    val accessibilityEnabled: Boolean = false,
    val notificationPermissionGranted: Boolean = false,
    val batteryOptimizationIgnored: Boolean = false,
    val foregroundServiceRunning: Boolean = false,
    val screenCaptureActive: Boolean = false,
    val emergencyStopActive: Boolean = false,
    val lastError: String? = null,
    val lastConnectedAtMs: Long? = null,
    val lastHeartbeatAtMs: Long? = null,
    val networkType: String = "unknown",
    val batteryLevel: Int? = null,
    val lastScreen: ScreenSnapshotMeta? = null,
    val settings: BridgeSettings = BridgeSettings(),
    val activityLog: List<ActivityEntry> = emptyList(),
    val tasks: List<AndroidTaskItem> = emptyList(),
    val lastVisionSummary: String? = null,
    val isVisionRunning: Boolean = false,
    val isPairingInProgress: Boolean = false,
    val pairingError: String? = null,
    val autoPairBanner: String? = null
)

data class CommandExecutionResult(
    val ok: Boolean,
    val result: Map<String, Any?> = emptyMap(),
    val error: String? = null
)
