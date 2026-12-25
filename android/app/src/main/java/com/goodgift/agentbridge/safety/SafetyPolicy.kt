package com.goodgift.agentbridge.safety

import java.net.URI
import java.util.LinkedHashMap

data class SafetyDecision(
    val allowed: Boolean,
    val blockedReason: String? = null
)

/**
 * Pure Kotlin safety policy & validation layer for Android Mobile Bridge commands.
 * Matches server ANDROID_ALLOWED_COMMANDS and guards sensitive apps, fields, and actions.
 */
object SafetyPolicy {

    val ALLOWED_COMMANDS: Set<String> = setOf(
        "inspect_screen",
        "get_screen_text",
        "find_elements",
        "tap",
        "tap_coordinates",
        "swipe",
        "scroll",
        "input_text",
        "press_back",
        "press_home",
        "open_recents",
        "open_app",
        "open_url",
        "chrome_navigate",
        "chrome_get_page",
        "chrome_scroll",
        "chrome_click",
        "chrome_input",
        "request_screen_frame",
        "stop_screen_capture",
        "tag_screen",
        "clear_tags",
        "cursor_move",
        "cursor_hide",
        "edit_field",
        "device_info"
    )

    private val SENSITIVE_TEXT_REGEX = Regex(
        """\b(pay|payment|transfer|wire|withdraw|checkout|place order|confirm order|buy now|delete account|remove account|erase all|factory reset|uninstall|deactivate|revoke|send money|approve transfer)\b""",
        RegexOption.IGNORE_CASE
    )

    private val SENSITIVE_FIELD_REGEX = Regex(
        """(password|passcode|pin|cvv|cvc|card.?number|credit.?card|debit.?card|otp|one.?time|2fa|secret|api.?key|bvn|ssn)""",
        RegexOption.IGNORE_CASE
    )

    private val BLOCKED_FINANCIAL_PACKAGES: List<String> = listOf(
        "com.paypal",
        "com.venmo",
        "com.squareup.cash",
        "com.coinbase",
        "com.binance",
        "com.gtbank",
        "com.accessbank",
        "com.zenithbank",
        "com.firstbank",
        "com.uba",
        "com.kuda",
        "com.opay",
        "com.palmpay",
        "com.moniepoint",
        "com.flutterwave",
        "com.paystack",
        "com.google.android.apps.walletnfcrel",
        "com.samsung.android.spay"
    )

    fun isCommandAllowed(command: String): Boolean = ALLOWED_COMMANDS.contains(command)

    fun isSafeWebUrl(rawUrl: String): Boolean {
        val trimmed = rawUrl.trim()
        if (trimmed.isEmpty() || trimmed.length > 2048) return false
        return try {
            val uri = URI(trimmed)
            val scheme = uri.scheme?.lowercase()
            (scheme == "http" || scheme == "https") && !uri.host.isNullOrBlank()
        } catch (_: Exception) {
            false
        }
    }

    fun isSafeServerOrigin(rawOrigin: String): Boolean {
        val trimmed = rawOrigin.trim().trimEnd('/')
        return try {
            val uri = URI(trimmed)
            val scheme = uri.scheme?.lowercase() ?: return false
            val host = uri.host?.lowercase() ?: return false
            if (scheme == "https") return true
            scheme == "http" && (host == "localhost" || host == "127.0.0.1" || host == "10.0.2.2")
        } catch (_: Exception) {
            false
        }
    }

    fun isSensitivePackage(packageName: String?): Boolean {
        if (packageName.isNullOrBlank()) return false
        val lower = packageName.lowercase()
        if (BLOCKED_FINANCIAL_PACKAGES.any { lower.startsWith(it) }) return true
        return lower.contains(".bank") || lower.contains("wallet") || lower.contains("authenticator")
    }

    fun isSensitiveField(hint: String?, resourceId: String?, contentDesc: String?, isPassword: Boolean): Boolean {
        if (isPassword) return true
        val combined = listOfNotNull(hint, resourceId, contentDesc).joinToString(" ")
        return SENSITIVE_FIELD_REGEX.containsMatchIn(combined)
    }

