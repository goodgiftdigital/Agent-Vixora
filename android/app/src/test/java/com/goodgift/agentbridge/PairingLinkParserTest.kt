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
        assertEquals("Galaxy A16", parsed.label)
    }

    @Test
    fun rejectsUnsafeHttpServerInDeepLink() {
        val parsed = PairingLinkParser.parse(
            "vixora://pair?server=http%3A%2F%2Fevil.example.com&code=482910"
        )
        assertNull(parsed)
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

    @Test
    fun buildsLiveVoiceWebSocketUrl() {
        assertEquals(
            "wss://agentvixora.ai.studio/ws/live?client=android",
            com.goodgift.agentbridge.bridge.BridgeProtocol.toLiveVoiceWebSocketUrl("https://agentvixora.ai.studio/")
        )
    }

    @Test
    fun parsesChatSyncVerificationAndScheduledTasks() {
        val chatJson = org.json.JSONObject(
            """{"type":"chat_sync","messages":[{"id":"m1","role":"assistant","text":"Hi there!","channel":"voice","actionBadge":"Live Voice"}]}"""
        )
        val messages = com.goodgift.agentbridge.bridge.BridgeProtocol.parseChatSync(chatJson)
        assertEquals(1, messages.size)
        assertEquals("voice", messages[0].channel)
        assertEquals("Live Voice", messages[0].actionBadge)

        val verJson = org.json.JSONObject(
            """{"type":"verification_request","verification":{"id":"v1","question":"Send this reply?","options":["Send","Cancel"],"source":"task"}}"""
        )
        val verification = com.goodgift.agentbridge.bridge.BridgeProtocol.parseVerificationRequest(verJson)
        assertNotNull(verification)
        assertEquals("v1", verification!!.id)
        assertEquals(2, verification.options.size)

        val taskJson = org.json.JSONObject(
            """{"type":"tasks_sync","tasks":[{"id":"t1","goal":"Check email","status":"scheduled","scheduledFor":"2026-12-25T10:00:00.000Z","steps":[]}]}"""
        )
        val tasks = com.goodgift.agentbridge.bridge.BridgeProtocol.parseTasksSync(taskJson)
        assertEquals(1, tasks.size)
        assertEquals("scheduled", tasks[0].status)
        assertEquals("2026-12-25T10:00:00.000Z", tasks[0].scheduledFor)
    }
}
