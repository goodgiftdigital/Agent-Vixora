package com.goodgift.agentbridge

import com.goodgift.agentbridge.bridge.PairingLinkParser
import com.goodgift.agentbridge.model.DEFAULT_VIXORA_AGENT_URL
import com.goodgift.agentbridge.safety.SafetyPolicy
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class PairingLinkParserTest {

    @Test
    fun parsesFullDeepLink() {
        val parsed = PairingLinkParser.parse(
            "vixora://pair?server=https%3A%2F%2Fagentvixora.ai.studio&code=482910&label=Galaxy+A16"
        )
        assertNotNull(parsed)
        assertEquals("https://agentvixora.ai.studio", parsed!!.serverUrl)
        assertEquals("482910", parsed.code)
        assertEquals("Galaxy A16", parsed.deviceLabel)
    }

    @Test
    fun rejectsUnsafeHttpServerInDeepLink() {
        val parsed = PairingLinkParser.parse(
            "vixora://pair?server=http%3A%2F%2Fevil.example.com&code=482910"
        )
        assertNotNull(parsed)
        assertEquals(DEFAULT_VIXORA_AGENT_URL, parsed!!.serverUrl)
        assertEquals("482910", parsed.code)
    }

    @Test
    fun parsesPlainSixDigitCode() {
        val parsed = PairingLinkParser.parse(" 739104 ")
        assertNotNull(parsed)
        assertEquals("739104", parsed!!.code)
        assertEquals(DEFAULT_VIXORA_AGENT_URL, parsed.serverUrl)
    }

    @Test
    fun returnsNullForInvalidInput() {
        assertNull(PairingLinkParser.parse("hello world"))
        assertNull(PairingLinkParser.parse("vixora://pair?code=12"))
        assertNull(PairingLinkParser.parse("12345"))
    }

    @Test
    fun safetyPolicyAllowsNewOverlayAndEditCommandsButBlocksSensitiveFields() {
        assertTrue(SafetyPolicy.ALLOWED_COMMANDS.contains("tag_screen"))
        assertTrue(SafetyPolicy.ALLOWED_COMMANDS.contains("clear_tags"))
        assertTrue(SafetyPolicy.ALLOWED_COMMANDS.contains("cursor_move"))
        assertTrue(SafetyPolicy.ALLOWED_COMMANDS.contains("cursor_hide"))
        assertTrue(SafetyPolicy.ALLOWED_COMMANDS.contains("edit_field"))

        val blocked = SafetyPolicy.evaluateCommand(
            command = "edit_field",
            params = mapOf("fieldText" to "Enter OTP code", "text" to "123456"),
            currentPackage = "com.example.app",
            emergencyStopActive = false,
            confirmSensitiveActions = true
        )
        assertFalse(blocked.allowed)
    }
}
