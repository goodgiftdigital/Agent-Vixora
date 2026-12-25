package com.goodgift.agentbridge.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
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
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.BatteryChargingFull
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.Key
import androidx.compose.material.icons.rounded.Language
import androidx.compose.material.icons.rounded.Link
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.Mic
import androidx.compose.material.icons.rounded.Notifications
import androidx.compose.material.icons.rounded.PhoneAndroid
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material.icons.rounded.Security
import androidx.compose.material.icons.rounded.Warning
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.goodgift.agentbridge.bridge.PairingLinkParser
import com.goodgift.agentbridge.model.BridgeUiState
import com.goodgift.agentbridge.model.DEFAULT_VIXORA_AGENT_URL
import com.goodgift.agentbridge.ui.theme.GgdBackground
import com.goodgift.agentbridge.ui.theme.GgdBorder
import com.goodgift.agentbridge.ui.theme.GgdDanger
import com.goodgift.agentbridge.ui.theme.GgdOrange
import com.goodgift.agentbridge.ui.theme.GgdSuccess
import com.goodgift.agentbridge.ui.theme.GgdSurface
import com.goodgift.agentbridge.ui.theme.GgdSurfaceVariant
import com.goodgift.agentbridge.ui.theme.GgdTextMuted
import com.goodgift.agentbridge.ui.theme.GgdWarning

private const val TOTAL_WIZARD_STEPS = 5

