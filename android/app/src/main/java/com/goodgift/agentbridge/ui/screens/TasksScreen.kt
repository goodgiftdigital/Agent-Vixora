package com.goodgift.agentbridge.ui.screens

import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.CallEnd
import androidx.compose.material.icons.rounded.Chat
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.ClearAll
import androidx.compose.material.icons.rounded.ContentCopy
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.DeleteSweep
import androidx.compose.material.icons.rounded.GraphicEq
import androidx.compose.material.icons.rounded.History
import androidx.compose.material.icons.rounded.Mic
import androidx.compose.material.icons.rounded.MicOff
import androidx.compose.material.icons.rounded.Pause
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material.icons.rounded.Schedule
import androidx.compose.material.icons.rounded.Send
import androidx.compose.material.icons.rounded.Stop
import androidx.compose.material.icons.rounded.Tag
import androidx.compose.material.icons.rounded.TaskAlt
import androidx.compose.material.icons.rounded.VerifiedUser
import androidx.compose.material.icons.rounded.Visibility
import androidx.compose.material.icons.rounded.VolumeOff
import androidx.compose.material.icons.rounded.VolumeUp
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.scale
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.goodgift.agentbridge.model.AgentSubTab
import com.goodgift.agentbridge.model.AndroidChatMessage
import com.goodgift.agentbridge.model.AndroidTaskItem
import com.goodgift.agentbridge.model.BridgeUiState
import com.goodgift.agentbridge.model.ConnectionState
import com.goodgift.agentbridge.model.LiveVoiceStatus
import com.goodgift.agentbridge.model.PendingAndroidVerification
import com.goodgift.agentbridge.ui.theme.GgdBorder
import com.goodgift.agentbridge.ui.theme.GgdDanger
import com.goodgift.agentbridge.ui.theme.GgdOrange
import com.goodgift.agentbridge.ui.theme.GgdSuccess
import com.goodgift.agentbridge.ui.theme.GgdSurface
import com.goodgift.agentbridge.ui.theme.GgdSurfaceVariant
import com.goodgift.agentbridge.ui.theme.GgdTextMuted
import com.goodgift.agentbridge.ui.theme.GgdWarning

private val VOICE_PRESETS = listOf("Kore", "Aoede", "Puck", "Charon", "Fenrir")

