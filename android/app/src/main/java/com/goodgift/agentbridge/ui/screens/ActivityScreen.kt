package com.goodgift.agentbridge.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.goodgift.agentbridge.model.ActivityEntry
import com.goodgift.agentbridge.model.ActivityStatus
import com.goodgift.agentbridge.ui.theme.GgdBorder
import com.goodgift.agentbridge.ui.theme.GgdDanger
import com.goodgift.agentbridge.ui.theme.GgdOrange
import com.goodgift.agentbridge.ui.theme.GgdSuccess
import com.goodgift.agentbridge.ui.theme.GgdSurface
import com.goodgift.agentbridge.ui.theme.GgdTextMuted
import com.goodgift.agentbridge.ui.theme.GgdWarning
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

@Composable
fun ActivityScreen(
    entries: List<ActivityEntry>,
    onClear: () -> Unit
) {
    val timeFormat = remember { SimpleDateFormat("HH:mm:ss", Locale.getDefault()) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column {
                Text(
                    text = "Activity Log",
                    style = MaterialTheme.typography.headlineSmall,
                    fontWeight = FontWeight.Bold
                )
                Text(
                    text = "${entries.size} recent bridge event(s)",
                    style = MaterialTheme.typography.bodySmall,
                    color = GgdTextMuted
                )
            }
            if (entries.isNotEmpty()) {
                OutlinedButton(onClick = onClear, border = BorderStroke(1.dp, GgdBorder)) {
                    Text("Clear")
                }
            }
        }

        if (entries.isEmpty()) {
            Card(
                colors = CardDefaults.cardColors(containerColor = GgdSurface),
                border = BorderStroke(1.dp, GgdBorder),
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                Text(
                    text = "No agent commands or bridge events recorded yet.",
                    style = MaterialTheme.typography.bodySmall,
                    color = GgdTextMuted,
                    modifier = Modifier.padding(18.dp)
                )
            }
        } else {
            LazyColumn(
                verticalArrangement = Arrangement.spacedBy(8.dp),
                modifier = Modifier.fillMaxSize()
            ) {
                items(entries, key = { it.id }) { entry ->
                    val statusColor = when (entry.status) {
                        ActivityStatus.OK -> GgdSuccess
                        ActivityStatus.BLOCKED -> GgdWarning
                        ActivityStatus.ERROR -> GgdDanger
                        ActivityStatus.INFO -> GgdOrange
                    }
                    Card(
                        colors = CardDefaults.cardColors(containerColor = GgdSurface),
                        border = BorderStroke(1.dp, GgdBorder),
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(
                            modifier = Modifier.padding(12.dp),
                            verticalArrangement = Arrangement.spacedBy(4.dp)
                        ) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Text(
                                    text = entry.action,
                                    style = MaterialTheme.typography.labelLarge,
                                    fontWeight = FontWeight.Bold,
                                    color = statusColor
                                )
                                Text(
                                    text = timeFormat.format(Date(entry.timestampMs)),
                                    style = MaterialTheme.typography.labelSmall,
                                    color = GgdTextMuted
                                )
                            }
                            Text(
                                text = entry.detail,
                                style = MaterialTheme.typography.bodySmall,
                                color = GgdTextMuted
                            )
                        }
                    }
                }
            }
        }
    }
}