@Composable
fun SetupWizardScreen(
    state: BridgeUiState,
    onPair: (serverUrl: String, code: String, label: String) -> Unit,
    onOpenAccessibilitySettings: () -> Unit,
    onRequestNotifications: () -> Unit,
    onOpenBatterySettings: () -> Unit,
    onRequestScreenCapture: () -> Unit,
    onStopScreenCapture: () -> Unit,
    onRefreshPermissions: () -> Unit,
    onConnectNow: () -> Unit,
    onFinish: () -> Unit
) {
    val clipboard = LocalClipboardManager.current
    var step by remember { mutableIntStateOf(0) }
    var serverUrl by remember(state.serverUrl) {
        mutableStateOf(state.serverUrl.ifBlank { DEFAULT_VIXORA_AGENT_URL })
    }
    var pairingCode by remember { mutableStateOf("") }
    var deviceLabel by remember(state.deviceLabel) { mutableStateOf(state.deviceLabel) }

    LaunchedEffect(Unit) {
        val clip = clipboard.getText()?.text?.trim().orEmpty()
        val parsed = PairingLinkParser.parse(clip)
        if (parsed != null) {
            if (!parsed.serverUrl.isNullOrBlank()) serverUrl = parsed.serverUrl
            if (!parsed.deviceLabel.isNullOrBlank()) deviceLabel = parsed.deviceLabel
            pairingCode = parsed.code
        }
    }

    val stepTitle = when (step) {
        0 -> "Connect Vixora Agent"
        1 -> "Pair Your Phone"
        2 -> "Enable Accessibility"
        3 -> "Notifications & Reliability"
        else -> "Ready for Voice & Chat"
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(GgdBackground)
            .padding(horizontal = 16.dp, vertical = 14.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = "Setup Wizard • Step ${step + 1} of $TOTAL_WIZARD_STEPS",
                    style = MaterialTheme.typography.labelMedium,
                    color = GgdOrange,
                    fontWeight = FontWeight.Bold
                )
                Text(
                    text = stepTitle,
                    style = MaterialTheme.typography.headlineSmall,
                    fontWeight = FontWeight.Bold
                )
            }
            TextButton(onClick = onFinish) {
                Text("Skip", color = GgdTextMuted)
            }
        }

        Spacer(Modifier.height(8.dp))

        LinearProgressIndicator(
            progress = { (step + 1).toFloat() / TOTAL_WIZARD_STEPS.toFloat() },
            color = GgdOrange,
            trackColor = GgdSurfaceVariant,
            modifier = Modifier
                .fillMaxWidth()
                .height(6.dp)
                .clip(RoundedCornerShape(6.dp))
        )

        Spacer(Modifier.height(14.dp))

        Column(
            modifier = Modifier
                .weight(1f)
                .verticalScroll(rememberScrollState()),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            when (step) {
                0 -> WizardStepAgentUrl(
                    serverUrl = serverUrl,
                    onServerUrlChange = { serverUrl = it },
                    onUseBuiltIn = { serverUrl = DEFAULT_VIXORA_AGENT_URL }
                )

                1 -> WizardStepPair(
                    state = state,
                    serverUrl = serverUrl,
                    pairingCode = pairingCode,
                    deviceLabel = deviceLabel,
                    onPairingCodeChange = { input ->
                        pairingCode = input.filter { it.isDigit() }.take(6)
                    },
                    onDeviceLabelChange = { deviceLabel = it.take(60) },
                    onPair = { onPair(serverUrl, pairingCode, deviceLabel) }
                )

                2 -> WizardStepAccessibility(
                    accessibilityEnabled = state.accessibilityEnabled,
                    onOpenAccessibilitySettings = onOpenAccessibilitySettings,
                    onRefresh = onRefreshPermissions
                )

                3 -> WizardStepPermissions(
                    state = state,
                    onRequestNotifications = onRequestNotifications,
                    onOpenBatterySettings = onOpenBatterySettings,
                    onRequestScreenCapture = onRequestScreenCapture,
                    onStopScreenCapture = onStopScreenCapture,
                    onRefresh = onRefreshPermissions
                )

                else -> WizardStepReady(
                    state = state,
                    serverUrl = serverUrl,
                    onConnectNow = onConnectNow
                )
            }
        }

        Spacer(Modifier.height(12.dp))

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            if (step > 0) {
                OutlinedButton(
                    onClick = { step -= 1 },
                    border = BorderStroke(1.dp, GgdBorder),
                    modifier = Modifier.weight(1f)
                ) {
                    Text("Back")
                }
            }

            Button(
                onClick = {
                    if (step < TOTAL_WIZARD_STEPS - 1) {
                        step += 1
                    } else {
                        onFinish()
                    }
                },
                colors = ButtonDefaults.buttonColors(containerColor = GgdOrange),
                modifier = Modifier.weight(if (step > 0) 1.5f else 1f)
            ) {
                Text(
                    text = when (step) {
                        TOTAL_WIZARD_STEPS - 1 -> "Finish & Open Dashboard"
                        1 -> if (state.isPaired) "Continue" else "Continue Later"
                        else -> "Next Step"
                    },
                    fontWeight = FontWeight.Bold
                )
            }
        }
    }
}