@Composable
fun TasksScreen(
    state: BridgeUiState,
    selectedSubTab: AgentSubTab = AgentSubTab.CHAT,
    onSelectSubTab: (AgentSubTab) -> Unit = {},
    onSendChat: (String) -> Unit = {},
    onClearChat: () -> Unit = {},
    onRespondVerification: (verificationId: String, approved: Boolean, reply: String) -> Unit = { _, _, _ -> },
    onStartLiveVoice: () -> Unit = {},
    onStopLiveVoice: () -> Unit = {},
    onToggleVoiceMute: () -> Unit = {},
    onToggleVoiceSpeaker: () -> Unit = {},
    onSelectVoiceName: (String) -> Unit = {},
    onCreateTask: (goal: String, delayMinutes: Int?) -> Unit,
    onControlTask: (taskId: String, action: String) -> Unit,
    onRefreshTasks: () -> Unit,
    onVisionScan: () -> Unit,
    onTagScreen: () -> Unit,
    onClearTags: () -> Unit,
    onEmergencyStop: () -> Unit,
    onOpenActivityLog: () -> Unit
) {
    val isOnline = state.connectionState == ConnectionState.CONNECTED
    val isVoiceLive = state.liveVoice.status == LiveVoiceStatus.LIVE ||
        state.liveVoice.status == LiveVoiceStatus.CONNECTING

    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(horizontal = 16.dp, vertical = 12.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        // Header
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = "Vixora Agent",
                    style = MaterialTheme.typography.headlineSmall,
                    fontWeight = FontWeight.Bold
                )
                Text(
                    text = when {
                        isVoiceLive -> "Live Voice connected — talking & acting in real time"
                        isOnline -> "Online — real-time chat, voice & device tasks"
                        else -> "Offline — pair or connect to chat & run tasks"
                    },
                    style = MaterialTheme.typography.bodySmall,
                    color = if (isVoiceLive || isOnline) GgdSuccess else GgdTextMuted
                )
            }
            if (selectedSubTab == AgentSubTab.CHAT && state.chatMessages.isNotEmpty()) {
                IconButton(onClick = onClearChat) {
                    Icon(Icons.Rounded.DeleteSweep, contentDescription = "Clear chat", tint = GgdTextMuted)
                }
            }
            IconButton(onClick = onOpenActivityLog) {
                Icon(Icons.Rounded.History, contentDescription = "Activity log", tint = GgdTextMuted)
            }
            IconButton(onClick = onRefreshTasks) {
                Icon(Icons.Rounded.Refresh, contentDescription = "Refresh", tint = GgdOrange)
            }
        }

        // Segmented Chat | Voice | Tasks switcher
        Surface(
            color = GgdSurface,
            shape = RoundedCornerShape(14.dp),
            border = BorderStroke(1.dp, GgdBorder),
            modifier = Modifier.fillMaxWidth()
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(4.dp),
                horizontalArrangement = Arrangement.spacedBy(4.dp)
            ) {
                AgentSubTab.entries.forEach { tab ->
                    val selected = selectedSubTab == tab
                    val icon = when (tab) {
                        AgentSubTab.CHAT -> Icons.Rounded.Chat
                        AgentSubTab.VOICE -> Icons.Rounded.GraphicEq
                        AgentSubTab.TASKS -> Icons.Rounded.TaskAlt
                    }
                    val badge = when {
                        tab == AgentSubTab.VOICE && isVoiceLive -> "LIVE"
                        tab == AgentSubTab.TASKS && state.tasks.isNotEmpty() -> state.tasks.size.toString()
                        else -> null
                    }
                    Box(
                        modifier = Modifier
                            .weight(1f)
                            .clip(RoundedCornerShape(10.dp))
                            .background(if (selected) GgdOrange else Color.Transparent)
                            .clickable { onSelectSubTab(tab) }
                            .padding(vertical = 9.dp, horizontal = 8.dp),
                        contentAlignment = Alignment.Center
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(5.dp)
                        ) {
                            Icon(
                                imageVector = icon,
                                contentDescription = tab.label,
                                tint = if (selected) Color.White else GgdTextMuted,
                                modifier = Modifier.size(16.dp)
                            )
                            Text(
                                text = tab.label,
                                style = MaterialTheme.typography.labelLarge,
                                fontWeight = FontWeight.Bold,
                                color = if (selected) Color.White else GgdTextMuted
                            )
                            if (badge != null) {
                                Box(
                                    modifier = Modifier
                                        .clip(RoundedCornerShape(6.dp))
                                        .background(
                                            if (selected) Color.Black.copy(alpha = 0.25f)
                                            else if (badge == "LIVE") GgdSuccess.copy(alpha = 0.2f)
                                            else GgdSurfaceVariant
                                        )
                                        .padding(horizontal = 5.dp, vertical = 1.dp)
                                ) {
                                    Text(
                                        text = badge,
                                        style = MaterialTheme.typography.labelSmall,
                                        fontWeight = FontWeight.Bold,
                                        color = if (selected) Color.White else if (badge == "LIVE") GgdSuccess else GgdOrange
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }

        // Real-time Interactive Verification Banner (visible on any sub-tab)
        val pendingVerification = state.pendingVerification
        if (pendingVerification != null) {
            VerificationPromptCard(
                verification = pendingVerification,
                onRespond = onRespondVerification
            )
        }

        // Sub-tab Content
        when (selectedSubTab) {
            AgentSubTab.CHAT -> AgentChatSection(
                state = state,
                isOnline = isOnline,
                onSendChat = onSendChat,
                onControlTask = onControlTask,
                onTagScreen = onTagScreen,
                onClearTags = onClearTags,
                onVisionScan = onVisionScan,
                onEmergencyStop = onEmergencyStop,
                modifier = Modifier.weight(1f)
            )

            AgentSubTab.VOICE -> AgentLiveVoiceSection(
                state = state,
                onStart = onStartLiveVoice,
                onStop = onStopLiveVoice,
                onToggleMute = onToggleVoiceMute,
                onToggleSpeaker = onToggleVoiceSpeaker,
                onSelectVoice = onSelectVoiceName,
                onEmergencyStop = onEmergencyStop,
                modifier = Modifier.weight(1f)
            )

            AgentSubTab.TASKS -> AgentTasksSection(
                state = state,
                isOnline = isOnline,
                onCreateTask = onCreateTask,
                onControlTask = onControlTask,
                onVisionScan = onVisionScan,
                onTagScreen = onTagScreen,
                onClearTags = onClearTags,
                onEmergencyStop = onEmergencyStop,
                modifier = Modifier.weight(1f)
            )
        }
    }
}

@Composable
private fun VerificationPromptCard(
    verification: PendingAndroidVerification,
    onRespond: (verificationId: String, approved: Boolean, reply: String) -> Unit
) {
    var customReply by remember(verification.id) { mutableStateOf("") }
    Card(
        colors = CardDefaults.cardColors(containerColor = GgdSurface),
        border = BorderStroke(1.5.dp, GgdWarning),
        shape = RoundedCornerShape(14.dp),
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(
            modifier = Modifier.padding(12.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                Icon(Icons.Rounded.VerifiedUser, contentDescription = null, tint = GgdWarning, modifier = Modifier.size(18.dp))
                Text(
                    text = "Vixora Needs Your Verification",
                    style = MaterialTheme.typography.labelLarge,
                    fontWeight = FontWeight.Bold,
                    color = GgdWarning
                )
            }
            Text(
                text = verification.question,
                style = MaterialTheme.typography.bodyMedium,
                fontWeight = FontWeight.SemiBold,
                color = Color.White
            )
            val contextText = verification.context
            if (!contextText.isNullOrBlank()) {
                Text(
                    text = contextText,
                    style = MaterialTheme.typography.bodySmall,
                    color = GgdTextMuted
                )
            }
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                verification.options.forEachIndexed { idx, option ->
                    val isCancel = option.contains("cancel", ignoreCase = true) ||
                        option.contains("deny", ignoreCase = true) ||
                        option.contains("stop", ignoreCase = true) ||
                        option.contains("no", ignoreCase = true)
                    if (idx == 0 && !isCancel) {
                        Button(
                            onClick = { onRespond(verification.id, true, option) },
                            colors = ButtonDefaults.buttonColors(containerColor = GgdOrange)
                        ) {
                            Text(option, fontWeight = FontWeight.Bold)
                        }
                    } else {
                        OutlinedButton(
                            onClick = { onRespond(verification.id, !isCancel, option) },
                            border = BorderStroke(1.dp, if (isCancel) GgdDanger else GgdBorder)
                        ) {
                            Text(option, color = if (isCancel) GgdDanger else Color.White)
                        }
                    }
                }
            }
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                OutlinedTextField(
                    value = customReply,
                    onValueChange = { customReply = it.take(300) },
                    placeholder = { Text("Or type your reply...") },
                    singleLine = true,
                    modifier = Modifier.weight(1f)
                )
                IconButton(
                    onClick = {
                        if (customReply.trim().isNotEmpty()) {
                            onRespond(verification.id, true, customReply.trim())
                            customReply = ""
                        }
                    },
                    enabled = customReply.trim().isNotEmpty()
                ) {
                    Icon(Icons.Rounded.Send, contentDescription = "Send reply", tint = GgdOrange)
                }
            }
        }
    }
}

@Composable
private fun QuickActionStrip(
    isOnline: Boolean,
    isVisionRunning: Boolean,
    emergencyStopActive: Boolean,
    onTagScreen: () -> Unit,
    onClearTags: () -> Unit,
    onVisionScan: () -> Unit,
    onEmergencyStop: () -> Unit
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .horizontalScroll(rememberScrollState()),
        horizontalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        OutlinedButton(
            onClick = onTagScreen,
            border = BorderStroke(1.dp, GgdOrange)
        ) {
            Icon(Icons.Rounded.Tag, contentDescription = null, tint = GgdOrange, modifier = Modifier.size(15.dp))
            Spacer(Modifier.size(4.dp))
            Text("Tag", color = GgdOrange)
        }
        OutlinedButton(
            onClick = onClearTags,
            border = BorderStroke(1.dp, GgdBorder)
        ) {
            Icon(Icons.Rounded.ClearAll, contentDescription = null, modifier = Modifier.size(15.dp))
            Spacer(Modifier.size(4.dp))
            Text("Clear")
        }
        OutlinedButton(
            onClick = onVisionScan,
            enabled = isOnline && !isVisionRunning,
            border = BorderStroke(1.dp, GgdSuccess)
        ) {
            if (isVisionRunning) {
                CircularProgressIndicator(strokeWidth = 2.dp, modifier = Modifier.size(13.dp), color = GgdSuccess)
            } else {
                Icon(Icons.Rounded.Visibility, contentDescription = null, tint = GgdSuccess, modifier = Modifier.size(15.dp))
            }
            Spacer(Modifier.size(4.dp))
            Text("Vision", color = GgdSuccess)
        }
        OutlinedButton(
            onClick = onEmergencyStop,
            border = BorderStroke(1.dp, GgdDanger)
        ) {
            Icon(Icons.Rounded.Stop, contentDescription = null, tint = GgdDanger, modifier = Modifier.size(15.dp))
            Spacer(Modifier.size(4.dp))
            Text(if (emergencyStopActive) "Stopped" else "Stop", color = GgdDanger)
        }
    }
}

