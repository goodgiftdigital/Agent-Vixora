package com.goodgift.agentbridge.bridge

import com.goodgift.agentbridge.model.DEFAULT_VIXORA_AGENT_URL
import com.goodgift.agentbridge.safety.SafetyPolicy
import java.net.URI
import java.net.URLDecoder

data class ParsedPairingLink(
    val serverUrl: String,
    val code: String,
    val label: String = ""
)

/**
 * Pure Kotlin parser for zero-typing Vixora deep links (vixora://pair?server=...&code=...&label=...)
 * and clipboard 6-digit pairing codes.
 */
object PairingLinkParser {

    fun parse(rawInput: String?): ParsedPairingLink? {
        val raw = rawInput?.trim().orEmpty()
        if (raw.isEmpty()) return null

        // Plain 6-digit code fallback (uses built-in https://agentvixora.ai.studio)
        if (raw.matches(Regex("^\\d{6}$"))) {
            return ParsedPairingLink(
                serverUrl = DEFAULT_VIXORA_AGENT_URL,
                code = raw
            )
        }

        return try {
            val uri = URI(raw)
            val scheme = uri.scheme?.lowercase().orEmpty()
            val host = uri.host?.lowercase().orEmpty()
            if (scheme != "vixora" || host != "pair") return null

            val params = parseQueryParams(uri.rawQuery.orEmpty())
            val rawServer = params["server"]?.trim()?.trimEnd('/').orEmpty()
                .ifBlank { DEFAULT_VIXORA_AGENT_URL }
            val code = params["code"]?.trim().orEmpty()
            val label = params["label"]?.trim().orEmpty().take(60)

            if (!SafetyPolicy.isSafeServerOrigin(rawServer)) return null
            if (!code.matches(Regex("^\\d{6}$"))) return null

            ParsedPairingLink(
                serverUrl = rawServer,
                code = code,
                label = label
            )
        } catch (_: Exception) {
            null
        }
    }

    private fun parseQueryParams(rawQuery: String): Map<String, String> {
        if (rawQuery.isBlank()) return emptyMap()
        val result = mutableMapOf<String, String>()
        for (pair in rawQuery.split('&')) {
            val idx = pair.indexOf('=')
            if (idx <= 0) continue
            val key = URLDecoder.decode(pair.substring(0, idx), "UTF-8")
            val value = URLDecoder.decode(pair.substring(idx + 1), "UTF-8")
            result[key] = value
        }
        return result
    }
}
