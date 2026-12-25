package com.goodgift.agentbridge.bridge

import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.PowerManager
import android.provider.Settings
import androidx.core.content.ContextCompat
import com.goodgift.agentbridge.BuildConfig
import com.goodgift.agentbridge.accessibility.GgdAccessibilityService
import com.goodgift.agentbridge.capture.ScreenCaptureManager
import com.goodgift.agentbridge.model.ActivityEntry
import com.goodgift.agentbridge.model.ActivityStatus
import com.goodgift.agentbridge.model.AndroidChatMessage
import com.goodgift.agentbridge.model.BridgeSettings
import com.goodgift.agentbridge.model.BridgeUiState
import com.goodgift.agentbridge.model.CommandExecutionResult
import com.goodgift.agentbridge.model.ConnectionState
import com.goodgift.agentbridge.model.DEFAULT_VIXORA_AGENT_URL
import com.goodgift.agentbridge.model.LiveVoiceState
import com.goodgift.agentbridge.model.LiveVoiceStatus
import com.goodgift.agentbridge.model.LiveVoiceToolEvent
import com.goodgift.agentbridge.model.PairedCredentials
import com.goodgift.agentbridge.model.ScreenSnapshotMeta
import com.goodgift.agentbridge.safety.DuplicateCommandGuard
import com.goodgift.agentbridge.safety.SafetyPolicy
import com.goodgift.agentbridge.security.SecureCredentialStore
import com.goodgift.agentbridge.service.BridgeForegroundService
import com.goodgift.agentbridge.voice.VixoraLiveVoiceClient
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull
import java.util.UUID

/**
 * Central singleton coordinator tying together Keystore credentials, SafetyPolicy,
 * BridgeClient, GgdAccessibilityService, ScreenCaptureManager, and foreground service.
 */
object BridgeController {

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private lateinit var appContext: Context
    private lateinit var store: SecureCredentialStore
    private lateinit var client: BridgeClient
    private lateinit var liveVoiceClient: VixoraLiveVoiceClient
    lateinit var screenCaptureManager: ScreenCaptureManager
        private set

    private val dedupGuard = DuplicateCommandGuard(maxEntries = 256)
    private var initialized = false
    private var activeCreds: PairedCredentials? = null

    private val _uiState = MutableStateFlow(BridgeUiState())
    val uiState: StateFlow<BridgeUiState> = _uiState.asStateFlow()