@Composable
private fun AgentChatSection(
    state: BridgeUiState,
    isOnline: Boolean,
    onSendChat: (String) -> Unit,
    onControlTask: (taskId: String, action: String) -> Unit,
    onTagScreen: () -> Unit,
    onClearTags: () -> Unit,
    onVisionScan: () -> Unit,
    onEmergencyStop: () -> Unit,
    modifier: Modifier = Modifier
) {
    var input by remember { mutableStateOf("") }
    val listState = rememberLazyListState()
    val activeTask = state.tasks.firstOrNull {
        it.status == "running" || it.status == "paused" || it.status == "awaiting_verification"
    }

    LaunchedEffect(state.chatMessages.size) {
        if (state.chatMessages.isNotEmpty()) {
            listState.animateScrollToItem(state.chatMessages.lastIndex)
        }
    }

    Column(
        modifier = modifier.fillMaxWidth(),
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        QuickActionStrip(
            isOnline = isOnline,
            isVisionRunning = state.isVisionRunning,
            emergencyStopActive = state.emergencyStopActive,
            onTagScreen = onTagScreen,
            onClearTags = onClearTags,
            onVisionScan = onVisionScan,
            onEmergencyStop = onEmergencyStop
        )

        if (activeTask != null) {
            val totalSteps = activeTask.maxSteps.coerceAtLeast(1)
            val progress = (activeTask.steps.size.toFloat() / totalSteps.toFloat()).coerceIn(0f, 1f)
            val isPaused = activeTask.status == "paused"
            Surface(
                color = GgdSurface,
                border = BorderStroke(1.dp, if (isPaused) GgdWarning else GgdOrange.copy(alpha = 0.7f)),
                shape = RoundedCornerShape(12.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(
                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = "Step ${activeTask.steps.size} / $totalSteps • ${activeTask.status.replace('_', ' ').uppercase()}",
                                style = MaterialTheme.typography.labelSmall,
                                fontWeight = FontWeight.Bold,
                                color = if (isPaused) GgdWarning else GgdOrange
                            )
                            Text(
                                text = activeTask.lastSummary.ifBlank { activeTask.goal },
                                style = MaterialTheme.typography.bodySmall,
                                color = Color.White,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                        IconButton(
                            onClick = { onControlTask(activeTask.id, if (isPaused) "resume" else "pause") },
                            modifier = Modifier.size(34.dp)
                        ) {
                            Icon(
                                imageVector = if (isPaused) Icons.Rounded.PlayArrow else Icons.Rounded.Pause,
                                contentDescription = if (isPaused) "Resume task" else "Pause task",
                                tint = if (isPaused) GgdSuccess else GgdWarning,
                                modifier = Modifier.size(18.dp)
                            )
                        }
                        IconButton(
                            onClick = { onControlTask(activeTask.id, "stop") },
                            modifier = Modifier.size(34.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.Stop,
                                contentDescription = "Stop task",
                                tint = GgdDanger,
                                modifier = Modifier.size(18.dp)
                            )
                        }
                    }
                    LinearProgressIndicator(
                        progress = { progress },
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(4.dp)
                            .clip(RoundedCornerShape(4.dp)),
                        color = if (isPaused) GgdWarning else GgdOrange,
                        trackColor = GgdSurfaceVariant
                    )
                }
            }
        }

        if (state.chatMessages.isEmpty()) {
            Box(
                modifier = Modifier
                    .weight(1f)
                    .fillMaxWidth(),
                contentAlignment = Alignment.Center
            ) {
                Card(
                    colors = CardDefaults.cardColors(containerColor = GgdSurface),
                    border = BorderStroke(1.dp, GgdBorder),
                    shape = RoundedCornerShape(16.dp),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(
                        modifier = Modifier.padding(18.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Icon(Icons.Rounded.AutoAwesome, contentDescription = null, tint = GgdOrange, modifier = Modifier.size(20.dp))
                            Text("Hi! Chat with Vixora", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                        }
                        Text(
                            text = "Ask Vixora anything or tell it to control your phone in real time. Sensitive actions pause for your approval.",
                            style = MaterialTheme.typography.bodySmall,
                            color = GgdTextMuted
                        )
                        val starters = listOf(
                            "What is on my screen right now?",
                            "Search YouTube & summarize top 5 videos",
                            "Open Gmail & write a draft to test@example.com (don't send)",
                            "Tag all buttons on my screen"
                        )
                        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            starters.forEach { prompt ->
                                OutlinedButton(
                                    onClick = { onSendChat(prompt) },
                                    enabled = isOnline,
                                    border = BorderStroke(1.dp, GgdOrange.copy(alpha = 0.5f)),
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    Text(
                                        text = prompt,
                                        color = if (isOnline) GgdOrange else GgdTextMuted,
                                        maxLines = 2,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                }
                            }
                        }
                    }
                }
            }
        } else {
            LazyColumn(
                state = listState,
                modifier = Modifier
                    .weight(1f)
                    .fillMaxWidth(),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                items(state.chatMessages, key = { it.id }) { msg ->
                    ChatBubble(message = msg)
                }
            }
        }

        if (state.chatBusy) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                modifier = Modifier.padding(horizontal = 4.dp)
            ) {
                CircularProgressIndicator(strokeWidth = 2.dp, color = GgdOrange, modifier = Modifier.size(14.dp))
                Text(
                    text = state.chatStatusText.ifBlank { "Vixora is thinking & acting..." },
                    style = MaterialTheme.typography.labelMedium,
                    color = GgdOrange
                )
            }
        }

        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            OutlinedTextField(
                value = input,
                onValueChange = { input = it.take(1500) },
                placeholder = { Text(if (isOnline) "Say hi or tell Vixora what to do..." else "Connect phone to chat...") },
                maxLines = 3,
                modifier = Modifier.weight(1f)
            )
            Button(
                onClick = {
                    val text = input.trim()
                    if (text.isNotEmpty()) {
                        onSendChat(text)
                        input = ""
                    }
                },
                enabled = isOnline && input.trim().isNotEmpty(),
                colors = ButtonDefaults.buttonColors(containerColor = GgdOrange),
                shape = CircleShape,
                modifier = Modifier.size(50.dp)
            ) {
                Icon(Icons.Rounded.Send, contentDescription = "Send message", tint = Color.White, modifier = Modifier.size(20.dp))
            }
        }
    }
}