@Composable
private fun WizardStepAgentUrl(
    serverUrl: String,
    onServerUrlChange: (String) -> Unit,
    onUseBuiltIn: () -> Unit
) {
    Card(
        colors = CardDefaults.cardColors(containerColor = GgdSurface),
        border = BorderStroke(1.dp, GgdOrange.copy(alpha = 0.5f)),
        shape = RoundedCornerShape(16.dp),
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(
            modifier = Modifier.padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Icon(Icons.Rounded.Language, contentDescription = null, tint = GgdOrange)
                Column {
                    Text(
                        text = "Built-In Vixora AI Agent",
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Bold
                    )
                    Text(
                        text = "Pre-configured and ready to pair with your phone.",
                        style = MaterialTheme.typography.bodySmall,
                        color = GgdTextMuted
                    )
                }
            }

            OutlinedTextField(
                value = serverUrl,
                onValueChange = onServerUrlChange,
                label = { Text("Vixora Agent Server URL (HTTPS)") },
                singleLine = true,
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri),
                modifier = Modifier.fillMaxWidth()
            )

            if (serverUrl.trim().trimEnd('/') != DEFAULT_VIXORA_AGENT_URL) {
                OutlinedButton(
                    onClick = onUseBuiltIn,
                    border = BorderStroke(1.dp, GgdOrange),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text("Use Built-In: $DEFAULT_VIXORA_AGENT_URL", color = GgdOrange)
                }
            } else {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Icon(
                        Icons.Rounded.CheckCircle,
                        contentDescription = null,
                        tint = GgdSuccess,
                        modifier = Modifier.size(16.dp)
                    )
                    Text(
                        text = "Using built-in Vixora agent URL",
                        style = MaterialTheme.typography.bodySmall,
                        color = GgdSuccess,
                        fontWeight = FontWeight.SemiBold
                    )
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
            Text(
                text = "What this connects",
                style = MaterialTheme.typography.titleSmall,
                fontWeight = FontWeight.Bold
            )
            BulletLine("Inspect visible text & buttons via real Android Accessibility.")
            BulletLine("Tap, scroll, swipe, type in non-sensitive fields, and navigate apps.")
            BulletLine("Control mobile Chrome using Android Accessibility APIs.")
            BulletLine("Speak to Vixora Live Voice or type in Vixora Chat to control your phone.")
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                modifier = Modifier.padding(top = 4.dp)
            ) {
                Icon(Icons.Rounded.Lock, contentDescription = null, tint = GgdSuccess, modifier = Modifier.size(16.dp))
                Text(
                    text = "Passwords, OTPs, and banking apps stay protected. No API keys are stored on this phone.",
                    style = MaterialTheme.typography.bodySmall,
                    color = GgdTextMuted
                )
            }
        }
    }
}

@Composable
private fun WizardStepPair(
    state: BridgeUiState,
    serverUrl: String,
    pairingCode: String,
    deviceLabel: String,
    onPairingCodeChange: (String) -> Unit,
    onDeviceLabelChange: (String) -> Unit,
    onPair: () -> Unit
) {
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
            Text(
                text = "How to get your 6-digit code",
                style = MaterialTheme.typography.titleSmall,
                fontWeight = FontWeight.Bold
            )
            NumberedStep(1, "Open ${serverUrl.ifBlank { DEFAULT_VIXORA_AGENT_URL }} in your browser.")
            NumberedStep(2, "Open the Browser Agent tab from the menu.")
            NumberedStep(3, "Under Android Mobile Bridge, tap Pair Android to generate a 6-digit code (valid 10 minutes).")
            NumberedStep(4, "Enter the code below and tap Pair Phone.")
        }
    }

    Card(
        colors = CardDefaults.cardColors(containerColor = GgdSurface),
        border = BorderStroke(1.dp, if (state.isPaired) GgdSuccess.copy(alpha = 0.5f) else GgdBorder),
        shape = RoundedCornerShape(16.dp),
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(
            modifier = Modifier.padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            OutlinedTextField(
                value = pairingCode,
                onValueChange = onPairingCodeChange,
                label = { Text("6-Digit Pairing Code") },
                placeholder = { Text("e.g. 482910") },
                leadingIcon = { Icon(Icons.Rounded.Key, contentDescription = null, tint = GgdOrange) },
                singleLine = true,
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                modifier = Modifier.fillMaxWidth()
            )
            OutlinedTextField(
                value = deviceLabel,
                onValueChange = onDeviceLabelChange,
                label = { Text("Device Name") },
                placeholder = { Text("Samsung Galaxy A16") },
                leadingIcon = { Icon(Icons.Rounded.PhoneAndroid, contentDescription = null, tint = GgdTextMuted) },
                singleLine = true,
                modifier = Modifier.fillMaxWidth()
            )

            if (!state.pairingError.isNullOrBlank()) {
                Text(
                    text = state.pairingError,
                    color = GgdDanger,
                    style = MaterialTheme.typography.bodySmall
                )
            }

            if (state.isPaired) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Icon(Icons.Rounded.CheckCircle, contentDescription = null, tint = GgdSuccess, modifier = Modifier.size(18.dp))
                    Text(
                        text = "Paired as ${state.deviceLabel}",
                        color = GgdSuccess,
                        style = MaterialTheme.typography.bodySmall,
                        fontWeight = FontWeight.Bold
                    )
                }
            }

            Button(
                onClick = onPair,
                enabled = !state.isPairingInProgress && pairingCode.length == 6,
                colors = ButtonDefaults.buttonColors(containerColor = GgdOrange),
                modifier = Modifier.fillMaxWidth()
            ) {
                if (state.isPairingInProgress) {
                    CircularProgressIndicator(
                        color = Color.White,
                        strokeWidth = 2.dp,
                        modifier = Modifier.size(18.dp)
                    )
                } else {
                    Icon(Icons.Rounded.Link, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.size(6.dp))
                    Text(
                        text = if (state.isPaired) "Re-pair Phone" else "Pair Phone Now",
                        fontWeight = FontWeight.Bold
                    )
                }
            }
        }
    }
}