    @Synchronized
    fun init(context: Context) {
        if (initialized) return
        appContext = context.applicationContext
        store = SecureCredentialStore(appContext)
        screenCaptureManager = ScreenCaptureManager(appContext) { active ->
            _uiState.update { it.copy(screenCaptureActive = active) }
            pushDeviceStatus()
        }

        client = BridgeClient(
            context = appContext,
            scope = scope,
            onStateChange = { connState, err ->
                _uiState.update { state ->
                    val resolvedState = if (state.emergencyStopActive && connState == ConnectionState.CONNECTED) {
                        ConnectionState.EMERGENCY_STOPPED
                    } else {
                        connState
                    }
                    state.copy(
                        connectionState = resolvedState,
                        lastError = err,
                        lastConnectedAtMs = if (connState == ConnectionState.CONNECTED) System.currentTimeMillis() else state.lastConnectedAtMs,
                        networkType = client.readNetworkType(),
                        batteryLevel = client.readBatteryLevel()
                    )
                }
                if (connState == ConnectionState.CONNECTED) {
                    logActivity("connected", "Connected to agent server.", ActivityStatus.OK)
                } else if (connState == ConnectionState.AUTH_FAILED) {
                    logActivity("auth_error", err ?: "Authorization failed.", ActivityStatus.ERROR)
                }
                BridgeForegroundService.updateNotification(appContext)
            },
            onCommandReceived = { cmd -> handleIncomingCommand(cmd) },
            onEmergencyStopSignal = { active -> setEmergencyStop(active, fromRemote = true) },
            onHeartbeatAck = {
                _uiState.update {
                    it.copy(
                        lastHeartbeatAtMs = System.currentTimeMillis(),
                        batteryLevel = client.readBatteryLevel(),
                        networkType = client.readNetworkType()
                    )
                }
            },
            onConnectedReady = {
                pushDeviceStatus()
                refreshTasks()
            },
            onTasksSync = { items ->
                _uiState.update { it.copy(tasks = items) }
            },
            onVisionResult = { ok, summary ->
                _uiState.update {
                    it.copy(
                        isVisionRunning = false,
                        lastVisionSummary = summary
                    )
                }
                logActivity(
                    "vision_analyze",
                    if (ok) summary.take(180) else "Vision failed: $summary",
                    if (ok) ActivityStatus.OK else ActivityStatus.ERROR
                )
            },
            onChatSync = { messages ->
                _uiState.update { it.copy(chatMessages = messages) }
            },
            onChatMessage = { msg ->
                _uiState.update { state ->
                    val existing = state.chatMessages.any { it.id == msg.id }
                    val updated = if (existing) {
                        state.chatMessages.map { if (it.id == msg.id) msg else it }
                    } else {
                        (state.chatMessages + msg).takeLast(100)
                    }
                    state.copy(
                        chatMessages = updated,
                        chatBusy = if (msg.role == "assistant") false else state.chatBusy,
                        chatStatusText = if (msg.role == "assistant") "" else state.chatStatusText
                    )
                }
            },
            onChatStatus = { busy, text ->
                _uiState.update { it.copy(chatBusy = busy, chatStatusText = text) }
            },
            onVerificationRequest = { verification ->
                _uiState.update { it.copy(pendingVerification = verification) }
                logActivity("verification", "Vixora requested verification: ${verification.question.take(120)}", ActivityStatus.INFO)
            },
            onVerificationCleared = { verificationId ->
                _uiState.update { state ->
                    if (verificationId.isBlank() || state.pendingVerification?.id == verificationId) {
                        state.copy(pendingVerification = null)
                    } else {
                        state
                    }
                }
            }
        )

        liveVoiceClient = VixoraLiveVoiceClient(
            context = appContext,
            scope = scope,
            onStatusChange = { status, err ->
                _uiState.update { state ->
                    state.copy(
                        liveVoice = state.liveVoice.copy(
                            status = status,
                            lastError = err,
                            isAssistantSpeaking = if (status == LiveVoiceStatus.IDLE || status == LiveVoiceStatus.ERROR) false else state.liveVoice.isAssistantSpeaking
                        )
                    )
                }
                if (status == LiveVoiceStatus.LIVE) {
                    logActivity("live_voice", "Vixora Live Voice connected.", ActivityStatus.OK)
                } else if (status == LiveVoiceStatus.ERROR && !err.isNullOrBlank()) {
                    logActivity("live_voice", err, ActivityStatus.ERROR)
                }
            },
            onUserTranscript = { chunk ->
                _uiState.update { state ->
                    val nextText = (state.liveVoice.userTranscript + " " + chunk).trim().takeLast(320)
                    state.copy(liveVoice = state.liveVoice.copy(userTranscript = nextText))
                }
            },
            onAssistantTranscript = { chunk ->
                _uiState.update { state ->
                    val nextText = (state.liveVoice.assistantTranscript + " " + chunk).trim().takeLast(420)
                    state.copy(liveVoice = state.liveVoice.copy(assistantTranscript = nextText))
                }
            },
            onToolEvent = { name, status, summary ->
                val evt = LiveVoiceToolEvent(
                    id = UUID.randomUUID().toString(),
                    name = name,
                    status = status,
                    summary = summary
                )
                _uiState.update { state ->
                    state.copy(
                        liveVoice = state.liveVoice.copy(
                            toolEvents = (listOf(evt) + state.liveVoice.toolEvents).take(12)
                        )
                    )
                }
                logActivity("voice_tool", "$name: $summary", if (status == "error") ActivityStatus.ERROR else ActivityStatus.INFO)
            },
            onInterrupted = {
                _uiState.update { state ->
                    state.copy(liveVoice = state.liveVoice.copy(isAssistantSpeaking = false))
                }
            },
            onSpeakingChanged = { speaking ->
                _uiState.update { state ->
                    state.copy(liveVoice = state.liveVoice.copy(isAssistantSpeaking = speaking))
                }
            }
        )

        GgdAccessibilityService.onConnectionChanged = { enabled ->
            _uiState.update { it.copy(accessibilityEnabled = enabled) }
            logActivity(
                "accessibility",
                if (enabled) "Accessibility Service enabled." else "Accessibility Service disabled.",
                if (enabled) ActivityStatus.OK else ActivityStatus.INFO
            )
            pushDeviceStatus()
        }

        GgdAccessibilityService.onScreenEvent = { meta ->
            _uiState.update { it.copy(lastScreen = meta) }
            client.sendJson(BridgeProtocol.buildScreenEvent(meta))
        }

        val savedSettings = store.loadSettings()
        client.updateOptions(savedSettings.autoReconnect, savedSettings.heartbeatIntervalSec)
        val savedCreds = store.loadCredentials()
        activeCreds = savedCreds

        _uiState.update {
            it.copy(
                isPaired = savedCreds != null,
                setupWizardCompleted = store.isSetupWizardCompleted(),
                serverUrl = savedCreds?.serverUrl ?: store.loadLastServerUrl(),
                deviceId = savedCreds?.deviceId.orEmpty(),
                deviceLabel = savedCreds?.deviceLabel ?: defaultDeviceLabel(),
                settings = savedSettings,
                accessibilityEnabled = isAccessibilityServiceEnabled(appContext),
                notificationPermissionGranted = isNotificationPermissionGranted(appContext),
                recordAudioPermissionGranted = isRecordAudioPermissionGranted(appContext),
                batteryOptimizationIgnored = isBatteryOptimizationIgnored(appContext),
                networkType = client.readNetworkType(),
                batteryLevel = client.readBatteryLevel()
            )
        }
        initialized = true
        if (savedCreds != null && savedSettings.autoReconnect) {
            startBridgeServiceAndConnect()
        }
    }

