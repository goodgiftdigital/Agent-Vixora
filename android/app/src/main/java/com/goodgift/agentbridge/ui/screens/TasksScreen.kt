package com.goodgift.agentbridge.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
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
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.ClearAll
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.History
import androidx.compose.material.icons.rounded.Pause
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material.icons.rounded.Stop
import androidx.compose.material.icons.rounded.Tag
import androidx.compose.material.icons.rounded.Visibility
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.goodgift.agentbridge.model.AndroidTaskItem
import com.goodgift.agentbridge.model.BridgeUiState
import com.goodgift.agentbridge.model.ConnectionState
import com.goodgift.agentbridge.ui.theme.GgdBorder
import com.goodgift.agentbridge.ui.theme.GgdDanger
import com.goodgift.agentbridge.ui.theme.GgdOrange
import com.goodgift.agentbridge.ui.theme.GgdSuccess
import com.goodgift.agentbridge.ui.theme.GgdSurface
import com.goodgift.agentbridge.ui.theme.GgdSurfaceVariant
import com.goodgift.agentbridge.ui.theme.GgdTextMuted
import com.goodgift.agentbridge.ui.theme.GgdWarning

@Composable
fun TasksScreen(
    state: BridgeUiState,
    onCreateTask: (String) -> Unit,
    onControlTask: (taskId: String, action: String) -> Unit,
    onRefreshTasks: () -> Unit,
    onVisionScan: () -> Unit,
    onTagScreen: () -> Unit,
    onClearTags: () -> Unit,
    onEmergencyStop: () -> Unit,
    onOpenActivityLog: () -> Unit
) {
    var goalInput by remember { mutableStateOf("") }
    val isOnline = state.connectionState == ConnectionState.CONNECTED

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = "Vixora Agent & Tasks",
                        style = MaterialTheme.typography.headlineSmall,
                        fontWeight = FontWeight.Bold
                    )
                    Text(
                        text = "Create tasks, inspect with Vision, tag & edit screen elements.",
                        style = MaterialTheme.typography.bodySmall,
                        color = GgdTextMuted
                    )
                }
                IconButton(onClick = onOpenActivityLog) {
                    Icon(Icons.Rounded.History, contentDescription = "Activity log", tint = GgdTextMuted)
                }
                IconButton(onClick = onRefreshTasks) {
                    Icon(Icons.Rounded.Refresh, contentDescription = "Refresh tasks", tint = GgdOrange)
                }
            }
        }

        // Quick Screen & Vision Controls
        item {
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
                    Icon(Icons.Rounded.Tag, contentDescription = null, tint = GgdOrange, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.size(4.dp))
                    Text("Tag Screen", color = GgdOrange)
                }
                OutlinedButton(
                    onClick = onClearTags,
                    border = BorderStroke(1.dp, GgdBorder)
                ) {
                    Icon(Icons.Rounded.ClearAll, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.size(4.dp))
                    Text("Clear Tags")
                }
                OutlinedButton(
                    onClick = onVisionScan,
                    enabled = isOnline && !state.isVisionRunning,
                    border = BorderStroke(1.dp, GgdSuccess)
                ) {
                    if (state.isVisionRunning) {
                        CircularProgressIndicator(strokeWidth = 2.dp, modifier = Modifier.size(14.dp), color = GgdSuccess)
                    } else {
                        Icon(Icons.Rounded.Visibility, contentDescription = null, tint = GgdSuccess, modifier = Modifier.size(16.dp))
                    }
                    Spacer(Modifier.size(4.dp))
                    Text("Vision Scan", color = GgdSuccess)
                }
                OutlinedButton(
                    onClick = onEmergencyStop,
                    border = BorderStroke(1.dp, GgdDanger)
                ) {
                    Icon(Icons.Rounded.Stop, contentDescription = null, tint = GgdDanger, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.size(4.dp))
                    Text(if (state.emergencyStopActive) "Stopped" else "Stop", color = GgdDanger)
                }
            }
        }

        // Task Composer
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
                        Text("New Autonomous Task", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                    }
                    OutlinedTextField(
                        value = goalInput,
                        onValueChange = { goalInput = it.take(400) },
                        placeholder = { Text("Tell Vixora what to do on your phone...") },
                        minLines = 2,
                        maxLines = 4,
                        modifier = Modifier.fillMaxWidth()
                    )
                    Button(
                        onClick = {
                            onCreateTask(goalInput.trim())
                            goalInput = ""
                        },
                        enabled = isOnline && goalInput.trim().isNotEmpty(),
                        colors = ButtonDefaults.buttonColors(containerColor = GgdOrange),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Icon(Icons.Rounded.PlayArrow, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.size(6.dp))
                        Text(if (isOnline) "Create & Run Task" else "Connect Phone to Run", fontWeight = FontWeight.Bold)
                    }
                }
            }
        }

        // Vision Summary Card
        val visionSummary = state.lastVisionSummary
        if (!visionSummary.isNullOrBlank()) {
            item {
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
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            Icon(Icons.Rounded.Visibility, contentDescription = null, tint = GgdSuccess, modifier = Modifier.size(16.dp))
                            Text("Latest Vision Analysis", style = MaterialTheme.typography.labelLarge, color = GgdSuccess, fontWeight = FontWeight.Bold)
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

        // Task List Header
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
                            text = "Create a task above, or ask Vixora Voice/Chat to create and manage tasks on your phone.",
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
        "completed" -> GgdSuccess
        "paused" -> GgdWarning
        "failed", "stopped" -> GgdDanger
        else -> GgdTextMuted
    }

    Card(
        colors = CardDefaults.cardColors(containerColor = GgdSurface),
        border = BorderStroke(1.dp, if (task.status == "running") GgdOrange.copy(alpha = 0.6f) else GgdBorder),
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
                        text = task.status.uppercase(),
                        style = MaterialTheme.typography.labelSmall,
                        color = statusColor,
                        fontWeight = FontWeight.Bold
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
                    task.steps.takeLast(4).forEach { step ->
                        Text(
                            text = "${step.index}. [${step.action}] ${step.summary}",
                            style = MaterialTheme.typography.labelSmall,
                            color = if (step.status == "error") GgdDanger else Color.White
                        )
                    }
                }
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                if (task.status == "running") {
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
                } else if (task.status != "completed") {
                    OutlinedButton(
                        onClick = { onControl(task.id, "resume") },
                        border = BorderStroke(1.dp, GgdSuccess)
                    ) {
                        Icon(Icons.Rounded.PlayArrow, contentDescription = null, tint = GgdSuccess, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.size(4.dp))
                        Text("Run", color = GgdSuccess)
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
