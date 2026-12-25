package com.goodgift.agentbridge

import com.goodgift.agentbridge.safety.DuplicateCommandGuard
import com.goodgift.agentbridge.safety.SafetyPolicy
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class SafetyPolicyTest {

    @Test
    fun allowlistPermitsExpectedCommandsAndBlocksUnknown() {
        assertTrue(SafetyPolicy.isCommandAllowed("inspect_screen"))
        assertTrue(SafetyPolicy.isCommandAllowed("chrome_get_page"))
        assertFalse(SafetyPolicy.isCommandAllowed("exec_shell"))
        assertFalse(SafetyPolicy.isCommandAllowed("read_sms"))
    }

    @Test
    fun urlValidationAllowsOnlyHttpAndHttps() {
        assertTrue(SafetyPolicy.isSafeWebUrl("https://goodgiftdigital.com/dashboard"))
        assertTrue(SafetyPolicy.isSafeWebUrl("http://example.com"))
        assertFalse(SafetyPolicy.isSafeWebUrl("javascript:alert(1)"))
        assertFalse(SafetyPolicy.isSafeWebUrl("file:///etc/passwd"))
        assertFalse(SafetyPolicy.isSafeWebUrl("intent://foo#Intent;end"))
    }

    @Test
    fun serverOriginRequiresHttpsOutsideLocalhost() {
        assertTrue(SafetyPolicy.isSafeServerOrigin("https://ais-dev.europe-west2.run.app"))
        assertTrue(SafetyPolicy.isSafeServerOrigin("http://localhost:3000"))
        assertTrue(SafetyPolicy.isSafeServerOrigin("http://10.0.2.2:3000"))
        assertFalse(SafetyPolicy.isSafeServerOrigin("http://example.com"))
    }

    @Test
    fun blocksSensitiveActionsAndEmergencyStop() {
        val emergencyDecision = SafetyPolicy.evaluateCommand(
            command = "tap",
            params = mapOf("text" to "Home"),
            currentPackage = "com.android.launcher",
            emergencyStopActive = true,
            confirmSensitiveActions = true
        )
        assertFalse(emergencyDecision.allowed)

        val infoAllowedDuringStop = SafetyPolicy.evaluateCommand(
            command = "device_info",
            params = emptyMap(),
            currentPackage = "com.android.launcher",
            emergencyStopActive = true,
            confirmSensitiveActions = true
        )
        assertTrue(infoAllowedDuringStop.allowed)

        val bankDecision = SafetyPolicy.evaluateCommand(
            command = "input_text",
            params = mapOf("text" to "1000"),
            currentPackage = "com.gtbank.mobile",
            emergencyStopActive = false,
            confirmSensitiveActions = true
        )
        assertFalse(bankDecision.allowed)

        val payTap = SafetyPolicy.evaluateCommand(
            command = "tap",
            params = mapOf("text" to "Transfer Money"),
            currentPackage = "com.example.shop",
            emergencyStopActive = false,
            confirmSensitiveActions = true
        )
        assertFalse(payTap.allowed)

        val passwordInput = SafetyPolicy.evaluateCommand(
            command = "input_text",
            params = mapOf("hint" to "Enter Password", "text" to "secret"),
            currentPackage = "com.android.chrome",
            emergencyStopActive = false,
            confirmSensitiveActions = true
        )
        assertFalse(passwordInput.allowed)
    }

    @Test
    fun duplicateCommandGuardRejectsReplaysAndEvictsOldest() {
        val guard = DuplicateCommandGuard(maxEntries = 3)
        assertTrue(guard.markAndCheckIsNew("cmd_1"))
        assertFalse(guard.markAndCheckIsNew("cmd_1"))
        assertTrue(guard.markAndCheckIsNew("cmd_2"))
        assertTrue(guard.markAndCheckIsNew("cmd_3"))
        assertTrue(guard.markAndCheckIsNew("cmd_4"))
        // cmd_1 evicted after 3 newer entries
        assertTrue(guard.markAndCheckIsNew("cmd_1"))
    }
}