    fun refreshPermissions() {
        if (!initialized) return
        _uiState.update {
            it.copy(
                accessibilityEnabled = isAccessibilityServiceEnabled(appContext),
                notificationPermissionGranted = isNotificationPermissionGranted(appContext),
                recordAudioPermissionGranted = isRecordAudioPermissionGranted(appContext),
                batteryOptimizationIgnored = isBatteryOptimizationIgnored(appContext),
                batteryLevel = client.readBatteryLevel(),
                networkType = client.readNetworkType()
            )
        }
        pushDeviceStatus()
    }

    fun completeSetupWizard() {
        if (!initialized) return
        store.saveSetupWizardCompleted(true)
        _uiState.update { it.copy(setupWizardCompleted = true) }
    }

    fun resetServerUrlToDefault() {
        if (!initialized) return
        store.saveLastServerUrl(DEFAULT_VIXORA_AGENT_URL)
        _uiState.update { it.copy(serverUrl = DEFAULT_VIXORA_AGENT_URL, pairingError = null) }
    }

    fun pairWithCode(serverUrl: String, code: String, deviceLabel: String) {
        if (!initialized) return
        val trimmedUrl = serverUrl.trim().trimEnd('/').ifBlank { DEFAULT_VIXORA_AGENT_URL }
        store.saveLastServerUrl(trimmedUrl)
        _uiState.update { it.copy(isPairingInProgress = true, pairingError = null, serverUrl = trimmedUrl) }

        scope.launch {
            val result = client.exchangePairingCode(trimmedUrl, code, deviceLabel)
            if (result.ok && result.credentials != null) {
                val creds = result.credentials
                activeCreds = creds
                store.saveCredentials(creds)
                dedupGuard.clear()
                _uiState.update {
                    it.copy(
                        isPaired = true,
                        isPairingInProgress = false,
                        pairingError = null,
                        serverUrl = creds.serverUrl,
                        deviceId = creds.deviceId,
                        deviceLabel = creds.deviceLabel,
                        emergencyStopActive = false
                    )
                }
                logActivity("paired", "Paired as \"${creds.deviceLabel}\" (${creds.deviceId}).", ActivityStatus.OK)
                startBridgeServiceAndConnect()
            } else {
                _uiState.update {
                    it.copy(
                        isPairingInProgress = false,
                        pairingError = result.error ?: "Pairing failed."
                    )
                }
                logActivity("pair_failed", result.error ?: "Pairing failed.", ActivityStatus.ERROR)
            }
        }
    }

    fun handlePairingDeepLink(rawUri: String?): Boolean {
        if (!initialized || rawUri.isNullOrBlank()) return false
        val parsed = PairingLinkParser.parse(rawUri) ?: return false
        val targetUrl = parsed.serverUrl.ifBlank { _uiState.value.serverUrl.ifBlank { DEFAULT_VIXORA_AGENT_URL } }
        store.saveLastServerUrl(targetUrl)
        val targetLabel = parsed.label.ifBlank { _uiState.value.deviceLabel.ifBlank { defaultDeviceLabel() } }
        _uiState.update {
            it.copy(
                serverUrl = targetUrl,
                deviceLabel = targetLabel,
                autoPairBanner = "Auto-connecting to $targetUrl with code ${parsed.code}..."
            )
        }
        pairWithCode(targetUrl, parsed.code, targetLabel)
        return true
    }