@Composable
private fun WizardStepAccessibility(
    accessibilityEnabled: Boolean,
    onOpenAccessibilitySettings: () -> Unit,
    onRefresh: () -> Unit
) {
    Card(
        colors = CardDefaults.cardColors(containerColor = GgdSurface),
        border = BorderStroke(1.dp, if (accessibilityEnabled) GgdSuccess.copy(alpha = 0.55f) else GgdOrange.copy(alpha = 0.5f)),
        shape = RoundedCornerShape(16.dp),
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(
            modifier = Modifier.padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Icon(
                    imageVector = if (accessibilityEnabled) Icons.Rounded.CheckCircle else Icons.Rounded.Security,
                    contentDescription = null,
                    tint = if (accessibilityEnabled) GgdSuccess else GgdOrange
                )
                Text(
                    text = if (accessibilityEnabled) "Accessibility Enabled" else "Accessibility Required",
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.Bold,
                    color = if (accessibilityEnabled) GgdSuccess else GgdOrange
                )
            }

            NumberedStep(1, "Tap Open Accessibility Settings below.")
            NumberedStep(2, "Open Installed apps (or Downloaded apps).")
            NumberedStep(3, "Select GGD AI Agent Bridge and switch it ON.")
            NumberedStep(4, "Return here and tap Refresh Status.")

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Button(
                    onClick = onOpenAccessibilitySettings,
                    colors = ButtonDefaults.buttonColors(containerColor = GgdOrange),
                    modifier = Modifier.weight(1f)
                ) {
                    Text("Open Settings", fontWeight = FontWeight.Bold)
                }
                OutlinedButton(
                    onClick = onRefresh,
                    border = BorderStroke(1.dp, GgdBorder)
                ) {
                    Icon(Icons.Rounded.Refresh, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.size(4.dp))
                    Text("Refresh")
                }
            }
        }
    }

    Card(
        colors = CardDefaults.cardColors(containerColor = GgdSurface),
        border = BorderStroke(1.dp, GgdWarning.copy(alpha = 0.45f)),
        shape = RoundedCornerShape(16.dp),
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(
            modifier = Modifier.padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Icon(Icons.Rounded.Warning, contentDescription = null, tint = GgdWarning, modifier = Modifier.size(18.dp))
                Text(
                    text = "Samsung Galaxy A16 / Android 13–15 Tip",
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.Bold,
                    color = GgdWarning
                )
            }
            Text(
                text = "If Android says \"Restricted setting\" when toggling Accessibility: open Settings → Apps → GGD Mobile Bridge → tap the ⋮ menu (top right) → Allow restricted settings. Then return to Accessibility and turn on GGD AI Agent Bridge.",
                style = MaterialTheme.typography.bodySmall,
                color = GgdTextMuted
            )
        }
    }
}