@Composable
private fun ChatBubble(message: AndroidChatMessage) {
    val isUser = message.role == "user"
    val isSystem = message.role == "system"
    val align = when {
        isUser -> Alignment.End
        isSystem -> Alignment.CenterHorizontally
        else -> Alignment.Start
    }
    val bubbleColor = when {
        isUser -> GgdOrange.copy(alpha = 0.22f)
        isSystem -> GgdSurfaceVariant
        else -> GgdSurface
    }
    val borderColor = when {
        isUser -> GgdOrange.copy(alpha = 0.55f)
        isSystem -> GgdBorder
        else -> GgdBorder
    }

    Column(
        modifier = Modifier.fillMaxWidth(),
        horizontalAlignment = align
    ) {
        Surface(
            color = bubbleColor,
            border = BorderStroke(1.dp, borderColor),
            shape = RoundedCornerShape(
                topStart = 14.dp,
                topEnd = 14.dp,
                bottomStart = if (isUser) 14.dp else 4.dp,
                bottomEnd = if (isUser) 4.dp else 14.dp
            ),
            modifier = Modifier.widthIn(max = 310.dp)
        ) {
            Column(
                modifier = Modifier.padding(horizontal = 12.dp, vertical = 9.dp),
                verticalArrangement = Arrangement.spacedBy(4.dp)
            ) {
                val badge = message.actionBadge
                if (!badge.isNullOrBlank() || message.channel == "voice") {
                    Row(
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        if (message.channel == "voice") {
                            Box(
                                modifier = Modifier
                                    .clip(RoundedCornerShape(6.dp))
                                    .background(GgdSuccess.copy(alpha = 0.16f))
                                    .padding(horizontal = 6.dp, vertical = 2.dp)
                            ) {
                                Text("VOICE", style = MaterialTheme.typography.labelSmall, color = GgdSuccess, fontWeight = FontWeight.Bold)
                            }
                        }
                        if (!badge.isNullOrBlank()) {
                            Box(
                                modifier = Modifier
                                    .clip(RoundedCornerShape(6.dp))
                                    .background(GgdOrange.copy(alpha = 0.18f))
                                    .padding(horizontal = 6.dp, vertical = 2.dp)
                            ) {
                                Text(badge, style = MaterialTheme.typography.labelSmall, color = GgdOrange, fontWeight = FontWeight.Bold)
                            }
                        }
                    }
                }
                Text(
                    text = message.text,
                    style = MaterialTheme.typography.bodyMedium,
                    color = if (isSystem) GgdTextMuted else Color.White
                )
            }
        }
    }
}

