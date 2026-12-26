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
import kotlinx.coroutines.delay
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
    private var cursorOverlay: AgentCursorOverlay? = null

    @Volatile
    private var lastSerializedNodes: List<SerializedNode> = emptyList()

    override fun onServiceConnected() {
        super.onServiceConnected()
        instance = this
        cursorOverlay = AgentCursorOverlay(this).also { it.attach() }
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
            if (isWindowChange) {
                cursorOverlay?.clearTags()
            }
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
        cursorOverlay?.clearAll()
    }

    override fun onDestroy() {
        super.onDestroy()
        cursorOverlay?.detach()
        cursorOverlay = null
        if (instance === this) {
            instance = null
            onConnectionChanged?.invoke(false)
        }
    }

    fun clearOverlays() {
        cursorOverlay?.clearAll()
    }

    fun clearTagsOverlay() {
        cursorOverlay?.clearTags()
    }

    fun hideCursorOverlay() {
        cursorOverlay?.hideCursor()
    }

    suspend fun executeCommand(
        command: String,
        params: Map<String, Any?>,
        confirmSensitiveActions: Boolean,
        showVisualCursor: Boolean = true,
        showScreenTags: Boolean = true
    ): CommandExecutionResult {
        return try {
            when (command) {
                "inspect_screen" -> inspectScreen(params)
                "tag_screen" -> tagScreen(params, showScreenTags)
                "clear_tags" -> {
                    cursorOverlay?.clearTags()
                    CommandExecutionResult(true, mapOf("cleared" to true))
                }
                "cursor_move" -> moveCursorCommand(params, showVisualCursor)
                "cursor_hide" -> {
                    cursorOverlay?.hideCursor()
                    CommandExecutionResult(true, mapOf("hidden" to true))
                }
                "get_screen_text" -> getScreenText(params)
                "find_elements" -> findElements(params)
                "tap" -> tapElement(params, confirmSensitiveActions, showVisualCursor)
                "tap_coordinates" -> tapCoordinates(params, showVisualCursor)
                "swipe" -> performSwipe(params, showVisualCursor)
                "scroll" -> performScroll(params, showVisualCursor)
                "input_text" -> inputText(params, showVisualCursor)
                "edit_field" -> editField(params, showVisualCursor)
                "press_back" -> {
                    if (showVisualCursor) showActionPill("Back")
                    globalActionResult(GLOBAL_ACTION_BACK, "back")
                }
                "press_home" -> {
                    if (showVisualCursor) showActionPill("Home")
                    globalActionResult(GLOBAL_ACTION_HOME, "home")
                }
                "open_recents" -> {
                    if (showVisualCursor) showActionPill("Recents")
                    globalActionResult(GLOBAL_ACTION_RECENTS, "recents")
                }
                "open_app" -> openApp(params)
                "open_url" -> openUrl(params, preferChrome = false)
                "chrome_navigate" -> openUrl(params, preferChrome = true)
                "chrome_get_page" -> inspectChromePage(params)
                "chrome_scroll" -> performScroll(params, showVisualCursor)
                "chrome_click" -> tapElement(params, confirmSensitiveActions, showVisualCursor)
                "chrome_input" -> inputChromeText(params, showVisualCursor)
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
        lastSerializedNodes = nodes
        val pkg = root.packageName?.toString().orEmpty().ifBlank { currentPackageName }
        val meta = AccessibilityNodeSerializer.computeScreenMeta(nodes, textExcerpt, pkg)

        return CommandExecutionResult(
            ok = true,
            result = mapOf(
                "packageName" to pkg,
                "activityName" to currentActivityName,
                "isChrome" to isChromePackage(pkg),
                "elementCount" to nodes.size,
                "textExcerpt" to textExcerpt,
                "textHash" to meta.textHash,
                "warnings" to meta.warnings,
                "elements" to nodes.map { it.toMap() }
            )
        )
    }

    private fun tagScreen(params: Map<String, Any?>, showScreenTags: Boolean): CommandExecutionResult {
        val root = rootInActiveWindow ?: return CommandExecutionResult(
            false,
            error = "No active window available from Android Accessibility."
        )
        val maxNodes = (params["maxElements"] as? Number)?.toInt()?.coerceIn(10, 120) ?: 90
        val maxTags = (params["maxTags"] as? Number)?.toInt()?.coerceIn(5, 45) ?: 40
        val maxTextLen = (params["maxTextLen"] as? Number)?.toInt()?.coerceIn(200, 6000) ?: 3200
        val (nodes, textExcerpt) = AccessibilityNodeSerializer.serializeTree(root, maxNodes, maxTextLen)
        lastSerializedNodes = nodes
        val pkg = root.packageName?.toString().orEmpty().ifBlank { currentPackageName }
        val meta = AccessibilityNodeSerializer.computeScreenMeta(nodes, textExcerpt, pkg)

        val metrics = resources.displayMetrics
        val tagNodes = nodes.filter { n ->
            val l = n.bounds["left"] ?: 0
            val t = n.bounds["top"] ?: 0
            val r = n.bounds["right"] ?: 0
            val b = n.bounds["bottom"] ?: 0
            val onScreen = r > 0 && b > 0 && l < metrics.widthPixels && t < metrics.heightPixels
            val interactive = n.clickable || n.editable || (n.text.isNotBlank() && n.enabled)
            onScreen && interactive && !n.sensitive
        }.take(maxTags)

        val overlayBoxes = tagNodes.map { n ->
            val label = n.text.ifBlank { n.contentDescription }.ifBlank { n.hint }.ifBlank { n.className }
            OverlayTagBox(
                id = n.id,
                left = (n.bounds["left"] ?: 0).toFloat(),
                top = (n.bounds["top"] ?: 0).toFloat(),
                right = (n.bounds["right"] ?: 0).toFloat(),
                bottom = (n.bounds["bottom"] ?: 0).toFloat(),
                label = label.take(24),
                editable = n.editable
            )
        }

        if (showScreenTags && params["showOverlay"] != false) {
            cursorOverlay?.showTags(overlayBoxes)
        }

        return CommandExecutionResult(
            ok = true,
            result = mapOf(
                "packageName" to pkg,
                "activityName" to currentActivityName,
                "isChrome" to isChromePackage(pkg),
                "tagCount" to overlayBoxes.size,
                "overlayDrawn" to (showScreenTags && params["showOverlay"] != false),
                "elementCount" to nodes.size,
                "textExcerpt" to textExcerpt,
                "textHash" to meta.textHash,
                "warnings" to meta.warnings,
                "elements" to tagNodes.map { it.toMap() },
                "screenWidth" to metrics.widthPixels,
                "screenHeight" to metrics.heightPixels
            )
        )
    }

    private fun moveCursorCommand(params: Map<String, Any?>, showVisualCursor: Boolean): CommandExecutionResult {
        if (!showVisualCursor) {
            return CommandExecutionResult(true, mapOf("moved" to false, "reason" to "Visual cursor disabled in settings."))
        }
        val tagIdx = parseTagIndex(params)
        val label = params["label"]?.toString()?.trim().orEmpty().ifBlank { "Vixora" }
        val ripple = params["ripple"] == true
        val state = params["state"]?.toString()?.trim().orEmpty()
            .ifBlank { if (ripple) "clicking" else "moving" }

        var boxLeft = (params["boxLeft"] as? Number)?.toFloat() ?: -1f
        var boxTop = (params["boxTop"] as? Number)?.toFloat() ?: -1f
        var boxRight = (params["boxRight"] as? Number)?.toFloat() ?: -1f
        var boxBottom = (params["boxBottom"] as? Number)?.toFloat() ?: -1f

        val coords = if (tagIdx != null) {
            val cached = lastSerializedNodes.firstOrNull { it.id == tagIdx }
                ?: return CommandExecutionResult(false, error = "Tag #$tagIdx not found. Run tag_screen first.")
            val bl = (cached.bounds["left"] ?: 0).toFloat()
            val bt = (cached.bounds["top"] ?: 0).toFloat()
            val br = (cached.bounds["right"] ?: 0).toFloat()
            val bb = (cached.bounds["bottom"] ?: 0).toFloat()
            if (boxRight <= boxLeft || boxBottom <= boxTop) {
                boxLeft = bl
                boxTop = bt
                boxRight = br
                boxBottom = bb
            }
            ((bl + br) / 2f) to ((bt + bb) / 2f)
        } else {
            val x = (params["x"] as? Number)?.toFloat()
                ?: return CommandExecutionResult(false, error = "Provide x/y coordinates or tag index.")
            val y = (params["y"] as? Number)?.toFloat()
                ?: return CommandExecutionResult(false, error = "Provide x/y coordinates or tag index.")
            x to y
        }

        val metrics = resources.displayMetrics
        val cx = coords.first.coerceIn(0f, metrics.widthPixels.toFloat())
        val cy = coords.second.coerceIn(0f, metrics.heightPixels.toFloat())
        cursorOverlay?.moveCursorTo(
            x = cx,
            y = cy,
            label = label,
            ripple = ripple,
            state = state,
            boxLeft = boxLeft,
            boxTop = boxTop,
            boxRight = boxRight,
            boxBottom = boxBottom
        )
        return CommandExecutionResult(true, mapOf("moved" to true, "x" to cx, "y" to cy, "label" to label, "state" to state))
    }

    private fun showActionPill(label: String) {
        val metrics = resources.displayMetrics
        cursorOverlay?.moveCursorTo(metrics.widthPixels * 0.5f, metrics.heightPixels * 0.14f, label, ripple = false)
    }

    private fun parseTagIndex(params: Map<String, Any?>): Int? {
        val raw = params["tag"] ?: params["index"] ?: return null
        return when (raw) {
            is Number -> raw.toInt()
            is String -> raw.trim().removePrefix("#").toIntOrNull()
            else -> null
        }
    }

    private fun findLiveNodeForTag(root: AccessibilityNodeInfo, tagIdx: Int): AccessibilityNodeInfo? {
        val cached = lastSerializedNodes.firstOrNull { it.id == tagIdx } ?: return null
        val targetLeft = cached.bounds["left"] ?: return null
        val targetTop = cached.bounds["top"] ?: return null
        val targetRight = cached.bounds["right"] ?: return null
        val targetBottom = cached.bounds["bottom"] ?: return null
        val rect = Rect()

        var bestNode: AccessibilityNodeInfo? = null
        var bestScore = Int.MAX_VALUE

        fun visit(node: AccessibilityNodeInfo?, depth: Int) {
            if (node == null || depth > 18) return
            node.getBoundsInScreen(rect)
            val diff = kotlin.math.abs(rect.left - targetLeft) +
                kotlin.math.abs(rect.top - targetTop) +
                kotlin.math.abs(rect.right - targetRight) +
                kotlin.math.abs(rect.bottom - targetBottom)
            if (diff < bestScore) {
                val classMatches = cached.className.isBlank() ||
                    node.className?.toString()?.endsWith(cached.className) == true
                if (diff <= 16 && (classMatches || node.isEditable == cached.editable)) {
                    bestScore = diff
                    bestNode = node
                }
            }
            for (i in 0 until node.childCount) {
                visit(node.getChild(i), depth + 1)
            }
        }
        visit(root, 0)
        return bestNode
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
        confirmSensitiveActions: Boolean,
        showVisualCursor: Boolean = true
    ): CommandExecutionResult {
        val root = rootInActiveWindow ?: return CommandExecutionResult(
            false,
            error = "No active window available."
        )
        val tagIdx = parseTagIndex(params)
        val node = if (tagIdx != null) {
            findLiveNodeForTag(root, tagIdx)
        } else {
            AccessibilityNodeSerializer.findNode(
                root = root,
                text = params["text"]?.toString(),
                contentDescription = params["contentDescription"]?.toString(),
                resourceId = params["resourceId"]?.toString(),
                className = params["className"]?.toString(),
                exactMatch = params["exactMatch"] == true
            )
        } ?: return CommandExecutionResult(
            false,
            error = if (tagIdx != null) "Tagged element #$tagIdx not found on screen." else "Target UI element not found on screen."
        )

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

        val rect = Rect()
        node.getBoundsInScreen(rect)
        if (showVisualCursor && rect.width() > 0 && rect.height() > 0) {
            val pill = if (label.isNotBlank()) "Tap: ${label.take(18)}" else if (tagIdx != null) "Tap #$tagIdx" else "Tap"
            cursorOverlay?.moveCursorTo(
                x = rect.centerX().toFloat(),
                y = rect.centerY().toFloat(),
                label = pill,
                ripple = true,
                state = "clicking",
                boxLeft = rect.left.toFloat(),
                boxTop = rect.top.toFloat(),
                boxRight = rect.right.toFloat(),
                boxBottom = rect.bottom.toFloat()
            )
            delay(280L)
        }

        // Try direct ACTION_CLICK walking clickable ancestors if needed
        var cursor: AccessibilityNodeInfo? = node
        var depth = 0
        while (cursor != null && depth < 4) {
            if (cursor.isClickable && cursor.performAction(AccessibilityNodeInfo.ACTION_CLICK)) {
                delay(300L)
                return CommandExecutionResult(
                    ok = true,
                    result = mapOf(
                        "clicked" to true,
                        "method" to "action_click",
                        "tag" to tagIdx,
                        "label" to label.take(100)
                    )
                )
            }
            cursor = cursor.parent
            depth += 1
        }

        // Fallback to gesture tap at element center bounds
        if (rect.width() <= 0 || rect.height() <= 0) {
            return CommandExecutionResult(false, error = "Element is not clickable or has invalid bounds.")
        }
        val tapped = dispatchTapGesture(rect.centerX().toFloat(), rect.centerY().toFloat())
        return if (tapped) {
            delay(300L)
            CommandExecutionResult(
                ok = true,
                result = mapOf(
                    "clicked" to true,
                    "method" to "gesture_tap",
                    "tag" to tagIdx,
                    "x" to rect.centerX(),
                    "y" to rect.centerY(),
                    "label" to label.take(100)
                )
            )
        } else {
            CommandExecutionResult(false, error = "Gesture tap dispatch failed.")
        }
    }

    private suspend fun tapCoordinates(
        params: Map<String, Any?>,
        showVisualCursor: Boolean = true
    ): CommandExecutionResult {
        val x = (params["x"] as? Number)?.toFloat()
            ?: return CommandExecutionResult(false, error = "Missing numeric x coordinate.")
        val y = (params["y"] as? Number)?.toFloat()
            ?: return CommandExecutionResult(false, error = "Missing numeric y coordinate.")
        val metrics = resources.displayMetrics
        val clampedX = x.coerceIn(0f, metrics.widthPixels.toFloat())
        val clampedY = y.coerceIn(0f, metrics.heightPixels.toFloat())
        if (showVisualCursor) {
            cursorOverlay?.moveCursorTo(
                x = clampedX,
                y = clampedY,
                label = params["label"]?.toString()?.take(20) ?: "Tap",
                ripple = true,
                state = "clicking"
            )
            delay(220L)
        }
        val ok = dispatchTapGesture(clampedX, clampedY)
        return if (ok) {
            delay(280L)
            CommandExecutionResult(true, mapOf("clicked" to true, "x" to clampedX, "y" to clampedY))
        } else {
            CommandExecutionResult(false, error = "Tap gesture cancelled or failed.")
        }
    }

    private suspend fun performSwipe(
        params: Map<String, Any?>,
        showVisualCursor: Boolean = true
    ): CommandExecutionResult {
        val metrics = resources.displayMetrics
        val w = metrics.widthPixels.toFloat()
        val h = metrics.heightPixels.toFloat()
        val startX = ((params["startX"] as? Number)?.toFloat() ?: (w * 0.5f)).coerceIn(0f, w)
        val startY = ((params["startY"] as? Number)?.toFloat() ?: (h * 0.72f)).coerceIn(0f, h)
        val endX = ((params["endX"] as? Number)?.toFloat() ?: (w * 0.5f)).coerceIn(0f, w)
        val endY = ((params["endY"] as? Number)?.toFloat() ?: (h * 0.28f)).coerceIn(0f, h)
        val durationMs = ((params["durationMs"] as? Number)?.toLong() ?: 320L).coerceIn(100L, 2000L)

        if (showVisualCursor) {
            cursorOverlay?.showSwipeTrail(startX, startY, endX, endY, "Swipe")
        }
        val ok = dispatchSwipeGesture(startX, startY, endX, endY, durationMs)
        return if (ok) {
            delay(280L)
            CommandExecutionResult(true, mapOf("swiped" to true, "durationMs" to durationMs))
        } else {
            CommandExecutionResult(false, error = "Swipe gesture cancelled or failed.")
        }
    }

    private suspend fun performScroll(
        params: Map<String, Any?>,
        showVisualCursor: Boolean = true
    ): CommandExecutionResult {
        val direction = params["direction"]?.toString()?.lowercase()?.trim() ?: "down"
        val root = rootInActiveWindow
        val metrics: DisplayMetrics = resources.displayMetrics
        val w = metrics.widthPixels.toFloat()
        val h = metrics.heightPixels.toFloat()
        val (sx, sy, ex, ey) = when (direction) {
            "up" -> listOf(w * 0.5f, h * 0.30f, w * 0.5f, h * 0.75f)
            "left" -> listOf(w * 0.20f, h * 0.5f, w * 0.80f, h * 0.5f)
            "right" -> listOf(w * 0.80f, h * 0.5f, w * 0.20f, h * 0.5f)
            else -> listOf(w * 0.5f, h * 0.75f, w * 0.5f, h * 0.30f)
        }

        if (showVisualCursor) {
            cursorOverlay?.showSwipeTrail(sx, sy, ex, ey, "Scroll $direction")
        }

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
                    delay(260L)
                    return CommandExecutionResult(true, mapOf("scrolled" to true, "direction" to direction, "method" to "action_scroll"))
                }
            }
        }

        val ok = dispatchSwipeGesture(sx, sy, ex, ey, 300L)
        return if (ok) {
            delay(280L)
            CommandExecutionResult(true, mapOf("scrolled" to true, "direction" to direction, "method" to "gesture"))
        } else {
            CommandExecutionResult(false, error = "Scroll gesture failed.")
        }
    }

    private suspend fun typeProgressively(
        target: AccessibilityNodeInfo,
        finalText: String,
        prefix: String = ""
    ): Boolean {
        val total = finalText.length
        if (total == 0 || finalText.length <= prefix.length) {
            val args = Bundle().apply {
                putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, finalText)
            }
            return target.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, args)
        }

        val deltaLen = finalText.length - prefix.length
        val steps = if (deltaLen <= 48) {
            val chunkSize = when {
                deltaLen <= 12 -> 2
                deltaLen <= 28 -> 3
                else -> 4
            }
            val indices = mutableListOf<Int>()
            var pos = prefix.length + chunkSize
            while (pos < finalText.length) {
                indices.add(pos)
                pos += chunkSize
            }
            indices.add(finalText.length)
            indices
        } else {
            listOf(
                prefix.length + (deltaLen * 0.25f).toInt(),
                prefix.length + (deltaLen * 0.55f).toInt(),
                prefix.length + (deltaLen * 0.82f).toInt(),
                finalText.length
            ).distinct()
        }

        var lastOk = false
        for ((i, endIdx) in steps.withIndex()) {
            val partial = finalText.substring(0, endIdx.coerceAtMost(finalText.length))
            val args = Bundle().apply {
                putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, partial)
            }
            lastOk = target.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, args)
            if (!lastOk) {
                val fallbackArgs = Bundle().apply {
                    putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, finalText)
                }
                return target.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, fallbackArgs)
            }
            if (i < steps.lastIndex) {
                delay(if (deltaLen <= 48) (38L + (i % 3) * 14L) else 75L)
            }
        }
        return lastOk
    }

    private suspend fun inputText(
        params: Map<String, Any?>,
        showVisualCursor: Boolean = true
    ): CommandExecutionResult {
        val text = params["text"]?.toString()
            ?: return CommandExecutionResult(false, error = "Missing text parameter.")
        val root = rootInActiveWindow ?: return CommandExecutionResult(
            false,
            error = "No active window available."
        )

        val tagIdx = parseTagIndex(params)
        val target = (if (tagIdx != null) findLiveNodeForTag(root, tagIdx) else null)
            ?: AccessibilityNodeSerializer.findNode(
                root = root,
                text = params["fieldText"]?.toString(),
                contentDescription = params["contentDescription"]?.toString(),
                resourceId = params["resourceId"]?.toString(),
                requireEditable = true
            )
            ?: root.findFocus(AccessibilityNodeInfo.FOCUS_INPUT)
            ?: return CommandExecutionResult(false, error = "No editable text field found on screen.")

        val hint = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) target.hintText?.toString() else null
        if (SafetyPolicy.isSensitiveField(hint, target.viewIdResourceName, target.contentDescription?.toString(), target.isPassword)) {
            return CommandExecutionResult(
                false,
                error = "Blocked entering text into password, OTP, or payment field for safety."
            )
        }

        val rect = Rect()
        target.getBoundsInScreen(rect)
        if (showVisualCursor && rect.width() > 0 && rect.height() > 0) {
            cursorOverlay?.moveCursorTo(
                x = rect.centerX().toFloat(),
                y = rect.centerY().toFloat(),
                label = "Typing...",
                ripple = true,
                state = "typing",
                boxLeft = rect.left.toFloat(),
                boxTop = rect.top.toFloat(),
                boxRight = rect.right.toFloat(),
                boxBottom = rect.bottom.toFloat()
            )
            delay(200L)
        }

        target.performAction(AccessibilityNodeInfo.ACTION_FOCUS)
        val ok = typeProgressively(target, text)
        return if (ok) {
            delay(220L)
            CommandExecutionResult(true, mapOf("typed" to true, "length" to text.length, "tag" to tagIdx))
        } else {
            CommandExecutionResult(false, error = "Field rejected ACTION_SET_TEXT.")
        }
    }

    private suspend fun editField(
        params: Map<String, Any?>,
        showVisualCursor: Boolean = true
    ): CommandExecutionResult {
        val root = rootInActiveWindow ?: return CommandExecutionResult(
            false,
            error = "No active window available."
        )
        val mode = params["mode"]?.toString()?.lowercase()?.trim().orEmpty().ifBlank { "replace" }
        val newText = params["text"]?.toString().orEmpty()
        if (mode != "clear" && newText.isEmpty() && !params.containsKey("text")) {
            return CommandExecutionResult(false, error = "Missing text parameter for edit_field.")
        }

        val tagIdx = parseTagIndex(params)
        val target = (if (tagIdx != null) findLiveNodeForTag(root, tagIdx) else null)
            ?: AccessibilityNodeSerializer.findNode(
                root = root,
                text = params["fieldText"]?.toString() ?: params["hint"]?.toString(),
                contentDescription = params["contentDescription"]?.toString(),
                resourceId = params["resourceId"]?.toString(),
                requireEditable = true
            )
            ?: root.findFocus(AccessibilityNodeInfo.FOCUS_INPUT)
            ?: return CommandExecutionResult(
                false,
                error = if (tagIdx != null) "Editable field for tag #$tagIdx not found." else "No editable text field found on screen."
            )

        val hint = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) target.hintText?.toString() else null
        if (SafetyPolicy.isSensitiveField(hint, target.viewIdResourceName, target.contentDescription?.toString(), target.isPassword)) {
            return CommandExecutionResult(
                false,
                error = "Blocked editing password, OTP, PIN, or payment field for safety."
            )
        }

        val existing = target.text?.toString().orEmpty()
        val finalText = when (mode) {
            "clear" -> ""
            "append" -> if (existing.isEmpty()) newText else "$existing$newText"
            else -> newText
        }

        val rect = Rect()
        target.getBoundsInScreen(rect)
        if (showVisualCursor && rect.width() > 0 && rect.height() > 0) {
            val pill = when (mode) {
                "clear" -> "Clearing field"
                "append" -> "Appending text"
                else -> "Typing..."
            }
            cursorOverlay?.moveCursorTo(
                x = rect.centerX().toFloat(),
                y = rect.centerY().toFloat(),
                label = pill,
                ripple = true,
                state = "typing",
                boxLeft = rect.left.toFloat(),
                boxTop = rect.top.toFloat(),
                boxRight = rect.right.toFloat(),
                boxBottom = rect.bottom.toFloat()
            )
            delay(200L)
        }

        target.performAction(AccessibilityNodeInfo.ACTION_FOCUS)
        val ok = if (mode == "clear") {
            val args = Bundle().apply {
                putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, "")
            }
            target.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, args)
        } else {
            typeProgressively(target, finalText, prefix = if (mode == "append") existing else "")
        }
        return if (ok) {
            delay(220L)
            CommandExecutionResult(
                ok = true,
                result = mapOf(
                    "edited" to true,
                    "mode" to mode,
                    "tag" to tagIdx,
                    "previousLength" to existing.length,
                    "length" to finalText.length
                )
            )
        } else {
            CommandExecutionResult(false, error = "Field rejected edit ($mode).")
        }
    }

    private suspend fun inputChromeText(
        params: Map<String, Any?>,
        showVisualCursor: Boolean = true
    ): CommandExecutionResult {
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
        return inputText(params, showVisualCursor)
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
        lastSerializedNodes = nodes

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
