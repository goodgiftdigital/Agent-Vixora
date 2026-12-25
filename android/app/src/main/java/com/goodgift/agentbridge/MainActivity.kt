package com.goodgift.agentbridge

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import androidx.core.content.ContextCompat
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.ArrowBack
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.Dashboard
import androidx.compose.material.icons.rounded.Link
import androidx.compose.material.icons.rounded.Security
import androidx.compose.material.icons.rounded.Settings
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.goodgift.agentbridge.bridge.BridgeController
import com.goodgift.agentbridge.model.AgentSubTab
import com.goodgift.agentbridge.service.BridgeForegroundService
import com.goodgift.agentbridge.ui.screens.ActivityScreen
import com.goodgift.agentbridge.ui.screens.DashboardScreen
import com.goodgift.agentbridge.ui.screens.PairDeviceScreen
import com.goodgift.agentbridge.ui.screens.PermissionsScreen
import com.goodgift.agentbridge.ui.screens.SettingsScreen
import com.goodgift.agentbridge.ui.screens.SetupWizardScreen
import com.goodgift.agentbridge.ui.screens.TasksScreen
import com.goodgift.agentbridge.ui.theme.GgdBridgeTheme
import com.goodgift.agentbridge.ui.theme.GgdOrange
import com.goodgift.agentbridge.ui.theme.GgdSurface
import com.goodgift.agentbridge.ui.theme.GgdTextMuted

private enum class BridgeTab(val label: String, val icon: ImageVector) {
    DASHBOARD("Home", Icons.Rounded.Dashboard),
    TASKS("Agent", Icons.Rounded.AutoAwesome),
    PAIR("Pair", Icons.Rounded.Link),
    PERMISSIONS("Access", Icons.Rounded.Security),
    SETTINGS("Settings", Icons.Rounded.Settings)
}

class MainActivity : ComponentActivity() {

    @OptIn(ExperimentalMaterial3Api::class)
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        BridgeController.init(this)
        val deepLinkAutoPaired = BridgeController.handlePairingDeepLink(intent?.dataString)

