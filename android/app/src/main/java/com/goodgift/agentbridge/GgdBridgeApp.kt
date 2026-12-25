package com.goodgift.agentbridge

import android.app.Application
import android.app.NotificationChannel
import android.app.NotificationManager
import android.os.Build
import com.goodgift.agentbridge.bridge.BridgeController

class GgdBridgeApp : Application() {

    override fun onCreate() {
        super.onCreate()
        createNotificationChannels()
        BridgeController.init(this)
    }

    private fun createNotificationChannels() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_BRIDGE,
                getString(R.string.notification_channel_bridge),
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = getString(R.string.notification_channel_bridge_desc)
                setShowBadge(false)
            }
            val manager = getSystemService(NotificationManager::class.java)
            manager.createNotificationChannel(channel)
        }
    }

    companion object {
        const val CHANNEL_BRIDGE = "ggd_bridge_connection"
    }
}
