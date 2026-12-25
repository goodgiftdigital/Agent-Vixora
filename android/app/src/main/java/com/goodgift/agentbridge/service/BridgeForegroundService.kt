package com.goodgift.agentbridge.service

import android.app.Notification
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import androidx.core.app.NotificationCompat
import com.goodgift.agentbridge.GgdBridgeApp
import com.goodgift.agentbridge.MainActivity
import com.goodgift.agentbridge.bridge.BridgeController
import com.goodgift.agentbridge.model.ConnectionState

/**
 * Android-compliant foreground service maintaining the secure bridge connection
 * with a persistent notification and instant Emergency STOP / Disconnect actions.
 */
class BridgeForegroundService : Service() {

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_EMERGENCY_STOP -> {
                BridgeController.setEmergencyStop(true)
                return START_STICKY
            }
            ACTION_DISCONNECT -> {
                BridgeController.disconnectBridge()
                stopSelf()
                return START_NOT_STICKY
            }
            ACTION_START_MEDIA_PROJECTION -> {
                val resultCode = intent.getIntExtra(EXTRA_RESULT_CODE, 0)
                val projectionData: Intent? = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    intent.getParcelableExtra(EXTRA_RESULT_DATA, Intent::class.java)
                } else {
                    @Suppress("DEPRECATION")
                    intent.getParcelableExtra(EXTRA_RESULT_DATA)
                }
                val notification = buildNotification(this)
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    startForeground(
                        NOTIFICATION_ID,
                        notification,
                        ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC or ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION
                    )
                } else {
                    startForeground(NOTIFICATION_ID, notification)
                }
                if (projectionData != null) {
                    BridgeController.updateSettings { it.copy(screenCaptureOptIn = true) }
                    BridgeController.screenCaptureManager.startFromConsent(resultCode, projectionData)
                }
                updateNotification(this)
                return START_STICKY
            }
        }

        val notification = buildNotification(this)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            val type = if (BridgeController.screenCaptureManager.isActive) {
                ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC or ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION
            } else {
                ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC
            }
            startForeground(NOTIFICATION_ID, notification, type)
        } else {
            startForeground(NOTIFICATION_ID, notification)
        }
        return START_STICKY
    }

    override fun onDestroy() {
        super.onDestroy()
        BridgeController.screenCaptureManager.stop()
    }

    companion object {
        const val NOTIFICATION_ID = 4107
        const val ACTION_EMERGENCY_STOP = "com.goodgift.agentbridge.ACTION_EMERGENCY_STOP"
        const val ACTION_DISCONNECT = "com.goodgift.agentbridge.ACTION_DISCONNECT"
        const val ACTION_START_MEDIA_PROJECTION = "com.goodgift.agentbridge.ACTION_START_MEDIA_PROJECTION"
        private const val EXTRA_RESULT_CODE = "result_code"
        private const val EXTRA_RESULT_DATA = "result_data"

        fun start(context: Context) {
            val intent = Intent(context, BridgeForegroundService::class.java)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                context.startForegroundService(intent)
            } else {
                context.startService(intent)
            }
        }

        fun startMediaProjection(context: Context, resultCode: Int, data: Intent) {
            val intent = Intent(context, BridgeForegroundService::class.java).apply {
                action = ACTION_START_MEDIA_PROJECTION
                putExtra(EXTRA_RESULT_CODE, resultCode)
                putExtra(EXTRA_RESULT_DATA, data)
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                context.startForegroundService(intent)
            } else {
                context.startService(intent)
            }
        }

        fun stop(context: Context) {
            context.stopService(Intent(context, BridgeForegroundService::class.java))
        }

        fun updateNotification(context: Context) {
            val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            manager.notify(NOTIFICATION_ID, buildNotification(context))
        }

        private fun buildNotification(context: Context): Notification {
            val state = BridgeController.uiState.value
            val statusText = when {
                state.emergencyStopActive -> "Emergency STOP active — all actions blocked"
                state.screenCaptureActive -> "Connected • Screen capture active"
                state.connectionState == ConnectionState.CONNECTED -> "Connected to Goodgift Digital AI Agent"
                state.connectionState == ConnectionState.RECONNECTING -> "Reconnecting to agent..."
                state.connectionState == ConnectionState.CONNECTING -> "Connecting to agent..."
                else -> "Agent bridge ready"
            }

            val openIntent = PendingIntent.getActivity(
                context,
                0,
                Intent(context, MainActivity::class.java),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )

            val stopIntent = PendingIntent.getService(
                context,
                1,
                Intent(context, BridgeForegroundService::class.java).apply { action = ACTION_EMERGENCY_STOP },
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )

            val disconnectIntent = PendingIntent.getService(
                context,
                2,
                Intent(context, BridgeForegroundService::class.java).apply { action = ACTION_DISCONNECT },
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )

            return NotificationCompat.Builder(context, GgdBridgeApp.CHANNEL_BRIDGE)
                .setSmallIcon(android.R.drawable.stat_sys_data_bluetooth)
                .setContentTitle("GGD Mobile Bridge")
                .setContentText(statusText)
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setPriority(NotificationCompat.PRIORITY_LOW)
                .setContentIntent(openIntent)
                .addAction(0, "STOP", stopIntent)
                .addAction(0, "Disconnect", disconnectIntent)
                .build()
        }
    }
}
