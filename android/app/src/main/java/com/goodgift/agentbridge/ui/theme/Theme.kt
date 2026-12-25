package com.goodgift.agentbridge.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

val GgdOrange = Color(0xFFE67E22)
val GgdOrangeDark = Color(0xFFCF6D17)
val GgdBackground = Color(0xFF0B0E14)
val GgdSurface = Color(0xFF131823)
val GgdSurfaceVariant = Color(0xFF1C2332)
val GgdBorder = Color(0xFF283146)
val GgdTextPrimary = Color(0xFFF3F6FA)
val GgdTextMuted = Color(0xFF94A3B8)
val GgdSuccess = Color(0xFF10B981)
val GgdWarning = Color(0xFFF59E0B)
val GgdDanger = Color(0xFFEF4444)

private val GgdDarkColorScheme = darkColorScheme(
    primary = GgdOrange,
    onPrimary = Color.White,
    primaryContainer = Color(0xFF3A220F),
    onPrimaryContainer = Color(0xFFFFD8B5),
    secondary = Color(0xFF38BDF8),
    onSecondary = Color(0xFF062030),
    background = GgdBackground,
    onBackground = GgdTextPrimary,
    surface = GgdSurface,
    onSurface = GgdTextPrimary,
    surfaceVariant = GgdSurfaceVariant,
    onSurfaceVariant = GgdTextMuted,
    error = GgdDanger,
    onError = Color.White,
    outline = GgdBorder
)

@Composable
fun GgdBridgeTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = GgdDarkColorScheme,
        content = content
    )
}
