package com.goodgift.agentbridge

import com.goodgift.agentbridge.bridge.BackoffCalculator
import com.goodgift.agentbridge.bridge.BridgeProtocol
import com.goodgift.agentbridge.model.CommandExecutionResult
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class BridgeProtocolTest {

    @Test
    fun convertsHttpsAndHttpToWebSocketRoleAndroid() {
        assertEquals(
            "wss://agentvixora.ai.studio/ws/browser?role=android",
            BridgeProtocol.toWebSocketUrl("https://agentvixora.ai.studio")
        )
        assertEquals(
            "wss://example.run.app/ws/browser?role=android",
            BridgeProtocol.toWebSocketUrl("https://example.run.app/")
        )
        assertEquals(
            "ws://10.0.2.2:3000/ws/browser?role=android",
            BridgeProtocol.toWebSocketUrl("http://10.0.2.2:3000")
        )
    }

    @Test
    fun parsesCommandEnvelopeAndBuildsResult() {
        val raw = JSONObject(
            """{"type":"command","requestId":"acmd_123","command":"scroll","params":{"direction":"down"}}"""
        )
        val parsed = BridgeProtocol.parseCommand(raw)
        assertNotNull(parsed)
        assertEquals("acmd_123", parsed!!.requestId)
        assertEquals("scroll", parsed.command)
        assertEquals("down", parsed.params["direction"])

        assertNull(BridgeProtocol.parseCommand(JSONObject("""{"type":"ping"}""")))

        val resultJson = JSONObject(
            BridgeProtocol.buildCommandResult("acmd_123", CommandExecutionResult(true, mapOf("scrolled" to true)))
        )
        assertEquals("command_result", resultJson.getString("type"))
        assertEquals("acmd_123", resultJson.getString("requestId"))
        assertTrue(resultJson.getBoolean("ok"))
        assertTrue(resultJson.getJSONObject("result").getBoolean("scrolled"))
    }

    @Test
    fun exponentialBackoffGrowsCapsAndResets() {
        val backoff = BackoffCalculator(baseDelayMs = 2000L, maxDelayMs = 10000L, randomJitter = { 0.0 })
        assertEquals(2000L, backoff.nextDelayMs())
        assertEquals(4000L, backoff.nextDelayMs())
        assertEquals(8000L, backoff.nextDelayMs())
        assertEquals(10000L, backoff.nextDelayMs())
        backoff.reset()
        assertEquals(0, backoff.currentAttempt())
        assertEquals(2000L, backoff.nextDelayMs())
    }
}