    fun clearAutoPairBanner() {
        _uiState.update { it.copy(autoPairBanner = null) }
    }

    fun createTask(
        goal: String,
        maxSteps: Int = 8,
        scheduledFor: String? = null,
        delayMinutes: Int? = null
    ) {
        val clean = goal.trim()
        if (clean.isEmpty()) return
        val hasSchedule = !scheduledFor.isNullOrBlank() || (delayMinutes != null && delayMinutes > 0)
        val sent = client.sendJson(
            BridgeProtocol.buildCreateTask(
                goal = clean,
                maxSteps = maxSteps,
                startImmediately = !hasSchedule,
                scheduledFor = scheduledFor,
                delayMinutes = delayMinutes
            )
        )
        logActivity(
            "create_task",
            if (sent) {
                if (hasSchedule) "Scheduled task with Vixora: ${clean.take(100)}"
                else "Started real-time task: ${clean.take(100)}"
            } else {
                "Cannot create task while offline."
            },
            if (sent) ActivityStatus.OK else ActivityStatus.ERROR
        )
    }

    fun sendChatMessage(text: String) {
        val clean = text.trim()
        if (clean.isEmpty()) return
        _uiState.update { it.copy(chatBusy = true, chatStatusText = "Sending to Vixora...") }
        val sent = client.sendJson(BridgeProtocol.buildChatMessage(clean, channel = "chat"))
        if (!sent) {
            val offlineMsg = AndroidChatMessage(
                id = "local_${UUID.randomUUID()}",
                role = "system",
                text = "Phone is offline. Connect to Vixora first to chat and run real-time tasks.",
                channel = "chat"
            )
            _uiState.update { state ->
                state.copy(
                    chatBusy = false,
                    chatStatusText = "",
                    chatMessages = (state.chatMessages + offlineMsg).takeLast(100)
                )
            }
            return
        }
        logActivity("chat_message", "Sent: ${clean.take(100)}", ActivityStatus.INFO)
    }

    fun clearChatHistory() {
        _uiState.update { it.copy(chatMessages = emptyList(), chatBusy = false, chatStatusText = "") }
        client.sendJson(BridgeProtocol.buildChatClear())
    }

    fun respondToVerification(verificationId: String, approved: Boolean, reply: String = "") {
        if (verificationId.isBlank()) return
        val cleanReply = reply.trim().ifBlank { if (approved) "Approved" else "Cancelled" }
        _uiState.update { it.copy(pendingVerification = null) }
        val sent = client.sendJson(
            BridgeProtocol.buildVerificationResponse(verificationId, approved, cleanReply)
        )
        logActivity(
            "verification_response",
            if (sent) "${if (approved) "Approved" else "Declined"}: ${cleanReply.take(80)}" else "Failed to send verification response (offline).",
            if (sent) ActivityStatus.OK else ActivityStatus.ERROR
        )
    }

    fun startLiveVoice(voiceName: String? = null) {
        if (!initialized) return
        val creds = activeCreds
        if (creds == null) {
            _uiState.update { state ->
                state.copy(
                    liveVoice = state.liveVoice.copy(
                        status = LiveVoiceStatus.ERROR,
                        lastError = "Pair this phone with Vixora first to start Live Voice."
                    )
                )
            }
            return
        }
        if (_uiState.value.emergencyStopActive) {
            _uiState.update { state ->
                state.copy(
                    liveVoice = state.liveVoice.copy(
                        status = LiveVoiceStatus.ERROR,
                        lastError = "Emergency STOP is active. Resume first to start Live Voice."
                    )
                )
            }
            return
        }
        val granted = isRecordAudioPermissionGranted(appContext)
        val chosenVoice = voiceName?.ifBlank { null } ?: _uiState.value.liveVoice.voiceName
        _uiState.update { state ->
            state.copy(
                recordAudioPermissionGranted = granted,
                liveVoice = state.liveVoice.copy(
                    voiceName = chosenVoice,
                    isMuted = false,
                    userTranscript = "",
                    assistantTranscript = "",
                    lastError = if (!granted) "Microphone permission required for Live Voice." else null,
                    toolEvents = emptyList()
                )
            )
        }
        if (!granted) return
        liveVoiceClient.setMuted(false)
        liveVoiceClient.setSpeakerphone(_uiState.value.liveVoice.speakerOn)
        liveVoiceClient.start(
            creds = creds,
            userFullName = _uiState.value.deviceLabel.ifBlank { "Creator" },
            voiceName = chosenVoice
        )
    }

