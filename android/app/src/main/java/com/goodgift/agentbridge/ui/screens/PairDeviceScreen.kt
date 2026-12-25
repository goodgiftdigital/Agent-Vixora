package com.goodgift.agentbridge.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Key
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.goodgift.agentbridge.bridge.PairingLinkParser
import com.goodgift.agentbridge.model.BridgeUiState
import com.goodgift.agentbridge.model.DEFAULT_VIXORA_AGENT_URL
import com.goodgift.agentbridge.ui.theme.GgdBorder
import com.goodgift.agentbridge.ui.theme.GgdDanger
import com.goodgift.agentbridge.ui.theme.GgdOrange
import com.goodgift.agentbridge.ui.theme.GgdSuccess
import com.goodgift.agentbridge.ui.theme.GgdSurface
import com.goodgift.agentbridge.ui.theme.GgdTextMuted

@Composable
fun PairDeviceScreen(
    state: BridgeUiState,
    onPair: (serverUrl: String, code: String, label: String) -> Unit,
    onAutoPairLink: (String) -> Boolean = { false },
    onDismissAutoPairBanner: () -> Unit = {},
    onOpenSetupWizard: () -> Unit = {}
) {
    val clipboard = LocalClipboardManager.current
    var serverUrl by remember(state.serverUrl) {
        mutableStateOf(state.serverUrl.ifBlank { DEFAULT_VIXORA_AGENT_URL })
    }
    var pairingCode by remember { mutableStateOf("") }
    var deviceLabel by remember(state.deviceLabel) { mutableStateOf(state.deviceLabel) }
    var detectedLink by remember { mutableStateOf<String?>(null) }

    LaunchedEffect(Unit) {
        val clipText = clipboard.getText()?.text?.trim().orEmpty()
        val parsed = PairingLinkParser.parse(clipText)
        if (parsed != null) {
            if (parsed.serverUrl.isNotBlank()) serverUrl = parsed.serverUrl
            if (parsed.label.isNotBlank()) deviceLabel = parsed.label
            pairingCode = parsed.code
            detectedLink = clipText
        }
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
                text = "Pair Android Device",
                style = MaterialTheme.typography.headlineSmall,
                fontWeight = FontWeight.Bold
            )
            Text(
                text = "Tap the QR / Connect link on $DEFAULT_VIXORA_AGENT_URL or paste a code below to auto-connect.",
                style = MaterialTheme.typography.bodySmall,
                color = GgdTextMuted
            )
        }

        val autoPairBannerText = state.autoPairBanner
        if (!autoPairBannerText.isNullOrBlank()) {
            Card(
                colors = CardDefaults.cardColors(containerColor = GgdSurface),
                border = BorderStroke(1.dp, GgdSuccess.copy(alpha = 0.6f)),
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text(
                        text = autoPairBannerText,
                        style = MaterialTheme.typography.bodySmall,
                        color = GgdSuccess,
                        fontWeight = FontWeight.SemiBold
                    )
                    OutlinedButton(onClick = onDismissAutoPairBanner, border = BorderStroke(1.dp, GgdBorder)) {
                        Text("Dismiss")
                    }
                }
            }
        }

        if (!detectedLink.isNullOrBlank() && !state.isPaired) {
            Card(
                colors = CardDefaults.cardColors(containerColor = GgdSurface),
                border = BorderStroke(1.dp, GgdOrange),
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(
                        text = "Pairing link detected in clipboard — fields auto-filled!",
                        style = MaterialTheme.typography.bodySmall,
                        color = GgdOrange,
                        fontWeight = FontWeight.Bold
                    )
                    Button(
                        onClick = {
                            val raw = detectedLink.orEmpty()
                            if (!onAutoPairLink(raw)) {
                                onPair(serverUrl, pairingCode, deviceLabel)
                            }
                            detectedLink = null
                        },
                        colors = ButtonDefaults.buttonColors(containerColor = GgdOrange),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text("Auto-Connect Now", fontWeight = FontWeight.Bold)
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
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                OutlinedButton(
                    onClick = {
                        val clip = clipboard.getText()?.text?.trim().orEmpty()
                        val parsed = PairingLinkParser.parse(clip)
                        if (parsed != null) {
                            val nextUrl = if (parsed.serverUrl.isNotBlank()) parsed.serverUrl else serverUrl
                            val nextLabel = if (parsed.label.isNotBlank()) parsed.label else deviceLabel
                            serverUrl = nextUrl
                            deviceLabel = nextLabel
                            pairingCode = parsed.code
                            onPair(nextUrl, parsed.code, nextLabel)
                        }
                    },
                    border = BorderStroke(1.dp, GgdOrange),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text("Paste & Auto-Connect", color = GgdOrange, fontWeight = FontWeight.SemiBold)
                }

                OutlinedTextField(
                    value = serverUrl,
                    onValueChange = { serverUrl = it },
                    label = { Text("Vixora Agent Server URL (HTTPS)") },
                    placeholder = { Text(DEFAULT_VIXORA_AGENT_URL) },
                    singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri),
                    modifier = Modifier.fillMaxWidth()
                )

                if (serverUrl.trim().trimEnd('/') != DEFAULT_VIXORA_AGENT_URL) {
                    OutlinedButton(
                        onClick = { serverUrl = DEFAULT_VIXORA_AGENT_URL },
                        border = BorderStroke(1.dp, GgdOrange),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text("Use agentvixora.ai.studio", color = GgdOrange)
                    }
                }

                OutlinedTextField(
                    value = pairingCode,
                    onValueChange = { input ->
                        pairingCode = input.filter { it.isDigit() }.take(6)
                    },
                    label = { Text("6-Digit Pairing Code") },
                    placeholder = { Text("e.g. 482910") },
                    singleLine = true,
                    leadingIcon = { Icon(Icons.Rounded.Key, contentDescription = null, tint = GgdOrange) },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                    modifier = Modifier.fillMaxWidth()
                )

                OutlinedTextField(
                    value = deviceLabel,
                    onValueChange = { deviceLabel = it.take(60) },
                    label = { Text("Device Label") },
                    placeholder = { Text("Samsung Galaxy A16") },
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
                    Text(
                        text = "Paired as ${state.deviceLabel} (ID: ${state.deviceId})",
                        color = GgdSuccess,
                        style = MaterialTheme.typography.bodySmall,
                        fontWeight = FontWeight.SemiBold
                    )
                }

                Button(
                    onClick = { onPair(serverUrl, pairingCode, deviceLabel) },
                    enabled = !state.isPairingInProgress && serverUrl.isNotBlank() && pairingCode.length == 6,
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
                        Text(
                            text = if (state.isPaired) "Re-pair Device" else "Pair with Agent",
                            fontWeight = FontWeight.Bold
                        )
                    }
                }
            }
        }

        Card(
            colors = CardDefaults.cardColors(containerColor = GgdSurface),
            border = BorderStroke(1.dp, GgdBorder),
            shape = RoundedCornerShape(14.dp),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(
                modifier = Modifier.padding(14.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                Text("Security Note", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                Text(
                    text = "Pairing tokens are encrypted with Android Keystore (AES-256-GCM) and never backed up to the cloud. No backend API keys are stored inside this app.",
                    style = MaterialTheme.typography.bodySmall,
                    color = GgdTextMuted
                )
                Icon(
                    imageVector = Icons.Rounded.Lock,
                    contentDescription = null,
                    tint = GgdSuccess,
                    modifier = Modifier.align(Alignment.End).size(18.dp)
                )
            }
        }

        OutlinedButton(
            onClick = onOpenSetupWizard,
            border = BorderStroke(1.dp, GgdOrange),
            modifier = Modifier.fillMaxWidth()
        ) {
            Text("Open Guided Setup Wizard", color = GgdOrange, fontWeight = FontWeight.SemiBold)
        }
    }
}