    fun isSensitiveActionLabel(label: String?): Boolean {
        if (label.isNullOrBlank()) return false
        return SENSITIVE_TEXT_REGEX.containsMatchIn(label)
    }

    fun evaluateCommand(
        command: String,
        params: Map<String, Any?>,
        currentPackage: String?,
        emergencyStopActive: Boolean,
        confirmSensitiveActions: Boolean
    ): SafetyDecision {
        if (!isCommandAllowed(command)) {
            return SafetyDecision(false, "Command \"$command\" is not in the Android allowlist.")
        }

        if (emergencyStopActive && command != "device_info" && command != "stop_screen_capture") {
            return SafetyDecision(false, "Blocked because Emergency STOP is active on this device.")
        }

        if (command == "open_url" || command == "chrome_navigate") {
            val url = params["url"]?.toString().orEmpty()
            if (!isSafeWebUrl(url)) {
                return SafetyDecision(false, "Only valid http:// and https:// URLs are permitted.")
            }
        }

        if (command == "open_app") {
            val pkg = params["packageName"]?.toString().orEmpty().trim()
            if (pkg.isEmpty() || !pkg.matches(Regex("^[a-zA-Z0-9_.]+$"))) {
                return SafetyDecision(false, "Invalid Android package name.")
            }
            if (confirmSensitiveActions && isSensitivePackage(pkg)) {
                return SafetyDecision(false, "Blocked opening sensitive financial or authenticator app \"$pkg\".")
            }
        }

        val mutatingCommands = setOf("tap", "tap_coordinates", "input_text", "edit_field", "chrome_click", "chrome_input", "swipe")
        if (confirmSensitiveActions && command in mutatingCommands && isSensitivePackage(currentPackage)) {
            return SafetyDecision(false, "Blocked automated interaction inside sensitive app \"$currentPackage\".")
        }

        if (command == "tap" || command == "chrome_click") {
            val targetLabel = listOfNotNull(
                params["text"]?.toString(),
                params["contentDescription"]?.toString()
            ).joinToString(" ")
            if (confirmSensitiveActions && isSensitiveActionLabel(targetLabel)) {
                return SafetyDecision(
                    false,
                    "Blocked potentially sensitive action \"$targetLabel\" (financial, deletion, or irreversible)."
                )
            }
        }

        if (command == "input_text" || command == "edit_field" || command == "chrome_input") {
            val text = params["text"]?.toString().orEmpty()
            if (text.length > 4000) {
                return SafetyDecision(false, "Text input exceeds 4000-character safety limit.")
            }
            val targetHint = listOfNotNull(
                params["hint"]?.toString(),
                params["resourceId"]?.toString(),
                params["contentDescription"]?.toString(),
                params["fieldText"]?.toString()
            ).joinToString(" ")
            if (isSensitiveField(targetHint, null, null, false)) {
                return SafetyDecision(false, "Blocked entering text into password, OTP, or payment field.")
            }
        }

        return SafetyDecision(true)
    }

    fun normalizeCommandTimeoutMs(rawTimeout: Number?): Long {
        val value = rawTimeout?.toLong() ?: 15_000L
        return value.coerceIn(2_000L, 45_000L)
    }
}

/**
 * Bounded LRU deduplication guard preventing duplicate execution of replayed WebSocket command IDs.
 */
class DuplicateCommandGuard(private val maxEntries: Int = 256) {
    private val seen = object : LinkedHashMap<String, Long>(maxEntries, 0.75f, true) {
        override fun removeEldestEntry(eldest: MutableMap.MutableEntry<String, Long>?): Boolean {
            return size > maxEntries
        }
    }

    @Synchronized
    fun markAndCheckIsNew(requestId: String, nowMs: Long = System.currentTimeMillis()): Boolean {
        val clean = requestId.trim()
        if (clean.isEmpty()) return false
        if (seen.containsKey(clean)) return false
        seen[clean] = nowMs
        return true
    }

    @Synchronized
    fun clear() {
        seen.clear()
    }
}
