package com.goodgift.agentbridge.accessibility

import android.accessibilityservice.AccessibilityService
import android.accessibilityservice.GestureDescription
import android.content.Intent
import android.graphics.Path
import android.graphics.Rect
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.util.DisplayMetrics
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import com.goodgift.agentbridge.model.CommandExecutionResult
import com.goodgift.agentbridge.model.ScreenSnapshotMeta
import com.goodgift.agentbridge.safety.SafetyPolicy
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlin.coroutines.resume

/**
 * Genuine Android AccessibilityService for GGD Autonomous AI Agent.
 * Executes explicitly authorized actions using Android AccessibilityNodeInfo,
 * AccessibilityEvent, and GestureDescription APIs without continuous polling.
 */
class GgdAccessibilityService : AccessibilityService() {

    @Volatile
    var currentPackageName: String = ""
        private set

    @Volatile
    var currentActivityName: String = ""
        private set

    private var lastEventSentAtMs: Long = 0L

    override fun onServiceConnected() {
        super.onServiceConnected()
        instance = this
        onConnectionChanged?.invoke(true)
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        if (event == null) return
        val pkg = event.packageName?.toString().orEmpty()
        if (pkg.isBlank() || pkg == packageName) return

        val now = System.currentTimeMillis()
        val isWindowChange = event.eventType == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED
        if (!isWindowChange && (now - lastEventSentAtMs) < EVENT_THROTTLE_MS) {
            return
        }

        if (pkg != currentPackageName || isWindowChange) {
            currentPackageName = pkg
            currentActivityName = event.className?.toString().orEmpty()
        }

        lastEventSentAtMs = now
        val isChrome = isChromePackage(pkg)
        val title = event.contentDescription?.toString()
            ?: event.text?.firstOrNull()?.toString()
            ?: ""

        onScreenEvent?.invoke(
            ScreenSnapshotMeta(
                packageName = pkg,
                activityName = currentActivityName,
                windowTitle = title.take(120),
                isChrome = isChrome,
                elementCount = 0,
                updatedAtMs = now
            )
        )
    }

    override fun onInterrupt() {
        // Respect OS interrupt requests cleanly
    }

    override fun onDestroy() {
        super.onDestroy()
        if (instance === this) {
            instance = null
            onConnectionChanged?.invoke(false)
        }
    }

    suspend fun executeCommand(
        command: String,
        params: Map<String, Any?>,
        confirmSensitiveActions: Boolean
    ): CommandExecutionResult {
        return try {
            when (command) {
                "inspect_screen" -> inspectScreen(params)
                "get_screen_text" -> getScreenText(params)
                "find_elements" -> findElements(params)
                "tap" -> tapElement(params, confirmSensitiveActions)
                "tap_coordinates" -> tapCoordinates(params)
                "swipe" -> performSwipe(params)
                "scroll" -> performScroll(params)
                "input_text" -> inputText(params)
                "press_back" -> globalActionResult(GLOBAL_ACTION_BACK, "back")
                "press_home" -> globalActionResult(GLOBAL_ACTION_HOME, "home")
                "open_recents" -> globalActionResult(GLOBAL_ACTION_RECENTS, "recents")
                "open_app" -> openApp(params)
                "open_url" -> openUrl(params, preferChrome = false)
                "chrome_navigate" -> openUrl(params, preferChrome = true)
                "chrome_get_page" -> inspectChromePage(params)
                "chrome_scroll" -> performScroll(params)
                "chrome_click" -> tapElement(params, confirmSensitiveActions)
                "chrome_input" -> inputChromeText(params)
                else -> CommandExecutionResult(false, error = "Unsupported accessibility command: $command")
            }
        } catch (e: Exception) {
            CommandExecutionResult(false, error = e.message ?: "Accessibility action failed.")
        }
    }