    fun stopLiveVoice() {
        if (!initialized) return
        liveVoiceClient.stop()
    }

    fun toggleLiveVoiceMute() {
        if (!initialized) return
        val next = !_uiState.value.liveVoice.isMuted
        liveVoiceClient.setMuted(next)
        _uiState.update { state ->
            state.copy(liveVoice = state.liveVoice.copy(isMuted = next))
        }
    }

    fun toggleLiveVoiceSpeaker() {
        if (!initialized) return
        val next = !_uiState.value.liveVoice.speakerOn
        liveVoiceClient.setSpeakerphone(next)
        _uiState.update { state ->
            state.copy(liveVoice = state.liveVoice.copy(speakerOn = next))
        }
    }

    fun selectLiveVoiceName(voiceName: String) {
        if (voiceName.isBlank()) return
        _uiState.update { state ->
            state.copy(liveVoice = state.liveVoice.copy(voiceName = voiceName))
        }
    }

    fun controlTask(taskId: String, action: String) {
        if (taskId.isBlank()) return
        client.sendJson(BridgeProtocol.buildTaskControl(taskId, action))
        logActivity("task_$action", "Task ${action}: $taskId", ActivityStatus.INFO)
    }

    fun refreshTasks() {
        client.sendJson(BridgeProtocol.buildListTasks())
    }

    fun analyzeScreenWithVision(prompt: String = "Describe what is on this Android screen and list the key actions I can take.", showTags: Boolean = true) {
        _uiState.update { it.copy(isVisionRunning = true) }
        val sent = client.sendJson(BridgeProtocol.buildVisionAnalyze(prompt, showTags))
        if (!sent) {
            _uiState.update {
                it.copy(
                    isVisionRunning = false,
                    lastVisionSummary = "Phone is disconnected from Vixora. Connect first to run Vision analysis."
                )
            }
        }
    }

    fun tagScreenNow() {
        scope.launch {
            val service = GgdAccessibilityService.instance
            if (service == null) {
                logActivity("tag_screen", "Enable Accessibility Service first to tag screen elements.", ActivityStatus.ERROR)
                return@launch
            }
            val result = service.executeCommand(
                command = "tag_screen",
                params = mapOf("showOverlay" to true),
                confirmSensitiveActions = _uiState.value.settings.confirmSensitiveActions,
                showVisualCursor = _uiState.value.settings.showVisualCursor,
                showScreenTags = true
            )
            val count = result.result["tagCount"] ?: 0
            logActivity(
                "tag_screen",
                if (result.ok) "Tagged $count interactive elements on screen." else (result.error ?: "Tagging failed."),
                if (result.ok) ActivityStatus.OK else ActivityStatus.ERROR
            )
        }
    }

    fun clearScreenTags() {
        GgdAccessibilityService.instance?.clearTagsOverlay()
        logActivity("clear_tags", "Cleared screen element tags.", ActivityStatus.INFO)
    }

    fun startBridgeServiceAndConnect() {
        val creds = activeCreds ?: return
        BridgeForegroundService.start(appContext)
        _uiState.update { it.copy(foregroundServiceRunning = true) }
        client.connect(creds)
    }

    fun disconnectBridge() {
        stopLiveVoice()
        screenCaptureManager.stop()
        GgdAccessibilityService.instance?.clearOverlays()
        client.disconnectGracefully()
        BridgeForegroundService.stop(appContext)
        _uiState.update { it.copy(foregroundServiceRunning = false, chatBusy = false, chatStatusText = "") }
        logActivity("disconnected", "Disconnected from agent server.", ActivityStatus.INFO)
    }

    fun unpairAndReset() {
        disconnectBridge()
        store.clearCredentials()
        dedupGuard.clear()
        activeCreds = null
        _uiState.update {
            it.copy(
                isPaired = false,
                deviceId = "",
                lastError = null,
                lastScreen = null,
                tasks = emptyList(),
                chatMessages = emptyList(),
                chatBusy = false,
                chatStatusText = "",
                pendingVerification = null,
                liveVoice = LiveVoiceState(),
                lastVisionSummary = null,
                emergencyStopActive = false,
                connectionState = ConnectionState.DISCONNECTED
            )
        }
        logActivity("unpaired", "Removed local pairing credentials from Android Keystore.", ActivityStatus.INFO)
    }

