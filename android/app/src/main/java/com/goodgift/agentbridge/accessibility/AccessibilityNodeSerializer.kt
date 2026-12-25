package com.goodgift.agentbridge.accessibility

import android.graphics.Rect
import android.os.Build
import android.view.accessibility.AccessibilityNodeInfo
import com.goodgift.agentbridge.safety.SafetyPolicy

data class SerializedNode(
    val id: Int,
    val className: String,
    val text: String,
    val contentDescription: String,
    val viewId: String,
    val hint: String,
    val clickable: Boolean,
    val editable: Boolean,
    val scrollable: Boolean,
    val enabled: Boolean,
    val sensitive: Boolean,
    val bounds: Map<String, Int>
) {
    fun toMap(): Map<String, Any?> = mapOf(
        "idx" to id,
        "className" to className,
        "text" to text,
        "contentDescription" to contentDescription,
        "viewId" to viewId,
        "hint" to hint,
        "clickable" to clickable,
        "editable" to editable,
        "scrollable" to scrollable,
        "enabled" to enabled,
        "sensitive" to sensitive,
        "bounds" to bounds
    )
}

object AccessibilityNodeSerializer {

    private const val MAX_DEPTH = 16

    fun serializeTree(
        root: AccessibilityNodeInfo?,
        maxNodes: Int = 120,
        maxTextChars: Int = 4000
    ): Pair<List<SerializedNode>, String> {
        if (root == null) return emptyList<SerializedNode>() to ""

        val nodes = mutableListOf<SerializedNode>()
        val textParts = mutableListOf<String>()
        var totalTextLen = 0
        val rect = Rect()

        fun visit(node: AccessibilityNodeInfo?, depth: Int) {
            if (node == null || depth > MAX_DEPTH || nodes.size >= maxNodes) return

            val hintText = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                node.hintText?.toString().orEmpty()
            } else {
                ""
            }
            val viewId = node.viewIdResourceName.orEmpty()
            val contentDesc = node.contentDescription?.toString().orEmpty()
            val sensitive = SafetyPolicy.isSensitiveField(
                hint = hintText,
                resourceId = viewId,
                contentDesc = contentDesc,
                isPassword = node.isPassword
            )
            val rawText = if (sensitive) "[MASKED]" else node.text?.toString().orEmpty().trim()
            val safeText = rawText.take(160)
            val safeDesc = contentDesc.take(160)

            val includeNode = safeText.isNotEmpty() ||
                safeDesc.isNotEmpty() ||
                node.isClickable ||
                node.isEditable ||
                node.isScrollable ||
                viewId.isNotEmpty()

            if (includeNode) {
                node.getBoundsInScreen(rect)
                if (rect.width() > 0 && rect.height() > 0) {
                    nodes.add(
                        SerializedNode(
                            id = nodes.size,
                            className = node.className?.toString()?.substringAfterLast('.').orEmpty(),
                            text = safeText,
                            contentDescription = safeDesc,
                            viewId = viewId,
                            hint = if (sensitive) "[MASKED]" else hintText.take(100),
                            clickable = node.isClickable,
                            editable = node.isEditable,
                            scrollable = node.isScrollable,
                            enabled = node.isEnabled,
                            sensitive = sensitive,
                            bounds = mapOf(
                                "left" to rect.left,
                                "top" to rect.top,
                                "right" to rect.right,
                                "bottom" to rect.bottom
                            )
                        )
                    )
                }
            }

            if (!sensitive && safeText.isNotEmpty() && totalTextLen < maxTextChars) {
                textParts.add(safeText)
                totalTextLen += safeText.length + 1
            }

            val childCount = node.childCount
            for (i in 0 until childCount) {
                if (nodes.size >= maxNodes) break
                visit(node.getChild(i), depth + 1)
            }
        }

        visit(root, 0)
        return nodes to textParts.joinToString("\n").take(maxTextChars)
    }

    fun findNode(
        root: AccessibilityNodeInfo?,
        text: String? = null,
        contentDescription: String? = null,
        resourceId: String? = null,
        className: String? = null,
        requireEditable: Boolean = false,
        requireClickable: Boolean = false,
        exactMatch: Boolean = false
    ): AccessibilityNodeInfo? {
        if (root == null) return null
        val targetText = text?.trim()?.takeIf { it.isNotEmpty() }
        val targetDesc = contentDescription?.trim()?.takeIf { it.isNotEmpty() }
        val targetId = resourceId?.trim()?.takeIf { it.isNotEmpty() }
        val targetClass = className?.trim()?.takeIf { it.isNotEmpty() }

        fun matches(node: AccessibilityNodeInfo): Boolean {
            if (requireEditable && !node.isEditable) return false
            if (requireClickable && !node.isClickable) return false

            if (targetId != null) {
                val id = node.viewIdResourceName.orEmpty()
                val ok = if (exactMatch) id.equals(targetId, ignoreCase = true) else id.contains(targetId, ignoreCase = true)
                if (!ok) return false
            }
            if (targetClass != null) {
                val cls = node.className?.toString().orEmpty()
                if (!cls.contains(targetClass, ignoreCase = true)) return false
            }
            if (targetText != null) {
                val nText = node.text?.toString().orEmpty()
                val nHint = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) node.hintText?.toString().orEmpty() else ""
                val ok = if (exactMatch) {
                    nText.equals(targetText, ignoreCase = true) || nHint.equals(targetText, ignoreCase = true)
                } else {
                    nText.contains(targetText, ignoreCase = true) || nHint.contains(targetText, ignoreCase = true)
                }
                if (!ok) return false
            }
            if (targetDesc != null) {
                val desc = node.contentDescription?.toString().orEmpty()
                val ok = if (exactMatch) desc.equals(targetDesc, ignoreCase = true) else desc.contains(targetDesc, ignoreCase = true)
                if (!ok) return false
            }
            return targetText != null || targetDesc != null || targetId != null || targetClass != null || requireEditable || requireClickable
        }

        fun search(node: AccessibilityNodeInfo?, depth: Int): AccessibilityNodeInfo? {
            if (node == null || depth > MAX_DEPTH) return null
            if (matches(node)) return node
            for (i in 0 until node.childCount) {
                val found = search(node.getChild(i), depth + 1)
                if (found != null) return found
            }
            return null
        }

        return search(root, 0)
    }

    fun findScrollableNode(root: AccessibilityNodeInfo?): AccessibilityNodeInfo? {
        if (root == null) return null
        fun search(node: AccessibilityNodeInfo?, depth: Int): AccessibilityNodeInfo? {
            if (node == null || depth > MAX_DEPTH) return null
            if (node.isScrollable) return node
            for (i in 0 until node.childCount) {
                val found = search(node.getChild(i), depth + 1)
                if (found != null) return found
            }
            return null
        }
        return search(root, 0)
    }
}