@Composable
private fun AgentLiveVoiceSection(
    state: BridgeUiState,
    onStart: () -> Unit,
    onStop: () -> Unit,
    onToggleMute: () -> Unit,
    onToggleSpeaker: () -> Unit,
    onSelectVoice: (String) -> Unit,
    onEmergencyStop: () -> Unit,
    modifier: Modifier = Modifier
) {
    val voice = state.liveVoice
    val isLive = voice.status == LiveVoiceStatus.LIVE
    val isConnecting = voice.status == LiveVoiceStatus.CONNECTING
    val isActive = isLive || isConnecting

    val infiniteTransition = rememberInfiniteTransition(label = "voicePulse")
    val pulseScale by infiniteTransition.animateFloat(
        initialValue = 1f,
        targetValue = if (voice.isAssistantSpeaking) 1.18f else if (isLive) 1.07f else 1f,
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = if (voice.isAssistantSpeaking) 450 else 1100),
            repeatMode = RepeatMode.Reverse
        ),
        label = "pulseScale"
    )

    val orbColor = when {
        voice.status == LiveVoiceStatus.ERROR -> GgdDanger
        isLive && voice.isAssistantSpeaking -> GgdOrange
        isLive -> GgdSuccess
        isConnecting -> GgdWarning
        else -> GgdOrange
    }

    Column(
        modifier = modifier
            .fillMaxWidth()
            .verticalScroll(rememberScrollState()),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        Spacer(Modifier.height(6.dp))

        // Live Voice Orb
        Box(
            contentAlignment = Alignment.Center,
            modifier = Modifier.size(164.dp)
        ) {
            Box(
                modifier = Modifier
                    .size(152.dp)
                    .scale(if (isActive) pulseScale else 1f)
                    .clip(CircleShape)
                    .background(orbColor.copy(alpha = if (isActive) 0.22f else 0.10f))
            )
            Box(
                modifier = Modifier
                    .size(110.dp)
                    .clip(CircleShape)
                    .background(orbColor.copy(alpha = if (isActive) 0.88f else 0.28f))
                    .clickable { if (isActive) onStop() else onStart() },
                contentAlignment = Alignment.Center
            ) {
                if (isConnecting) {
                    CircularProgressIndicator(color = Color.White, strokeWidth = 3.dp, modifier = Modifier.size(34.dp))
                } else {
                    Icon(
                        imageVector = if (isLive) Icons.Rounded.GraphicEq else Icons.Rounded.Mic,
                        contentDescription = "Live Voice",
                        tint = Color.White,
                        modifier = Modifier.size(44.dp)
                    )
                }
            }
        }

        Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(
                text = when (voice.status) {
                    LiveVoiceStatus.IDLE -> "Vixora Live Voice"
                    LiveVoiceStatus.CONNECTING -> "Connecting to Live Voice..."
                    LiveVoiceStatus.LIVE -> if (voice.isAssistantSpeaking) "Vixora is speaking..." else "Listening live..."
                    LiveVoiceStatus.ERROR -> "Voice connection issue"
                },
                style = MaterialTheme.typography.titleLarge,
                fontWeight = FontWeight.Bold,
                color = when (voice.status) {
                    LiveVoiceStatus.LIVE -> if (voice.isAssistantSpeaking) GgdOrange else GgdSuccess
                    LiveVoiceStatus.ERROR -> GgdDanger
                    LiveVoiceStatus.CONNECTING -> GgdWarning
                    else -> Color.White
                }
            )
            Text(
                text = when (voice.status) {
                    LiveVoiceStatus.LIVE -> "Speak naturally — Vixora hears you and controls your phone in real time."
                    else -> "Connects directly to Vixora's live voice engine with full phone & tool control."
                },
                style = MaterialTheme.typography.bodySmall,
                color = GgdTextMuted
            )
        }

        val voiceError = voice.lastError
        if (!voiceError.isNullOrBlank()) {
            Card(
                colors = CardDefaults.cardColors(containerColor = GgdSurface),
                border = BorderStroke(1.dp, GgdDanger.copy(alpha = 0.6f)),
                shape = RoundedCornerShape(12.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                Text(
                    text = voiceError,
                    style = MaterialTheme.typography.bodySmall,
                    color = GgdDanger,
                    modifier = Modifier.padding(12.dp)
                )
            }
        }

        // Call Controls
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(10.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            if (!isActive) {
                Button(
                    onClick = onStart,
                    enabled = state.isPaired && !state.emergencyStopActive,
                    colors = ButtonDefaults.buttonColors(containerColor = GgdOrange),
                    modifier = Modifier.weight(1f)
                ) {
                    Icon(Icons.Rounded.Mic, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.size(6.dp))
                    Text(if (state.isPaired) "Start Live Voice" else "Pair Phone First", fontWeight = FontWeight.Bold)
                }
            } else {
                OutlinedButton(
                    onClick = onToggleMute,
                    border = BorderStroke(1.dp, if (voice.isMuted) GgdWarning else GgdBorder),
                    modifier = Modifier.weight(1f)
                ) {
                    Icon(
                        if (voice.isMuted) Icons.Rounded.MicOff else Icons.Rounded.Mic,
                        contentDescription = "Mute",
                        tint = if (voice.isMuted) GgdWarning else Color.White,
                        modifier = Modifier.size(18.dp)
                    )
                    Spacer(Modifier.size(4.dp))
                    Text(if (voice.isMuted) "Muted" else "Mute", color = if (voice.isMuted) GgdWarning else Color.White)
                }
                OutlinedButton(
                    onClick = onToggleSpeaker,
                    border = BorderStroke(1.dp, if (voice.speakerOn) GgdOrange else GgdBorder),
                    modifier = Modifier.weight(1f)
                ) {
                    Icon(
                        if (voice.speakerOn) Icons.Rounded.VolumeUp else Icons.Rounded.VolumeOff,
                        contentDescription = "Speaker",
                        tint = if (voice.speakerOn) GgdOrange else GgdTextMuted,
                        modifier = Modifier.size(18.dp)
                    )
                    Spacer(Modifier.size(4.dp))
                    Text("Speaker", color = if (voice.speakerOn) GgdOrange else GgdTextMuted)
                }
                Button(
                    onClick = onStop,
                    colors = ButtonDefaults.buttonColors(containerColor = GgdDanger)
                ) {
                    Icon(Icons.Rounded.CallEnd, contentDescription = "End call", modifier = Modifier.size(18.dp))
                }
            }
        }

        if (isActive) {
            OutlinedButton(
                onClick = onEmergencyStop,
                border = BorderStroke(1.dp, GgdDanger),
                modifier = Modifier.fillMaxWidth()
            ) {
                Icon(Icons.Rounded.Stop, contentDescription = null, tint = GgdDanger, modifier = Modifier.size(16.dp))
                Spacer(Modifier.size(4.dp))
                Text("Emergency STOP (ends voice & actions)", color = GgdDanger)
            }
        }

        // Voice Preset Selector (when idle)
        if (!isActive) {
            Column(modifier = Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text("Voice Persona", style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.Bold)
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    VOICE_PRESETS.forEach { preset ->
                        val chosen = voice.voiceName.equals(preset, ignoreCase = true)
                        OutlinedButton(
                            onClick = { onSelectVoice(preset) },
                            border = BorderStroke(1.dp, if (chosen) GgdOrange else GgdBorder)
                        ) {
                            Text(
                                text = preset,
                                color = if (chosen) GgdOrange else GgdTextMuted,
                                fontWeight = if (chosen) FontWeight.Bold else FontWeight.Normal
                            )
                        }
                    }
                }
            }
        }

        // Live Transcripts
        if (voice.userTranscript.isNotBlank() || voice.assistantTranscript.isNotBlank()) {
            Card(
                colors = CardDefaults.cardColors(containerColor = GgdSurface),
                border = BorderStroke(1.dp, GgdBorder),
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Live Transcript", style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.Bold)
                    if (voice.userTranscript.isNotBlank()) {
                        Text("You: ${voice.userTranscript}", style = MaterialTheme.typography.bodySmall, color = GgdTextMuted)
                    }
                    if (voice.assistantTranscript.isNotBlank()) {
                        Text("Vixora: ${voice.assistantTranscript}", style = MaterialTheme.typography.bodySmall, color = Color.White)
                    }
                }
            }
        }

        // Live Tool Events
        if (voice.toolEvents.isNotEmpty()) {
            Card(
                colors = CardDefaults.cardColors(containerColor = GgdSurface),
                border = BorderStroke(1.dp, GgdOrange.copy(alpha = 0.45f)),
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text("Real-Time Actions", style = MaterialTheme.typography.labelLarge, color = GgdOrange, fontWeight = FontWeight.Bold)
                    voice.toolEvents.take(6).forEach { evt ->
                        val color = when (evt.status) {
                            "error" -> GgdDanger
                            "ok" -> GgdSuccess
                            else -> GgdWarning
                        }
                        Text(
                            text = "[${evt.name}] ${evt.summary}",
                            style = MaterialTheme.typography.bodySmall,
                            color = color
                        )
                    }
                }
            }
        }

        Spacer(Modifier.height(8.dp))
    }
}