    fun setEmergencyStop(active: Boolean, fromRemote: Boolean = false) {
        if (active) {
            stopLiveVoice()
            screenCaptureManager.stop()
            GgdAccessibilityService.instance?.clearOverlays()
        }
        _uiState.update {
            it.copy(
                emergencyStopActive = active,
                pendingVerification = if (active) null else it.pendingVerification,
                connectionState = if (active) ConnectionState.EMERGENCY_STOPPED else {
                    if (it.foregroundServiceRunning) ConnectionState.CONNECTED else it.connectionState
                }
            )
        }
        if (!fromRemote) {
            client.sendJson(BridgeProtocol.buildEmergencyStop(active))
        }
        logActivity(
            if (active) "emergency_stop" else "resume",
            if (active) "Emergency STOP activated — actions blocked and screen capture stopped." else "Emergency STOP cleared.",
            if (active) ActivityStatus.BLOCKED else ActivityStatus.INFO
        )
        pushDeviceStatus()
        BridgeForegroundService.updateNotification(appContext)
    }

    fun updateSettings(transform: (BridgeSettings) -> BridgeSettings) {
        val next = transform(_uiState.value.settings)
        store.saveSettings(next)
        client.updateOptions(next.autoReconnect, next.heartbeatIntervalSec)
        if (!next.screenCaptureOptIn && screenCaptureManager.isActive) {
            screenCaptureManager.stop()
        }
        if (!next.showVisualCursor) {
            GgdAccessibilityService.instance?.hideCursorOverlay()
        }
        if (!next.showScreenTags) {
            GgdAccessibilityService.instance?.clearTagsOverlay()
        }
        _uiState.update { it.copy(settings = next) }
        pushDeviceStatus()
    }

    private fun handleIncomingCommand(cmd: IncomingAgentCommand) {
        if (!dedupGuard.markAndCheckIsNew(cmd.requestId)) {
            logActivity(cmd.command, "Ignored duplicate command ID ${cmd.requestId}.", ActivityStatus.BLOCKED)
            return
        }

        client.sendJson(BridgeProtocol.buildCommandAck(cmd.requestId, "accepted"))

        val state = _uiState.value
        val activePackage = GgdAccessibilityService.instance?.currentPackageName ?: state.lastScreen?.packageName
        val decision = SafetyPolicy.evaluateCommand(
            command = cmd.command,
            params = cmd.params,
            currentPackage = activePackage,
            emergencyStopActive = state.emergencyStopActive,
            confirmSensitiveActions = state.settings.confirmSensitiveActions
        )

        if (!decision.allowed) {
            val reason = decision.blockedReason ?: "Blocked by safety policy."
            client.sendJson(BridgeProtocol.buildCommandResult(cmd.requestId, CommandExecutionResult(false, error = reason)))
            logActivity(cmd.command, reason, ActivityStatus.BLOCKED)
            return
        }

        scope.launch {
            val timeoutMs = SafetyPolicy.normalizeCommandTimeoutMs(cmd.params["timeoutMs"] as? Number)
            val result = withTimeoutOrNull(timeoutMs) {
                executeAuthorizedCommand(cmd)
            } ?: CommandExecutionResult(false, error = "Command \"${cmd.command}\" timed out after ${timeoutMs / 1000}s.")

            client.sendJson(BridgeProtocol.buildCommandResult(cmd.requestId, result))
            logActivity(
                cmd.command,
                if (result.ok) "Completed successfully." else (result.error ?: "Failed."),
                if (result.ok) ActivityStatus.OK else ActivityStatus.ERROR
            )
        }
    }