@Composable
private fun WizardStepPermissions(
    state: BridgeUiState,
    onRequestNotifications: () -> Unit,
    onOpenBatterySettings: () -> Unit,
    onRequestScreenCapture: () -> Unit,
    onStopScreenCapture: () -> Unit,
    onRefresh: () -> Unit
) {
    Card(
        colors = CardDefaults.cardColors(containerColor = GgdSurface),
        border = BorderStroke(1.dp, if (state.notificationPermissionGranted) GgdSuccess.copy(alpha = 0.5f) else GgdBorder),
        shape = RoundedCornerShape(16.dp),
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
                modifier = Modifier.fillMaxWidth()
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Icon(Icons.Rounded.Notifications, contentDescription = null, tint = GgdOrange, modifier = Modifier.size(18.dp))
                    Text("Persistent Notifications", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                }
                Text(
                    text = if (state.notificationPermissionGranted) "Allowed" else "Needed",
                    color = if (state.notificationPermissionGranted) GgdSuccess else GgdWarning,
                    style = MaterialTheme.typography.labelMedium,
                    fontWeight = FontWeight.Bold
                )
            }
            Text(
                text = "Displays live bridge status with instant STOP and Disconnect controls in your notification shade.",
                style = MaterialTheme.typography.bodySmall,
                color = GgdTextMuted
            )
            OutlinedButton(
                onClick = onRequestNotifications,
                border = BorderStroke(1.dp, if (state.notificationPermissionGranted) GgdBorder else GgdOrange),
                modifier = Modifier.fillMaxWidth()
            ) {
                Text(
                    text = if (state.notificationPermissionGranted) "Notifications Allowed" else "Allow Notifications",
                    color = if (state.notificationPermissionGranted) GgdTextMuted else GgdOrange
                )
            }
        }
    }

    Card(
        colors = CardDefaults.cardColors(containerColor = GgdSurface),
        border = BorderStroke(1.dp, if (state.batteryOptimizationIgnored) GgdSuccess.copy(alpha = 0.5f) else GgdBorder),
        shape = RoundedCornerShape(16.dp),
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
                modifier = Modifier.fillMaxWidth()
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Icon(Icons.Rounded.BatteryChargingFull, contentDescription = null, tint = GgdOrange, modifier = Modifier.size(18.dp))
                    Text("Battery Unrestricted (Optional)", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                }
                Text(
                    text = if (state.batteryOptimizationIgnored) "Set" else "Optional",
                    color = if (state.batteryOptimizationIgnored) GgdSuccess else GgdTextMuted,
                    style = MaterialTheme.typography.labelMedium
                )
            }
            Text(
                text = "Prevents Samsung/Android battery savers from dropping the live agent connection in the background.",
                style = MaterialTheme.typography.bodySmall,
                color = GgdTextMuted
            )
            OutlinedButton(
                onClick = onOpenBatterySettings,
                border = BorderStroke(1.dp, GgdBorder),
                modifier = Modifier.fillMaxWidth()
            ) {
                Text("Open Battery Settings")
            }
        }
    }

    Card(
        colors = CardDefaults.cardColors(containerColor = GgdSurface),
        border = BorderStroke(1.dp, GgdBorder),
        shape = RoundedCornerShape(16.dp),
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(
                text = "Screen Capture Consent (Optional)",
                style = MaterialTheme.typography.titleSmall,
                fontWeight = FontWeight.Bold
            )
            Text(
                text = "Accessibility already reads screen text without this. Enable only if you want Vixora to capture a single screen frame when requested.",
                style = MaterialTheme.typography.bodySmall,
                color = GgdTextMuted
            )
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                OutlinedButton(
                    onClick = if (state.screenCaptureActive) onStopScreenCapture else onRequestScreenCapture,
                    border = BorderStroke(1.dp, if (state.screenCaptureActive) GgdWarning else GgdBorder),
                    modifier = Modifier.weight(1f)
                ) {
                    Text(if (state.screenCaptureActive) "Stop Capture" else "Enable Optional")
                }
                OutlinedButton(onClick = onRefresh, border = BorderStroke(1.dp, GgdBorder)) {
                    Text("Refresh")
                }
            }
        }
    }
}