@Composable
private fun AgentTasksSection(
    state: BridgeUiState,
    isOnline: Boolean,
    onCreateTask: (goal: String, delayMinutes: Int?) -> Unit,
    onControlTask: (taskId: String, action: String) -> Unit,
    onVisionScan: () -> Unit,
    onTagScreen: () -> Unit,
    onClearTags: () -> Unit,
    onEmergencyStop: () -> Unit,
    modifier: Modifier = Modifier
) {
    var goalInput by remember { mutableStateOf("") }
    var selectedDelayMinutes by remember { mutableStateOf<Int?>(null) }

    LazyColumn(
        modifier = modifier.fillMaxWidth(),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            QuickActionStrip(
                isOnline = isOnline,
                isVisionRunning = state.isVisionRunning,
                emergencyStopActive = state.emergencyStopActive,
                onTagScreen = onTagScreen,
                onClearTags = onClearTags,
                onVisionScan = onVisionScan,
                onEmergencyStop = onEmergencyStop
            )
        }

        // Task Composer (real-time by default; optional explicit schedule)
        item {
            Card(
                colors = CardDefaults.cardColors(containerColor = GgdSurface),
                border = BorderStroke(1.dp, GgdOrange.copy(alpha = 0.45f)),
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(
                    modifier = Modifier.padding(14.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        Icon(Icons.Rounded.AutoAwesome, contentDescription = null, tint = GgdOrange, modifier = Modifier.size(18.dp))
                        Text("Run Real-Time Task", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                    }
                    OutlinedTextField(
                        value = goalInput,
                        onValueChange = { goalInput = it.take(400) },
                        placeholder = { Text("Tell Vixora what to do right now on your phone...") },
                        minLines = 2,
                        maxLines = 4,
                        modifier = Modifier.fillMaxWidth()
                    )
                    // Starter goal chips (matching Chrome Extension)
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        listOf(
                            "Draft email (don't send)" to "Open Gmail & write a draft to test@example.com (don't send)",
                            "YouTube top 5" to "Search YouTube & summarize top 5 videos",
                            "Inspect screen" to "Inspect the current screen and summarize what is visible"
                        ).forEach { (chipLabel, chipGoal) ->
                            OutlinedButton(
                                onClick = { goalInput = chipGoal },
                                border = BorderStroke(1.dp, GgdBorder)
                            ) {
                                Text(chipLabel, style = MaterialTheme.typography.labelSmall, color = GgdTextMuted)
                            }
                        }
                    }
                    // Timing selector — defaults to NOW (real-time)
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Icon(Icons.Rounded.Schedule, contentDescription = null, tint = GgdTextMuted, modifier = Modifier.size(15.dp))
                        listOf(
                            null to "Now",
                            15 to "+15m",
                            30 to "+30m",
                            60 to "+1h"
                        ).forEach { (mins, label) ->
                            val selected = selectedDelayMinutes == mins
                            OutlinedButton(
                                onClick = { selectedDelayMinutes = mins },
                                border = BorderStroke(1.dp, if (selected) GgdOrange else GgdBorder)
                            ) {
                                Text(
                                    text = label,
                                    color = if (selected) GgdOrange else GgdTextMuted,
                                    fontWeight = if (selected) FontWeight.Bold else FontWeight.Normal
                                )
                            }
                        }
                    }
                    Button(
                        onClick = {
                            onCreateTask(goalInput.trim(), selectedDelayMinutes)
                            goalInput = ""
                            selectedDelayMinutes = null
                        },
                        enabled = isOnline && goalInput.trim().isNotEmpty(),
                        colors = ButtonDefaults.buttonColors(containerColor = GgdOrange),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Icon(
                            if (selectedDelayMinutes == null) Icons.Rounded.PlayArrow else Icons.Rounded.Schedule,
                            contentDescription = null,
                            modifier = Modifier.size(18.dp)
                        )
                        Spacer(Modifier.size(6.dp))
                        Text(
                            text = when {
                                !isOnline -> "Connect Phone to Run"
                                selectedDelayMinutes != null -> "Schedule in ${selectedDelayMinutes}m"
                                else -> "Run Now (Real-Time)"
                            },
                            fontWeight = FontWeight.Bold
                        )
                    }
                }
            }
        }

        // Vision Summary Card
        val visionSummary = state.lastVisionSummary
        if (!visionSummary.isNullOrBlank()) {
            item {
                val clipboardManager = LocalClipboardManager.current
                var copied by remember(visionSummary) { mutableStateOf(false) }
                Card(
                    colors = CardDefaults.cardColors(containerColor = GgdSurface),
                    border = BorderStroke(1.dp, GgdSuccess.copy(alpha = 0.45f)),
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(
                        modifier = Modifier.padding(14.dp),
                        verticalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                Icon(Icons.Rounded.Visibility, contentDescription = null, tint = GgdSuccess, modifier = Modifier.size(16.dp))
                                Text("Latest Vision Analysis", style = MaterialTheme.typography.labelLarge, color = GgdSuccess, fontWeight = FontWeight.Bold)
                            }
                            IconButton(
                                onClick = {
                                    clipboardManager.setText(AnnotatedString(visionSummary))
                                    copied = true
                                },
                                modifier = Modifier.size(28.dp)
                            ) {
                                Icon(
                                    imageVector = if (copied) Icons.Rounded.Check else Icons.Rounded.ContentCopy,
                                    contentDescription = if (copied) "Copied" else "Copy summary",
                                    tint = if (copied) GgdSuccess else GgdTextMuted,
                                    modifier = Modifier.size(15.dp)
                                )
                            }
                        }
                        Text(
                            text = visionSummary,
                            style = MaterialTheme.typography.bodySmall,
                            color = Color.White
                        )
                    }
                }
            }
        }

        item {
            Text(
                text = "Tasks (${state.tasks.size})",
                style = MaterialTheme.typography.titleSmall,
                fontWeight = FontWeight.Bold
            )
        }

        if (state.tasks.isEmpty()) {
            item {
                Card(
                    colors = CardDefaults.cardColors(containerColor = GgdSurface),
                    border = BorderStroke(1.dp, GgdBorder),
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(
                        modifier = Modifier.padding(18.dp),
                        verticalArrangement = Arrangement.spacedBy(4.dp)
                    ) {
                        Text("No device tasks yet", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                        Text(
                            text = "Start a real-time task above, or ask Vixora in Chat or Live Voice to do something right now.",
                            style = MaterialTheme.typography.bodySmall,
                            color = GgdTextMuted
                        )
                    }
                }
            }
        } else {
            items(state.tasks, key = { it.id }) { task ->
                TaskItemCard(task = task, onControl = onControlTask)
            }
        }

        item { Spacer(Modifier.height(8.dp)) }
    }
}