    private fun inspectScreen(params: Map<String, Any?>): CommandExecutionResult {
        val root = rootInActiveWindow ?: return CommandExecutionResult(
            false,
            error = "No active window available from Android Accessibility."
        )
        val maxNodes = (params["maxElements"] as? Number)?.toInt()?.coerceIn(10, 200) ?: 100
        val maxTextLen = (params["maxTextLen"] as? Number)?.toInt()?.coerceIn(200, 8000) ?: 3500
        val (nodes, textExcerpt) = AccessibilityNodeSerializer.serializeTree(root, maxNodes, maxTextLen)
        val pkg = root.packageName?.toString().orEmpty().ifBlank { currentPackageName }

        return CommandExecutionResult(
            ok = true,
            result = mapOf(
                "packageName" to pkg,
                "activityName" to currentActivityName,
                "isChrome" to isChromePackage(pkg),
                "elementCount" to nodes.size,
                "textExcerpt" to textExcerpt,
                "elements" to nodes.map { it.toMap() }
            )
        )
    }

    private fun getScreenText(params: Map<String, Any?>): CommandExecutionResult {
        val root = rootInActiveWindow ?: return CommandExecutionResult(
            false,
            error = "No active window available."
        )
        val maxLen = (params["maxLen"] as? Number)?.toInt()?.coerceIn(200, 8000) ?: 5000
        val (_, text) = AccessibilityNodeSerializer.serializeTree(root, 160, maxLen)
        return CommandExecutionResult(
            ok = true,
            result = mapOf(
                "packageName" to root.packageName?.toString().orEmpty(),
                "text" to text
            )
        )
    }

    private fun findElements(params: Map<String, Any?>): CommandExecutionResult {
        val root = rootInActiveWindow ?: return CommandExecutionResult(
            false,
            error = "No active window available."
        )
        val (nodes, _) = AccessibilityNodeSerializer.serializeTree(root, 160, 1000)
        val textQuery = params["text"]?.toString()?.trim()?.lowercase().orEmpty()
        val descQuery = params["contentDescription"]?.toString()?.trim()?.lowercase().orEmpty()
        val idQuery = params["resourceId"]?.toString()?.trim()?.lowercase().orEmpty()
        val classQuery = params["className"]?.toString()?.trim()?.lowercase().orEmpty()

        val matched = nodes.filter { node ->
            val okText = textQuery.isEmpty() || node.text.lowercase().contains(textQuery) || node.hint.lowercase().contains(textQuery)
            val okDesc = descQuery.isEmpty() || node.contentDescription.lowercase().contains(descQuery)
            val okId = idQuery.isEmpty() || node.viewId.lowercase().contains(idQuery)
            val okClass = classQuery.isEmpty() || node.className.lowercase().contains(classQuery)
            okText && okDesc && okId && okClass
        }.take(40)

        return CommandExecutionResult(
            ok = true,
            result = mapOf(
                "count" to matched.size,
                "elements" to matched.map { it.toMap() }
            )
        )
    }

    private suspend fun tapElement(
        params: Map<String, Any?>,
        confirmSensitiveActions: Boolean
    ): CommandExecutionResult {
        val root = rootInActiveWindow ?: return CommandExecutionResult(
            false,
            error = "No active window available."
        )
        val node = AccessibilityNodeSerializer.findNode(
            root = root,
            text = params["text"]?.toString(),
            contentDescription = params["contentDescription"]?.toString(),
            resourceId = params["resourceId"]?.toString(),
            className = params["className"]?.toString(),
            exactMatch = params["exactMatch"] == true
        ) ?: return CommandExecutionResult(false, error = "Target UI element not found on screen.")

        val label = listOfNotNull(
            node.text?.toString(),
            node.contentDescription?.toString()
        ).joinToString(" ").trim()

        if (confirmSensitiveActions && SafetyPolicy.isSensitiveActionLabel(label)) {
            return CommandExecutionResult(
                false,
                error = "Blocked tapping sensitive element \"$label\"."
            )
        }

        // Try direct ACTION_CLICK walking clickable ancestors if needed
        var cursor: AccessibilityNodeInfo? = node
        var depth = 0
        while (cursor != null && depth < 4) {
            if (cursor.isClickable && cursor.performAction(AccessibilityNodeInfo.ACTION_CLICK)) {
                return CommandExecutionResult(
                    ok = true,
                    result = mapOf("clicked" to true, "method" to "action_click", "label" to label.take(100))
                )
            }
            cursor = cursor.parent
            depth += 1
        }

        // Fallback to gesture tap at element center bounds
        val rect = Rect()
        node.getBoundsInScreen(rect)
        if (rect.width() <= 0 || rect.height() <= 0) {
            return CommandExecutionResult(false, error = "Element is not clickable or has invalid bounds.")
        }
        val tapped = dispatchTapGesture(rect.centerX().toFloat(), rect.centerY().toFloat())
        return if (tapped) {
            CommandExecutionResult(
                ok = true,
                result = mapOf(
                    "clicked" to true,
                    "method" to "gesture_tap",
                    "x" to rect.centerX(),
                    "y" to rect.centerY(),
                    "label" to label.take(100)
                )
            )
        } else {
            CommandExecutionResult(false, error = "Gesture tap dispatch failed.")
        }
    }

