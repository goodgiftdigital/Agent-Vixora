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
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.goodgift.agentbridge.model.BridgeUiState
import com.goodgift.agentbridge.ui.theme.GgdBorder
import com.goodgift.agentbridge.ui.theme.GgdOrange
import com.goodgift.agentbridge.ui.theme.GgdSuccess
import com.goodgift.agentbridge.ui.theme.GgdSurface
import com.goodgift.agentbridge.ui.theme.GgdTextMuted
import com.goodgift.agentbridge.ui.theme.GgdWarning

@Composable
fun PermissionsScreen(
    state: BridgeUiState,
    onOpenAccessibilitySettings: () -> Unit,
    onRequestNotifications: () -> Unit,
    onOpenBatterySettings: () -> Unit,
    onRequestScreenCapture: () -> Unit,
    onStopScreenCapture: () -> Unit,
    onRefresh: () -> Unit
) {
    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = "Permissions",
                    style = MaterialTheme.typography.headlineSmall,
                    fontWeight = FontWeight.Bold
                )
                Text(
                    text = "All permissions are granted explicitly through Android Settings.",
                    style = MaterialTheme.typography.bodySmall,
                    color = GgdTextMuted
                )
            }
            OutlinedButton(onClick = onRefresh, border = BorderStroke(1.dp, GgdBorder)) {
                Text("Refresh")
            }
        }

        PermissionCard(
            title = "Android Accessibility Service",
            description = "Required so the paired agent can read screen text, identify UI elements, tap, scroll, and assist inside mobile Chrome.",
            granted = state.accessibilityEnabled,
            actionLabel = if (state.accessibilityEnabled) "Manage in Settings" else "Open Accessibility Settings",
            onAction = onOpenAccessibilitySettings
        )

        PermissionCard(
            title = "Persistent Notifications",
            description = "Shows the foreground bridge status notification with instant Emergency STOP and Disconnect buttons.",
            granted = state.notificationPermissionGranted,
            actionLabel = if (state.notificationPermissionGranted) "Allowed" else "Allow Notifications",
            onAction = onRequestNotifications
        )

        PermissionCard(
            title = "Battery Optimization (Optional)",
            description = "Helps keep the WebSocket bridge stable in the background on Samsung Galaxy A16 and similar devices.",
            granted = state.batteryOptimizationIgnored,
            actionLabel = if (state.batteryOptimizationIgnored) "Unrestricted" else "Battery Settings",
            onAction = onOpenBatterySettings
        )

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
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        "Screen Capture (Optional)",
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.Bold
                    )
                    Text(
                        text = if (state.screenCaptureActive) "Active" else "Off",
                        color = if (state.screenCaptureActive) GgdSuccess else GgdTextMuted,
                        style = MaterialTheme.typography.labelMedium,
                        fontWeight = FontWeight.Bold
                    )
                }
                Text(
                    text = "Accessibility tree is always used first. Enable MediaProjection only if you want single-frame visual inspection on request. Frames are never saved to disk.",
                    style = MaterialTheme.typography.bodySmall,
                    color = GgdTextMuted
                )
                Button(
                    onClick = if (state.screenCaptureActive) onStopScreenCapture else onRequestScreenCapture,
                    colors = ButtonDefaults.buttonColors(
                        containerColor = if (state.screenCaptureActive) GgdWarning else GgdOrange
                    ),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text(
                        text = if (state.screenCaptureActive) "Stop Screen Capture" else "Grant Screen Capture Consent",
                        fontWeight = FontWeight.Bold
                    )
                }
            }
        }
    }
}

@Composable
private fun PermissionCard(
    title: String,
    description: String,
    granted: Boolean,
    actionLabel: String,
    onAction: () -> Unit
) {
    Card(
        colors = CardDefaults.cardColors(containerColor = GgdSurface),
        border = BorderStroke(1.dp, if (granted) GgdSuccess.copy(alpha = 0.45f) else GgdBorder),
        shape = RoundedCornerShape(16.dp),
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(
            modifier = Modifier.padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(title, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
                Text(
                    text = if (granted) "Granted" else "Needed",
                    color = if (granted) GgdSuccess else GgdWarning,
                    style = MaterialTheme.typography.labelMedium,
                    fontWeight = FontWeight.Bold
                )
            }
            Text(description, style = MaterialTheme.typography.bodySmall, color = GgdTextMuted)
            OutlinedButton(
                onClick = onAction,
                border = BorderStroke(1.dp, if (granted) GgdBorder else GgdOrange),
                modifier = Modifier.fillMaxWidth()
            ) {
                Text(actionLabel, color = if (granted) GgdTextMuted else GgdOrange)
            }
        }
    }
}