    private suspend fun executeAuthorizedCommand(cmd: IncomingAgentCommand): CommandExecutionResult {
        return when (cmd.command) {
            "device_info" -> {
                val state = _uiState.value
                CommandExecutionResult(
                    ok = true,
                    result = mapOf(
                        "deviceId" to state.deviceId,
                        "label" to state.deviceLabel,
                        "model" to "${Build.MANUFACTURER} ${Build.MODEL}".trim(),
                        "osVersion" to (Build.VERSION.RELEASE ?: "unknown"),
                        "sdkInt" to Build.VERSION.SDK_INT,
                        "appVersion" to BuildConfig.VERSION_NAME,
                        "accessibilityEnabled" to (GgdAccessibilityService.instance != null),
                        "screenCaptureActive" to screenCaptureManager.isActive,
                        "emergencyStop" to state.emergencyStopActive,
                        "batteryLevel" to client.readBatteryLevel(),
                        "networkType" to client.readNetworkType()
                    )
                )
            }

            "request_screen_frame" -> {
                if (!_uiState.value.settings.screenCaptureOptIn || !screenCaptureManager.isActive) {
                    return CommandExecutionResult(
                        false,
                        error = "Screen capture is not enabled. Enable optional Screen Capture in Permissions."
                    )
                }
                val dataUrl = screenCaptureManager.captureSingleFrameDataUrl()
                    ?: return CommandExecutionResult(false, error = "Unable to capture screen frame.")
                client.sendJson(BridgeProtocol.buildScreenFrame(dataUrl))
                CommandExecutionResult(true, mapOf("captured" to true, "format" to "jpeg"))
            }

            "stop_screen_capture" -> {
                screenCaptureManager.stop()
                CommandExecutionResult(true, mapOf("stopped" to true))
            }

            else -> {
                val service = GgdAccessibilityService.instance
                    ?: return CommandExecutionResult(
                        false,
                        error = "Accessibility Service is disabled. Open Permissions in GGD Mobile Bridge to enable it."
                    )
                service.executeCommand(
                    command = cmd.command,
                    params = cmd.params,
                    confirmSensitiveActions = _uiState.value.settings.confirmSensitiveActions,
                    showVisualCursor = _uiState.value.settings.showVisualCursor,
                    showScreenTags = _uiState.value.settings.showScreenTags
                )
            }
        }
    }

    private fun pushDeviceStatus() {
        val s = _uiState.value
        client.sendJson(
            BridgeProtocol.buildDeviceStatus(
                accessibilityEnabled = GgdAccessibilityService.instance != null || s.accessibilityEnabled,
                screenCaptureEnabled = s.settings.screenCaptureOptIn,
                screenCaptureActive = screenCaptureManager.isActive,
                emergencyStop = s.emergencyStopActive,
                foregroundServiceRunning = s.foregroundServiceRunning,
                batteryLevel = client.readBatteryLevel(),
                networkType = client.readNetworkType(),
                model = "${Build.MANUFACTURER} ${Build.MODEL}".trim(),
                osVersion = Build.VERSION.RELEASE ?: "unknown",
                appVersion = BuildConfig.VERSION_NAME
            )
        )
    }

    fun logActivity(action: String, detail: String, status: ActivityStatus) {
        val entry = ActivityEntry(
            id = UUID.randomUUID().toString(),
            timestampMs = System.currentTimeMillis(),
            action = action,
            detail = detail.take(240),
            status = status
        )
        _uiState.update { state ->
            state.copy(activityLog = (listOf(entry) + state.activityLog).take(100))
        }
    }

    fun clearActivityLog() {
        _uiState.update { it.copy(activityLog = emptyList()) }
    }

    fun defaultDeviceLabel(): String = "${Build.MANUFACTURER} ${Build.MODEL}".trim().ifBlank { "Android Phone" }

    private fun isAccessibilityServiceEnabled(context: Context): Boolean {
        if (GgdAccessibilityService.instance != null) return true
        val expected = "${context.packageName}/${GgdAccessibilityService::class.java.name}"
        val enabledServices = Settings.Secure.getString(
            context.contentResolver,
            Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES
        ) ?: return false
        return enabledServices.split(':').any { it.equals(expected, ignoreCase = true) }
    }

    private fun isNotificationPermissionGranted(context: Context): Boolean {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            ContextCompat.checkSelfPermission(
                context,
                android.Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
        } else {
            true
        }
    }

    private fun isBatteryOptimizationIgnored(context: Context): Boolean {
        val pm = context.getSystemService(Context.POWER_SERVICE) as PowerManager
        return pm.isIgnoringBatteryOptimizations(context.packageName)
    }

    private fun isRecordAudioPermissionGranted(context: Context): Boolean {
        return ContextCompat.checkSelfPermission(
            context,
            android.Manifest.permission.RECORD_AUDIO
        ) == PackageManager.PERMISSION_GRANTED
    }
}
