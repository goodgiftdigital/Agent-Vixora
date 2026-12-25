package com.goodgift.agentbridge.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.goodgift.agentbridge.BuildConfig
import com.goodgift.agentbridge.model.BridgeSettings
import com.goodgift.agentbridge.model.BridgeUiState
import com.goodgift.agentbridge.model.DEFAULT_VIXORA_AGENT_URL
import com.goodgift.agentbridge.ui.theme.GgdBorder
import com.goodgift.agentbridge.ui.theme.GgdDanger
import com.goodgift.agentbridge.ui.theme.GgdOrange
import com.goodgift.agentbridge.ui.theme.GgdSuccess
import com.goodgift.agentbridge.ui.theme.GgdSurface
import com.goodgift.agentbridge.ui.theme.GgdTextMuted

@Composable
fun SettingsScreen(
    state: BridgeUiState,
    onUpdateSettings: ((BridgeSettings) -> BridgeSettings) -> Unit,
    onToggleEmergencyStop: () -> Unit,
    onUnpair: () -> Unit,
    onOpenSetupWizard: () -> Unit = {}
) {
    var showUnpairDialog by remember { mutableStateOf(false) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Text(
            text = "Settings & Safety",
            style = MaterialTheme.typography.headlineSmall,
            fontWeight = FontWeight.Bold
        )

        Card(
            colors = CardDefaults.cardColors(containerColor = GgdSurface),
            border = BorderStroke(1.dp, GgdBorder),
            shape = RoundedCornerShape(16.dp),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(
                modifier = Modifier.padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                ToggleRow(
                    title = "Auto-Reconnect",
                    subtitle = "Automatically recover WebSocket with exponential backoff.",
                    checked = state.settings.autoReconnect,
                    onCheckedChange = { checked -> onUpdateSettings { it.copy(autoReconnect = checked) } }
                )
                ToggleRow(
                    title = "Block Sensitive Actions",
                    subtitle = "Block banking/wallet apps, password/OTP inputs, and destructive taps.",
                    checked = state.settings.confirmSensitiveActions,
                    onCheckedChange = { checked -> onUpdateSettings { it.copy(confirmSensitiveActions = checked) } }
                )
                ToggleRow(
                    title = "Allow Optional Screen Capture",
                    subtitle = "Permit on-demand MediaProjection frames only after explicit Android consent for Vision.",
                    checked = state.settings.screenCaptureOptIn,
                    onCheckedChange = { checked -> onUpdateSettings { it.copy(screenCaptureOptIn = checked) } }
                )
                ToggleRow(
                    title = "Show Visual Agent Cursor",
                    subtitle = "Display an animated orange pointer, tap ripples, and swipe trails while Vixora operates.",
                    checked = state.settings.showVisualCursor,
                    onCheckedChange = { checked -> onUpdateSettings { it.copy(showVisualCursor = checked) } }
                )
                ToggleRow(
                    title = "Show Screen Element Tags",
                    subtitle = "Draw numbered orange/green bounding boxes when Vixora tags or analyzes the screen.",
                    checked = state.settings.showScreenTags,
                    onCheckedChange = { checked -> onUpdateSettings { it.copy(showScreenTags = checked) } }
                )
            }
        }

        Card(
            colors = CardDefaults.cardColors(containerColor = GgdSurface),
            border = BorderStroke(1.dp, GgdDanger.copy(alpha = 0.45f)),
            shape = RoundedCornerShape(16.dp),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(
                modifier = Modifier.padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Text("Emergency Control", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                Text(
                    text = "Immediately halts incoming agent commands, stops any active screen capture, and notifies the agent server.",
                    style = MaterialTheme.typography.bodySmall,
                    color = GgdTextMuted
                )
                Button(
                    onClick = onToggleEmergencyStop,
                    colors = ButtonDefaults.buttonColors(
                        containerColor = if (state.emergencyStopActive) GgdSuccess else GgdDanger
                    ),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text(
                        text = if (state.emergencyStopActive) "Clear Emergency STOP" else "Trigger Emergency STOP",
                        fontWeight = FontWeight.Bold
                    )
                }

                if (state.isPaired) {
                    OutlinedButton(
                        onClick = { showUnpairDialog = true },
                        border = BorderStroke(1.dp, GgdDanger),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text("Disconnect & Unpair Device", color = GgdDanger)
                    }
                }
            }
        }

        Card(
            colors = CardDefaults.cardColors(containerColor = GgdSurface),
            border = BorderStroke(1.dp, GgdBorder),
            shape = RoundedCornerShape(16.dp),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(
                modifier = Modifier.padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Text("Vixora Agent", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                Text(
                    text = state.serverUrl.ifBlank { DEFAULT_VIXORA_AGENT_URL },
                    style = MaterialTheme.typography.bodySmall,
                    color = GgdTextMuted
                )
                OutlinedButton(
                    onClick = onOpenSetupWizard,
                    border = BorderStroke(1.dp, GgdOrange),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text("Re-run Setup Wizard", color = GgdOrange, fontWeight = FontWeight.SemiBold)
                }
            }
        }

        Text(
            text = "GGD Mobile Bridge v${BuildConfig.VERSION_NAME} • Min Android 8.0 (API 26)",
            style = MaterialTheme.typography.labelSmall,
            color = GgdTextMuted
        )
    }

    if (showUnpairDialog) {
        AlertDialog(
            onDismissRequest = { showUnpairDialog = false },
            title = { Text("Unpair Device?") },
            text = { Text("This deletes the encrypted pairing token from Android Keystore and disconnects from the agent.") },
            confirmButton = {
                TextButton(
                    onClick = {
                        showUnpairDialog = false
                        onUnpair()
                    }
                ) {
                    Text("Unpair", color = GgdDanger, fontWeight = FontWeight.Bold)
                }
            },
            dismissButton = {
                TextButton(onClick = { showUnpairDialog = false }) {
                    Text("Cancel")
                }
            }
        )
    }
}

@Composable
private fun ToggleRow(
    title: String,
    subtitle: String,
    checked: Boolean,
    onCheckedChange: (Boolean) -> Unit
) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Column(modifier = Modifier.weight(1f).padding(end = 12.dp)) {
            Text(title, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.SemiBold)
            Text(subtitle, style = MaterialTheme.typography.bodySmall, color = GgdTextMuted)
        }
        Switch(checked = checked, onCheckedChange = onCheckedChange)
    }
}