@Composable
private fun WizardStepReady(
    state: BridgeUiState,
    serverUrl: String,
    onConnectNow: () -> Unit
) {
    Card(
        colors = CardDefaults.cardColors(containerColor = GgdSurface),
        border = BorderStroke(1.dp, GgdSuccess.copy(alpha = 0.45f)),
        shape = RoundedCornerShape(16.dp),
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(
            modifier = Modifier.padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Text(
                text = "Setup Checklist",
                style = MaterialTheme.typography.titleSmall,
                fontWeight = FontWeight.Bold
            )
            ChecklistRow("Vixora Agent URL", serverUrl.ifBlank { DEFAULT_VIXORA_AGENT_URL }, true)
            ChecklistRow("Device Paired", if (state.isPaired) "Paired" else "Pending", state.isPaired)
            ChecklistRow("Accessibility Service", if (state.accessibilityEnabled) "Enabled" else "Off", state.accessibilityEnabled)
            ChecklistRow("Notifications", if (state.notificationPermissionGranted) "Allowed" else "Off", state.notificationPermissionGranted)

            if (state.isPaired && !state.foregroundServiceRunning) {
                Spacer(Modifier.height(4.dp))
                Button(
                    onClick = onConnectNow,
                    colors = ButtonDefaults.buttonColors(containerColor = GgdOrange),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text("Connect to Vixora Now", fontWeight = FontWeight.Bold)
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
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Icon(Icons.Rounded.Mic, contentDescription = null, tint = GgdOrange, modifier = Modifier.size(18.dp))
                Text(
                    text = "Try with Vixora Voice or Chat",
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.Bold
                )
            }
            Text(
                text = "Once paired, open Vixora Live Voice or Text Chat at $DEFAULT_VIXORA_AGENT_URL and say or type:",
                style = MaterialTheme.typography.bodySmall,
                color = GgdTextMuted
            )
            CommandChip("\"Check my Android phone status\"")
            CommandChip("\"What is on my phone screen right now?\"")
            CommandChip("\"Open YouTube on my Android phone\"")
            CommandChip("\"Open google.com in mobile Chrome and scroll down\"")
            CommandChip("\"Press Back / Go Home on my phone\"")
            CommandChip("\"Emergency stop my Android phone\"")
        }
    }
}

@Composable
private fun NumberedStep(number: Int, text: String) {
    Row(
        verticalAlignment = Alignment.Top,
        horizontalArrangement = Arrangement.spacedBy(10.dp),
        modifier = Modifier.fillMaxWidth()
    ) {
        Box(
            contentAlignment = Alignment.Center,
            modifier = Modifier
                .size(22.dp)
                .clip(CircleShape)
                .background(GgdOrange.copy(alpha = 0.2f))
        ) {
            Text(
                text = "$number",
                style = MaterialTheme.typography.labelSmall,
                color = GgdOrange,
                fontWeight = FontWeight.Bold
            )
        }
        Text(
            text = text,
            style = MaterialTheme.typography.bodySmall,
            modifier = Modifier.weight(1f)
        )
    }
}

@Composable
private fun BulletLine(text: String) {
    Row(
        verticalAlignment = Alignment.Top,
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        modifier = Modifier.fillMaxWidth()
    ) {
        Text("•", color = GgdOrange, fontWeight = FontWeight.Bold)
        Text(text = text, style = MaterialTheme.typography.bodySmall, modifier = Modifier.weight(1f))
    }
}

@Composable
private fun ChecklistRow(label: String, status: String, ok: Boolean) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text(label, style = MaterialTheme.typography.bodySmall, color = GgdTextMuted)
        Text(
            text = status,
            style = MaterialTheme.typography.bodySmall,
            color = if (ok) GgdSuccess else GgdWarning,
            fontWeight = FontWeight.SemiBold,
            fontFamily = if (label.contains("URL")) FontFamily.Monospace else FontFamily.Default
        )
    }
}

@Composable
private fun CommandChip(command: String) {
    Box(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(10.dp))
            .background(GgdSurfaceVariant)
            .padding(horizontal = 12.dp, vertical = 8.dp)
    ) {
        Text(
            text = command,
            style = MaterialTheme.typography.bodySmall,
            color = Color.White
        )
    }
}
