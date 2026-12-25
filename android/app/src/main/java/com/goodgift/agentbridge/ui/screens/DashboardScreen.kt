package com.goodgift.agentbridge.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.BatteryChargingFull
import androidx.compose.material.icons.rounded.Chat
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.GraphicEq
import androidx.compose.material.icons.rounded.PhoneAndroid
import androidx.compose.material.icons.rounded.PowerSettingsNew
import androidx.compose.material.icons.rounded.StopCircle
import androidx.compose.material.icons.rounded.Warning
import androidx.compose.material.icons.rounded.Wifi
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.goodgift.agentbridge.model.BridgeUiState
import com.goodgift.agentbridge.model.ConnectionState
import com.goodgift.agentbridge.model.DEFAULT_VIXORA_AGENT_URL
import com.goodgift.agentbridge.ui.theme.GgdBorder
import com.goodgift.agentbridge.ui.theme.GgdDanger
import com.goodgift.agentbridge.ui.theme.GgdOrange
import com.goodgift.agentbridge.ui.theme.GgdSuccess
import com.goodgift.agentbridge.ui.theme.GgdSurface
import com.goodgift.agentbridge.ui.theme.GgdTextMuted
import com.goodgift.agentbridge.ui.theme.GgdWarning

@Composable
fun DashboardScreen(
    state: BridgeUiState,
    onConnect: () -> Unit,
    onDisconnect: () -> Unit,
    onToggleEmergencyStop: () -> Unit,
    onNavigateToPair: () -> Unit,
    onNavigateToPermissions: () -> Unit,
    onOpenSetupWizard: () -> Unit = {},
    onOpenChat: () -> Unit = {},
    onOpenVoice: () -> Unit = {}
) {
    val statusColor = when (state.connectionState) {
        ConnectionState.CONNECTED -> GgdSuccess
        ConnectionState.CONNECTING, ConnectionState.RECONNECTING -> GgdWarning
        ConnectionState.EMERGENCY_STOPPED, ConnectionState.AUTH_FAILED -> GgdDanger
        ConnectionState.DISCONNECTED -> GgdTextMuted
    }
    val statusTitle = when (state.connectionState) {
        ConnectionState.CONNECTED -> "Connected to Agent"
        ConnectionState.CONNECTING -> "Connecting..."
        ConnectionState.RECONNECTING -> "Reconnecting..."
        ConnectionState.AUTH_FAILED -> "Re-pairing Required"
        ConnectionState.EMERGENCY_STOPPED -> "Emergency Stop Active"
        ConnectionState.DISCONNECTED -> "Disconnected"
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        Column {
            Text(
                text = "GGD Mobile Bridge",
                style = MaterialTheme.typography.headlineSmall,
                fontWeight = FontWeight.Bold
            )
            Text(
                text = "Connected bridge for ${state.serverUrl.ifBlank { DEFAULT_VIXORA_AGENT_URL }}",
                style = MaterialTheme.typography.bodySmall,
                color = GgdTextMuted
            )
        }

        Card(
            colors = CardDefaults.cardColors(containerColor = GgdSurface),
            border = BorderStroke(1.dp, statusColor.copy(alpha = 0.45f)),
            shape = RoundedCornerShape(16.dp),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(
                modifier = Modifier.padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Icon(
                        imageVector = if (state.connectionState == ConnectionState.CONNECTED) {
                            Icons.Rounded.CheckCircle
                        } else if (state.emergencyStopActive || state.connectionState == ConnectionState.AUTH_FAILED) {
                            Icons.Rounded.Warning
                        } else {
                            Icons.Rounded.PhoneAndroid
                        },
                        contentDescription = null,
                        tint = statusColor,
                        modifier = Modifier.size(28.dp)
                    )
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = statusTitle,
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.Bold,
                            color = statusColor
                        )
                        Text(
                            text = if (state.isPaired) state.deviceLabel else "Not paired with an agent yet",
                            style = MaterialTheme.typography.bodySmall,
                            color = GgdTextMuted
                        )
                    }
                }

                if (!state.lastError.isNullOrBlank()) {
                    Text(
                        text = state.lastError,
                        style = MaterialTheme.typography.bodySmall,
                        color = GgdWarning
                    )
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    if (!state.isPaired) {
                        Button(
                            onClick = onNavigateToPair,
                            colors = ButtonDefaults.buttonColors(containerColor = GgdOrange),
                            modifier = Modifier.weight(1f)
                        ) {
                            Text("Pair Device", fontWeight = FontWeight.Bold)
                        }
                    } else if (state.connectionState == ConnectionState.DISCONNECTED || state.connectionState == ConnectionState.AUTH_FAILED) {
                        Button(
                            onClick = onConnect,
                            colors = ButtonDefaults.buttonColors(containerColor = GgdOrange),
                            modifier = Modifier.weight(1f)
                        ) {
                            Icon(Icons.Rounded.PowerSettingsNew, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.size(6.dp))
                            Text("Connect", fontWeight = FontWeight.Bold)
                        }
                    } else {
                        OutlinedButton(
                            onClick = onDisconnect,
                            border = BorderStroke(1.dp, GgdBorder),
                            modifier = Modifier.weight(1f)
                        ) {
                            Text("Disconnect")
                        }
                    }

                    Button(
                        onClick = onToggleEmergencyStop,
                        colors = ButtonDefaults.buttonColors(
                            containerColor = if (state.emergencyStopActive) GgdSuccess else GgdDanger
                        ),
                        modifier = Modifier.weight(1f)
                    ) {
                        Icon(Icons.Rounded.StopCircle, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.size(6.dp))
                        Text(
                            text = if (state.emergencyStopActive) "Resume" else "STOP",
                            fontWeight = FontWeight.Bold
                        )
                    }
                }
            }
        }

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            MetricCard(
                title = "Network",
                value = state.networkType.uppercase(),
                icon = { Icon(Icons.Rounded.Wifi, contentDescription = null, tint = GgdOrange, modifier = Modifier.size(18.dp)) },
                modifier = Modifier.weight(1f)
            )
            MetricCard(
                title = "Battery",
                value = state.batteryLevel?.let { "$it%" } ?: "—",
                icon = { Icon(Icons.Rounded.BatteryChargingFull, contentDescription = null, tint = GgdOrange, modifier = Modifier.size(18.dp)) },
                modifier = Modifier.weight(1f)
            )
        }

        Card(
            colors = CardDefaults.cardColors(containerColor = GgdSurface),
            border = BorderStroke(1.dp, GgdBorder),
            shape = RoundedCornerShape(16.dp),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(
                modifier = Modifier.padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                Text("Capabilities", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                StatusRow("Accessibility Service", if (state.accessibilityEnabled) "Enabled" else "Off", state.accessibilityEnabled)
                StatusRow("Screen Capture (Optional)", if (state.screenCaptureActive) "Active" else "Off", state.screenCaptureActive)
                StatusRow("Foreground Service", if (state.foregroundServiceRunning) "Running" else "Stopped", state.foregroundServiceRunning)
                StatusRow(
                    "Active Screen",
                    state.lastScreen?.let { if (it.isChrome) "Chrome (${it.packageName})" else it.packageName } ?: "Waiting for event",
                    state.lastScreen != null
                )
                if (!state.accessibilityEnabled) {
                    Spacer(Modifier.height(4.dp))
                    OutlinedButton(
                        onClick = onNavigateToPermissions,
                        border = BorderStroke(1.dp, GgdOrange),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text("Open Permissions Setup", color = GgdOrange)
                    }
                }
            }
        }

        Card(
            colors = CardDefaults.cardColors(containerColor = GgdSurface),
            border = BorderStroke(1.dp, GgdOrange.copy(alpha = 0.45f)),
            shape = RoundedCornerShape(16.dp),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(
                modifier = Modifier.padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Text("Vixora Voice & Chat Control", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                Text(
                    text = "Chat with Vixora to run real-time phone tasks, verify actions, or launch Live Voice directly inside this app.",
                    style = MaterialTheme.typography.bodySmall,
                    color = GgdTextMuted
                )
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Button(
                        onClick = onOpenChat,
                        colors = ButtonDefaults.buttonColors(containerColor = GgdOrange),
                        modifier = Modifier.weight(1f)
                    ) {
                        Icon(Icons.Rounded.Chat, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.size(6.dp))
                        Text("Chat", fontWeight = FontWeight.Bold)
                    }
                    OutlinedButton(
                        onClick = onOpenVoice,
                        border = BorderStroke(1.dp, GgdSuccess),
                        modifier = Modifier.weight(1f)
                    ) {
                        Icon(Icons.Rounded.GraphicEq, contentDescription = null, tint = GgdSuccess, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.size(6.dp))
                        Text("Live Voice", color = GgdSuccess, fontWeight = FontWeight.Bold)
                    }
                }
                OutlinedButton(
                    onClick = onOpenSetupWizard,
                    border = BorderStroke(1.dp, GgdOrange),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text(
                        text = if (!state.isPaired || !state.accessibilityEnabled) "Launch Setup Wizard" else "Open Setup Guide",
                        color = GgdOrange,
                        fontWeight = FontWeight.SemiBold
                    )
                }
            }
        }
    }
}

@Composable
private fun MetricCard(
    title: String,
    value: String,
    icon: @Composable () -> Unit,
    modifier: Modifier = Modifier
) {
    Card(
        colors = CardDefaults.cardColors(containerColor = GgdSurface),
        border = BorderStroke(1.dp, GgdBorder),
        shape = RoundedCornerShape(14.dp),
        modifier = modifier
    ) {
        Row(
            modifier = Modifier.padding(14.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            icon()
            Column {
                Text(title, style = MaterialTheme.typography.labelSmall, color = GgdTextMuted)
                Text(value, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
            }
        }
    }
}

@Composable
private fun StatusRow(label: String, value: String, active: Boolean) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text(label, style = MaterialTheme.typography.bodySmall, color = GgdTextMuted)
        Text(
            text = value,
            style = MaterialTheme.typography.bodySmall,
            fontWeight = FontWeight.SemiBold,
            color = if (active) GgdSuccess else GgdTextMuted
        )
    }
}