    private suspend fun tapCoordinates(params: Map<String, Any?>): CommandExecutionResult {
        val x = (params["x"] as? Number)?.toFloat()
            ?: return CommandExecutionResult(false, error = "Missing numeric x coordinate.")
        val y = (params["y"] as? Number)?.toFloat()
            ?: return CommandExecutionResult(false, error = "Missing numeric y coordinate.")
        val metrics = resources.displayMetrics
        val clampedX = x.coerceIn(0f, metrics.widthPixels.toFloat())
        val clampedY = y.coerceIn(0f, metrics.heightPixels.toFloat())
        val ok = dispatchTapGesture(clampedX, clampedY)
        return if (ok) {
            CommandExecutionResult(true, mapOf("clicked" to true, "x" to clampedX, "y" to clampedY))
        } else {
            CommandExecutionResult(false, error = "Tap gesture cancelled or failed.")
        }
    }

    private suspend fun performSwipe(params: Map<String, Any?>): CommandExecutionResult {
        val metrics = resources.displayMetrics
        val w = metrics.widthPixels.toFloat()
        val h = metrics.heightPixels.toFloat()
        val startX = ((params["startX"] as? Number)?.toFloat() ?: (w * 0.5f)).coerceIn(0f, w)
        val startY = ((params["startY"] as? Number)?.toFloat() ?: (h * 0.72f)).coerceIn(0f, h)
        val endX = ((params["endX"] as? Number)?.toFloat() ?: (w * 0.5f)).coerceIn(0f, w)
        val endY = ((params["endY"] as? Number)?.toFloat() ?: (h * 0.28f)).coerceIn(0f, h)
        val durationMs = ((params["durationMs"] as? Number)?.toLong() ?: 320L).coerceIn(100L, 2000L)

        val ok = dispatchSwipeGesture(startX, startY, endX, endY, durationMs)
        return if (ok) {
            CommandExecutionResult(true, mapOf("swiped" to true, "durationMs" to durationMs))
        } else {
            CommandExecutionResult(false, error = "Swipe gesture cancelled or failed.")
        }
    }

    private suspend fun performScroll(params: Map<String, Any?>): CommandExecutionResult {
        val direction = params["direction"]?.toString()?.lowercase()?.trim() ?: "down"
        val root = rootInActiveWindow

        // For vertical scrolling, try accessibility scroll action first
        if (direction == "down" || direction == "up") {
            val scrollable = AccessibilityNodeSerializer.findScrollableNode(root)
            if (scrollable != null) {
                val action = if (direction == "down") {
                    AccessibilityNodeInfo.ACTION_SCROLL_FORWARD
                } else {
                    AccessibilityNodeInfo.ACTION_SCROLL_BACKWARD
                }
                if (scrollable.performAction(action)) {
                    return CommandExecutionResult(true, mapOf("scrolled" to true, "direction" to direction, "method" to "action_scroll"))
                }
            }
        }

        val metrics: DisplayMetrics = resources.displayMetrics
        val w = metrics.widthPixels.toFloat()
        val h = metrics.heightPixels.toFloat()
        val (sx, sy, ex, ey) = when (direction) {
            "up" -> listOf(w * 0.5f, h * 0.30f, w * 0.5f, h * 0.75f)
            "left" -> listOf(w * 0.20f, h * 0.5f, w * 0.80f, h * 0.5f)
            "right" -> listOf(w * 0.80f, h * 0.5f, w * 0.20f, h * 0.5f)
            else -> listOf(w * 0.5f, h * 0.75f, w * 0.5f, h * 0.30f)
        }
        val ok = dispatchSwipeGesture(sx, sy, ex, ey, 300L)
        return if (ok) {
            CommandExecutionResult(true, mapOf("scrolled" to true, "direction" to direction, "method" to "gesture"))
        } else {
            CommandExecutionResult(false, error = "Scroll gesture failed.")
        }
    }