        setContent {
            GgdBridgeTheme {
                val uiState by BridgeController.uiState.collectAsStateWithLifecycle()
                var currentTab by remember { mutableStateOf(BridgeTab.DASHBOARD) }
                var agentSubTab by remember { mutableStateOf(AgentSubTab.CHAT) }
                var showActivityLog by remember { mutableStateOf(false) }
                var showSetupWizard by remember {
                    mutableStateOf(!deepLinkAutoPaired && !uiState.setupWizardCompleted && !uiState.isPaired)
                }

                val notificationLauncher = rememberLauncherForActivityResult(
                    contract = ActivityResultContracts.RequestPermission()
                ) {
                    BridgeController.refreshPermissions()
                }

                val recordAudioLauncher = rememberLauncherForActivityResult(
                    contract = ActivityResultContracts.RequestPermission()
                ) { granted ->
                    BridgeController.refreshPermissions()
                    if (granted) {
                        BridgeController.startLiveVoice()
                    }
                }

                val mediaProjectionLauncher = rememberLauncherForActivityResult(
                    contract = ActivityResultContracts.StartActivityForResult()
                ) { result ->
                    val data = result.data
                    if (result.resultCode == Activity.RESULT_OK && data != null) {
                        BridgeForegroundService.startMediaProjection(this, result.resultCode, data)
                    }
                    BridgeController.refreshPermissions()
                }

                LaunchedEffect(Unit) {
                    BridgeController.refreshPermissions()
                }

                if (showSetupWizard) {
                    SetupWizardScreen(
                        state = uiState,
                        onPair = { url, code, label ->
                            BridgeController.pairWithCode(url, code, label)
                        },
                        onOpenAccessibilitySettings = {
                            startActivity(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS))
                        },
                        onRequestNotifications = {
                            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                                notificationLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
                            }
                        },
                        onOpenBatterySettings = {
                            try {
                                startActivity(
                                    Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)
                                )
                            } catch (_: Exception) {
                                startActivity(
                                    Intent(
                                        Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                                        Uri.fromParts("package", packageName, null)
                                    )
                                )
                            }
                        },
                        onRequestScreenCapture = {
                            val consentIntent = BridgeController.screenCaptureManager.createConsentIntent()
                            mediaProjectionLauncher.launch(consentIntent)
                        },
                        onStopScreenCapture = {
                            BridgeController.screenCaptureManager.stop()
                            BridgeController.updateSettings { it.copy(screenCaptureOptIn = false) }
                        },
                        onRefreshPermissions = { BridgeController.refreshPermissions() },
                        onConnectNow = { BridgeController.startBridgeServiceAndConnect() },
                        onFinish = {
                            BridgeController.completeSetupWizard()
                            showSetupWizard = false
                            currentTab = BridgeTab.DASHBOARD
                        }
                    )
                } else if (showActivityLog) {
                    Scaffold(
                        topBar = {
                            TopAppBar(
                                title = { Text("Activity Log") },
                                navigationIcon = {
                                    IconButton(onClick = { showActivityLog = false }) {
                                        Icon(Icons.Rounded.ArrowBack, contentDescription = "Back")
                                    }
                                },
                                colors = TopAppBarDefaults.topAppBarColors(containerColor = GgdSurface)
                            )
                        }
                    ) { innerPadding ->
                        androidx.compose.foundation.layout.Box(modifier = Modifier.padding(innerPadding)) {
                            ActivityScreen(
                                entries = uiState.activityLog,
                                onClear = { BridgeController.clearActivityLog() }
                            )
                        }
                    }
                } else {
                    Scaffold(
                    bottomBar = {
                        NavigationBar(containerColor = GgdSurface) {
                            BridgeTab.entries.forEach { tab ->
                                NavigationBarItem(
                                    selected = currentTab == tab,
                                    onClick = { currentTab = tab },
                                    icon = { Icon(tab.icon, contentDescription = tab.label) },
                                    label = { Text(tab.label) },
                                    colors = NavigationBarItemDefaults.colors(
                                        selectedIconColor = GgdOrange,
                                        selectedTextColor = GgdOrange,
                                        unselectedIconColor = GgdTextMuted,
                                        unselectedTextColor = GgdTextMuted
                                    )
                                )
                            }
                        }
                    }
                ) { innerPadding ->
                    androidx.compose.foundation.layout.Box(modifier = Modifier.padding(innerPadding)) {
                        when (currentTab) {
                            BridgeTab.DASHBOARD -> DashboardScreen(
                                state = uiState,
                                onConnect = { BridgeController.startBridgeServiceAndConnect() },
                                onDisconnect = { BridgeController.disconnectBridge() },
                                onToggleEmergencyStop = {
                                    BridgeController.setEmergencyStop(!uiState.emergencyStopActive)
                                },
                                onNavigateToPair = { currentTab = BridgeTab.PAIR },
                                onNavigateToPermissions = { currentTab = BridgeTab.PERMISSIONS },
                                onOpenSetupWizard = { showSetupWizard = true },
                                onOpenChat = {
                                    agentSubTab = AgentSubTab.CHAT
                                    currentTab = BridgeTab.TASKS
                                },
                                onOpenVoice = {
                                    agentSubTab = AgentSubTab.VOICE
                                    currentTab = BridgeTab.TASKS
                                }
                            )

                            BridgeTab.TASKS -> TasksScreen(
                                state = uiState,
                                selectedSubTab = agentSubTab,
                                onSelectSubTab = { agentSubTab = it },
                                onSendChat = { text -> BridgeController.sendChatMessage(text) },
                                onClearChat = { BridgeController.clearChatHistory() },
                                onRespondVerification = { id, approved, reply ->
                                    BridgeController.respondToVerification(id, approved, reply)
                                },
                                onStartLiveVoice = {
                                    val granted = ContextCompat.checkSelfPermission(
                                        this@MainActivity,
                                        Manifest.permission.RECORD_AUDIO
                                    ) == PackageManager.PERMISSION_GRANTED
                                    if (granted) {
                                        BridgeController.startLiveVoice()
                                    } else {
                                        recordAudioLauncher.launch(Manifest.permission.RECORD_AUDIO)
                                    }
                                },
                                onStopLiveVoice = { BridgeController.stopLiveVoice() },
                                onToggleVoiceMute = { BridgeController.toggleLiveVoiceMute() },
                                onToggleVoiceSpeaker = { BridgeController.toggleLiveVoiceSpeaker() },
                                onSelectVoiceName = { voice -> BridgeController.selectLiveVoiceName(voice) },
                                onCreateTask = { goal, delayMinutes ->
                                    BridgeController.createTask(goal, delayMinutes = delayMinutes)
                                },
                                onControlTask = { id, action -> BridgeController.controlTask(id, action) },
                                onRefreshTasks = { BridgeController.refreshTasks() },
                                onVisionScan = { BridgeController.analyzeScreenWithVision() },
                                onTagScreen = { BridgeController.tagScreenNow() },
                                onClearTags = { BridgeController.clearScreenTags() },
                                onEmergencyStop = {
                                    BridgeController.setEmergencyStop(!uiState.emergencyStopActive)
                                },
                                onOpenActivityLog = { showActivityLog = true }
                            )

                            BridgeTab.PAIR -> PairDeviceScreen(
                                state = uiState,
                                onPair = { url, code, label ->
                                    BridgeController.pairWithCode(url, code, label)
                                },
                                onAutoPairLink = { raw ->
                                    BridgeController.handlePairingDeepLink(raw)
                                },
                                onDismissAutoPairBanner = {
                                    BridgeController.clearAutoPairBanner()
                                },
                                onOpenSetupWizard = { showSetupWizard = true }
                            )

                            BridgeTab.PERMISSIONS -> PermissionsScreen(
                                state = uiState,
                                onOpenAccessibilitySettings = {
                                    startActivity(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS))
                                },
                                onRequestNotifications = {
                                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                                        notificationLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
                                    }
                                },
                                onOpenBatterySettings = {
                                    try {
                                        startActivity(
                                            Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)
                                        )
                                    } catch (_: Exception) {
                                        startActivity(
                                            Intent(
                                                Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                                                Uri.fromParts("package", packageName, null)
                                            )
                                        )
                                    }
                                },
                                onRequestScreenCapture = {
                                    val consentIntent = BridgeController.screenCaptureManager.createConsentIntent()
                                    mediaProjectionLauncher.launch(consentIntent)
                                },
                                onStopScreenCapture = {
                                    BridgeController.screenCaptureManager.stop()
                                    BridgeController.updateSettings { it.copy(screenCaptureOptIn = false) }
                                },
                                onRefresh = { BridgeController.refreshPermissions() }
                            )

                            BridgeTab.SETTINGS -> SettingsScreen(
                                state = uiState,
                                onUpdateSettings = { BridgeController.updateSettings(it) },
                                onToggleEmergencyStop = {
                                    BridgeController.setEmergencyStop(!uiState.emergencyStopActive)
                                },
                                onUnpair = { BridgeController.unpairAndReset() },
                                onOpenSetupWizard = { showSetupWizard = true }
                            )
                        }
                    }
                }
                }
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        BridgeController.handlePairingDeepLink(intent.dataString)
    }

    override fun onResume() {
        super.onResume()
        BridgeController.refreshPermissions()
    }
}