@Composable
private fun TaskItemCard(
    task: AndroidTaskItem,
    onControl: (taskId: String, action: String) -> Unit
) {
    val statusColor = when (task.status.lowercase()) {
        "running" -> GgdOrange
        "awaiting_verification" -> GgdWarning
        "scheduled" -> Color(0xFF60A5FA)
        "completed" -> GgdSuccess
        "paused" -> GgdWarning
        "failed", "stopped" -> GgdDanger
        else -> GgdTextMuted
    }

    Card(
        colors = CardDefaults.cardColors(containerColor = GgdSurface),
        border = BorderStroke(
            1.dp,
            when (task.status) {
                "running" -> GgdOrange.copy(alpha = 0.6f)
                "awaiting_verification" -> GgdWarning.copy(alpha = 0.7f)
                else -> GgdBorder
            }
        ),
        shape = RoundedCornerShape(14.dp),
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(
            modifier = Modifier.padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.Top
            ) {
                Text(
                    text = task.goal,
                    style = MaterialTheme.typography.bodyMedium,
                    fontWeight = FontWeight.Bold,
                    modifier = Modifier.weight(1f).padding(end = 8.dp)
                )
                Box(
                    modifier = Modifier
                        .clip(RoundedCornerShape(6.dp))
                        .background(statusColor.copy(alpha = 0.16f))
                        .padding(horizontal = 8.dp, vertical = 3.dp)
                ) {
                    Text(
                        text = task.status.replace('_', ' ').uppercase(),
                        style = MaterialTheme.typography.labelSmall,
                        color = statusColor,
                        fontWeight = FontWeight.Bold
                    )
                }
            }

            val scheduledFor = task.scheduledFor
            if (!scheduledFor.isNullOrBlank() && task.status == "scheduled") {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    Icon(Icons.Rounded.Schedule, contentDescription = null, tint = Color(0xFF60A5FA), modifier = Modifier.size(14.dp))
                    Text(
                        text = "Scheduled for: $scheduledFor",
                        style = MaterialTheme.typography.labelSmall,
                        color = Color(0xFF60A5FA)
                    )
                }
            }

            val clipboardManager = LocalClipboardManager.current
            var summaryCopied by remember(task.id, task.lastSummary) { mutableStateOf(false) }
            val totalSteps = task.maxSteps.coerceAtLeast(1)
            val isActive = task.status == "running" || task.status == "paused" || task.status == "awaiting_verification"

            if (isActive || (task.status == "completed" && task.steps.isNotEmpty())) {
                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = "Step ${task.steps.size} / $totalSteps",
                            style = MaterialTheme.typography.labelSmall,
                            color = statusColor,
                            fontWeight = FontWeight.SemiBold
                        )
                        if (isActive) {
                            Text(
                                text = "${((task.steps.size.toFloat() / totalSteps) * 100).toInt().coerceIn(0, 100)}%",
                                style = MaterialTheme.typography.labelSmall,
                                color = GgdTextMuted
                            )
                        }
                    }
                    LinearProgressIndicator(
                        progress = { (task.steps.size.toFloat() / totalSteps).coerceIn(0f, 1f) },
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(5.dp)
                            .clip(RoundedCornerShape(4.dp)),
                        color = statusColor,
                        trackColor = GgdSurfaceVariant
                    )
                }
            }

            if (task.lastSummary.isNotBlank()) {
                Text(
                    text = task.lastSummary,
                    style = MaterialTheme.typography.bodySmall,
                    color = GgdTextMuted
                )
            }

            val taskError = task.error
            if (!taskError.isNullOrBlank()) {
                Text(
                    text = taskError,
                    style = MaterialTheme.typography.bodySmall,
                    color = GgdDanger
                )
            }

            if (task.steps.isNotEmpty()) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(10.dp))
                        .background(GgdSurfaceVariant)
                        .padding(10.dp),
                    verticalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    task.steps.takeLast(5).forEach { step ->
                        Text(
                            text = "${step.index}. [${step.action}] ${step.summary}",
                            style = MaterialTheme.typography.labelSmall,
                            color = when (step.status) {
                                "error" -> GgdDanger
                                "blocked" -> GgdWarning
                                else -> Color.White
                            }
                        )
                    }
                }
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                if (task.status == "running" || task.status == "awaiting_verification") {
                    OutlinedButton(
                        onClick = { onControl(task.id, "pause") },
                        border = BorderStroke(1.dp, GgdWarning)
                    ) {
                        Icon(Icons.Rounded.Pause, contentDescription = null, tint = GgdWarning, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.size(4.dp))
                        Text("Pause", color = GgdWarning)
                    }
                    OutlinedButton(
                        onClick = { onControl(task.id, "stop") },
                        border = BorderStroke(1.dp, GgdDanger)
                    ) {
                        Icon(Icons.Rounded.Stop, contentDescription = null, tint = GgdDanger, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.size(4.dp))
                        Text("Stop", color = GgdDanger)
                    }
                } else if (task.status == "paused") {
                    OutlinedButton(
                        onClick = { onControl(task.id, "resume") },
                        border = BorderStroke(1.dp, GgdSuccess)
                    ) {
                        Icon(Icons.Rounded.PlayArrow, contentDescription = null, tint = GgdSuccess, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.size(4.dp))
                        Text("Resume", color = GgdSuccess)
                    }
                    OutlinedButton(
                        onClick = { onControl(task.id, "stop") },
                        border = BorderStroke(1.dp, GgdDanger)
                    ) {
                        Icon(Icons.Rounded.Stop, contentDescription = null, tint = GgdDanger, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.size(4.dp))
                        Text("Stop", color = GgdDanger)
                    }
                } else if (task.status != "completed") {
                    OutlinedButton(
                        onClick = { onControl(task.id, "resume") },
                        border = BorderStroke(1.dp, GgdSuccess)
                    ) {
                        Icon(Icons.Rounded.PlayArrow, contentDescription = null, tint = GgdSuccess, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.size(4.dp))
                        Text(if (task.status == "scheduled") "Run Now" else "Run", color = GgdSuccess)
                    }
                } else if (task.lastSummary.isNotBlank()) {
                    OutlinedButton(
                        onClick = {
                            clipboardManager.setText(AnnotatedString(task.lastSummary))
                            summaryCopied = true
                        },
                        border = BorderStroke(1.dp, if (summaryCopied) GgdSuccess else GgdBorder)
                    ) {
                        Icon(
                            imageVector = if (summaryCopied) Icons.Rounded.Check else Icons.Rounded.ContentCopy,
                            contentDescription = "Copy summary",
                            tint = if (summaryCopied) GgdSuccess else GgdTextMuted,
                            modifier = Modifier.size(15.dp)
                        )
                        Spacer(Modifier.size(4.dp))
                        Text(if (summaryCopied) "Copied" else "Copy", color = if (summaryCopied) GgdSuccess else Color.White)
                    }
                }
                Spacer(Modifier.weight(1f))
                IconButton(onClick = { onControl(task.id, "delete") }) {
                    Icon(Icons.Rounded.Delete, contentDescription = "Delete task", tint = GgdTextMuted)
                }
            }
        }
    }
}