    private fun inputText(params: Map<String, Any?>): CommandExecutionResult {
        val text = params["text"]?.toString()
            ?: return CommandExecutionResult(false, error = "Missing text parameter.")
        val root = rootInActiveWindow ?: return CommandExecutionResult(
            false,
            error = "No active window available."
        )

        val target = AccessibilityNodeSerializer.findNode(
            root = root,
            text = params["fieldText"]?.toString(),
            contentDescription = params["contentDescription"]?.toString(),
            resourceId = params["resourceId"]?.toString(),
            requireEditable = true
        ) ?: root.findFocus(AccessibilityNodeInfo.FOCUS_INPUT)
            ?: return CommandExecutionResult(false, error = "No editable text field found on screen.")

        val hint = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) target.hintText?.toString() else null
        if (SafetyPolicy.isSensitiveField(hint, target.viewIdResourceName, target.contentDescription?.toString(), target.isPassword)) {
            return CommandExecutionResult(
                false,
                error = "Blocked entering text into password, OTP, or payment field for safety."
            )
        }

        val args = Bundle().apply {
            putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, text)
        }
        target.performAction(AccessibilityNodeInfo.ACTION_FOCUS)
        val ok = target.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, args)
        return if (ok) {
            CommandExecutionResult(true, mapOf("typed" to true, "length" to text.length))
        } else {
            CommandExecutionResult(false, error = "Field rejected ACTION_SET_TEXT.")
        }
    }

    private fun inputChromeText(params: Map<String, Any?>): CommandExecutionResult {
        val root = rootInActiveWindow ?: return CommandExecutionResult(
            false,
            error = "No active Chrome window available."
        )
        if (!isChromePackage(root.packageName?.toString().orEmpty())) {
            return CommandExecutionResult(
                false,
                error = "Mobile Chrome is not currently in the foreground."
            )
        }
        return inputText(params)
    }

    private fun inspectChromePage(params: Map<String, Any?>): CommandExecutionResult {
        val root = rootInActiveWindow ?: return CommandExecutionResult(
            false,
            error = "No active window available."
        )
        val pkg = root.packageName?.toString().orEmpty()
        if (!isChromePackage(pkg)) {
            return CommandExecutionResult(
                false,
                error = "Mobile Chrome is not currently in the foreground (active: $pkg)."
            )
        }
        val urlNode = AccessibilityNodeSerializer.findNode(root, resourceId = "url_bar")
        val currentUrl = urlNode?.text?.toString().orEmpty()
        val maxNodes = (params["maxElements"] as? Number)?.toInt()?.coerceIn(10, 150) ?: 90
        val maxText = (params["maxTextLen"] as? Number)?.toInt()?.coerceIn(200, 6000) ?: 3500
        val (nodes, textExcerpt) = AccessibilityNodeSerializer.serializeTree(root, maxNodes, maxText)

        return CommandExecutionResult(
            ok = true,
            result = mapOf(
                "browser" to "chrome_android",
                "packageName" to pkg,
                "url" to currentUrl,
                "elementCount" to nodes.size,
                "textExcerpt" to textExcerpt,
                "elements" to nodes.map { it.toMap() },
                "note" to "Captured via Android Accessibility APIs (no desktop extension/DOM injection)."
            )
        )
    }

    private fun openApp(params: Map<String, Any?>): CommandExecutionResult {
        val pkg = params["packageName"]?.toString()?.trim().orEmpty()
        if (pkg.isEmpty()) return CommandExecutionResult(false, error = "Missing packageName.")
        val launchIntent = packageManager.getLaunchIntentForPackage(pkg)
            ?: return CommandExecutionResult(false, error = "App \"$pkg\" is not installed or launchable.")
        launchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        startActivity(launchIntent)
        return CommandExecutionResult(true, mapOf("opened" to true, "packageName" to pkg))
    }

    private fun openUrl(params: Map<String, Any?>, preferChrome: Boolean): CommandExecutionResult {
        val url = params["url"]?.toString()?.trim().orEmpty()
        if (!SafetyPolicy.isSafeWebUrl(url)) {
            return CommandExecutionResult(false, error = "Only http:// and https:// URLs are allowed.")
        }
        val intent = Intent(Intent.ACTION_VIEW, Uri.parse(url)).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            if (preferChrome) {
                setPackage(CHROME_PACKAGE)
            }
        }
        return try {
            startActivity(intent)
            CommandExecutionResult(true, mapOf("opened" to true, "url" to url, "chromeTargeted" to preferChrome))
        } catch (_: Exception) {
            if (preferChrome) {
                val fallback = Intent(Intent.ACTION_VIEW, Uri.parse(url)).apply {
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                startActivity(fallback)
                CommandExecutionResult(true, mapOf("opened" to true, "url" to url, "chromeTargeted" to false))
            } else {
                CommandExecutionResult(false, error = "No browser app could handle this URL.")
            }
        }
    }

    private fun globalActionResult(action: Int, name: String): CommandExecutionResult {
        val ok = performGlobalAction(action)
        return if (ok) {
            CommandExecutionResult(true, mapOf("action" to name, "executed" to true))
        } else {
            CommandExecutionResult(false, error = "System denied global action \"$name\".")
        }
    }

    private suspend fun dispatchTapGesture(x: Float, y: Float): Boolean =
        suspendCancellableCoroutine { cont ->
            val path = Path().apply { moveTo(x, y) }
            val stroke = GestureDescription.StrokeDescription(path, 0L, 60L)
            val gesture = GestureDescription.Builder().addStroke(stroke).build()
            val dispatched = dispatchGesture(
                gesture,
                object : GestureResultCallback() {
                    override fun onCompleted(gestureDescription: GestureDescription?) {
                        if (cont.isActive) cont.resume(true)
                    }

                    override fun onCancelled(gestureDescription: GestureDescription?) {
                        if (cont.isActive) cont.resume(false)
                    }
                },
                null
            )
            if (!dispatched && cont.isActive) cont.resume(false)
        }

    private suspend fun dispatchSwipeGesture(
        startX: Float,
        startY: Float,
        endX: Float,
        endY: Float,
        durationMs: Long
    ): Boolean = suspendCancellableCoroutine { cont ->
        val path = Path().apply {
            moveTo(startX, startY)
            lineTo(endX, endY)
        }
        val stroke = GestureDescription.StrokeDescription(path, 0L, durationMs)
        val gesture = GestureDescription.Builder().addStroke(stroke).build()
        val dispatched = dispatchGesture(
            gesture,
            object : GestureResultCallback() {
                override fun onCompleted(gestureDescription: GestureDescription?) {
                    if (cont.isActive) cont.resume(true)
                }

                override fun onCancelled(gestureDescription: GestureDescription?) {
                    if (cont.isActive) cont.resume(false)
                }
            },
            null
        )
        if (!dispatched && cont.isActive) cont.resume(false)
    }

    companion object {
        private const val EVENT_THROTTLE_MS = 650L
        private const val CHROME_PACKAGE = "com.android.chrome"

        @Volatile
        var instance: GgdAccessibilityService? = null
            private set

        var onConnectionChanged: ((Boolean) -> Unit)? = null
        var onScreenEvent: ((ScreenSnapshotMeta) -> Unit)? = null

        fun isChromePackage(pkg: String): Boolean {
            return pkg == CHROME_PACKAGE || pkg == "com.chrome.beta" || pkg == "com.chrome.dev"
        }
    }
}
