package com.goodgift.agentbridge.accessibility

import android.animation.ValueAnimator
import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.PixelFormat
import android.graphics.RectF
import android.os.Handler
import android.os.Looper
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.view.animation.PathInterpolator
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin

data class OverlayTagBox(
    val id: Int,
    val left: Float,
    val top: Float,
    val right: Float,
    val bottom: Float,
    val label: String,
    val editable: Boolean
)

/**
 * Renders a non-blocking, touch-through visual agent cursor with curved bezier motion,
 * double click ripples, pointer press-dip, state-aware colors, target highlight boxes,
 * swipe trails, pulsing status pill, and numbered screen element tags using
 * TYPE_ACCESSIBILITY_OVERLAY. Requires no extra SYSTEM_ALERT_WINDOW permission.
 */
class AgentCursorOverlay(private val context: Context) {

    private val mainHandler = Handler(Looper.getMainLooper())
    private val windowManager = context.getSystemService(Context.WINDOW_SERVICE) as WindowManager
    private var overlayView: CursorOverlayView? = null
    private var attached = false

    private val autoHideCursorRunnable = Runnable {
        overlayView?.hideCursor()
    }

    fun attach() {
        mainHandler.post {
            if (attached) return@post
            try {
                val view = CursorOverlayView(context)
                val params = WindowManager.LayoutParams(
                    WindowManager.LayoutParams.MATCH_PARENT,
                    WindowManager.LayoutParams.MATCH_PARENT,
                    WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
                    WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                        WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE or
                        WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or
                        WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
                    PixelFormat.TRANSLUCENT
                ).apply {
                    gravity = Gravity.TOP or Gravity.START
                }
                windowManager.addView(view, params)
                overlayView = view
                attached = true
            } catch (_: Exception) {
                overlayView = null
                attached = false
            }
        }
    }

    fun moveCursorTo(
        x: Float,
        y: Float,
        label: String = "",
        ripple: Boolean = false,
        state: String = "moving",
        boxLeft: Float = -1f,
        boxTop: Float = -1f,
        boxRight: Float = -1f,
        boxBottom: Float = -1f
    ) {
        mainHandler.post {
            ensureAttached()
            val hasBox = boxRight > boxLeft && boxBottom > boxTop && boxRight > 0f && boxBottom > 0f
            if (hasBox) {
                overlayView?.highlightRect(
                    boxLeft,
                    boxTop,
                    boxRight,
                    boxBottom,
                    editable = state.equals("typing", ignoreCase = true),
                    durationMs = 1500L
                )
            }
            overlayView?.moveTo(x, y, label, ripple, state)
            rescheduleAutoHide(if (state == "done" || state == "error") 2_600L else AUTO_HIDE_CURSOR_MS)
        }
    }

    fun highlightRect(
        left: Float,
        top: Float,
        right: Float,
        bottom: Float,
        editable: Boolean = false,
        durationMs: Long = 1600L
    ) {
        mainHandler.post {
            ensureAttached()
            overlayView?.highlightRect(left, top, right, bottom, editable, durationMs)
        }
    }

    fun showSwipeTrail(startX: Float, startY: Float, endX: Float, endY: Float, label: String = "") {
        mainHandler.post {
            ensureAttached()
            overlayView?.showSwipe(startX, startY, endX, endY, label)
            rescheduleAutoHide(AUTO_HIDE_CURSOR_MS)
        }
    }

    fun showTags(tags: List<OverlayTagBox>) {
        mainHandler.post {
            ensureAttached()
            overlayView?.setTags(tags)
        }
    }

    fun clearTags() {
        mainHandler.post {
            overlayView?.setTags(emptyList())
        }
    }

    fun hideCursor() {
        mainHandler.post {
            mainHandler.removeCallbacks(autoHideCursorRunnable)
            overlayView?.hideCursor()
        }
    }

    fun clearAll() {
        mainHandler.post {
            mainHandler.removeCallbacks(autoHideCursorRunnable)
            overlayView?.clearAll()
        }
    }

    fun detach() {
        mainHandler.post {
            mainHandler.removeCallbacks(autoHideCursorRunnable)
            val view = overlayView ?: return@post
            try {
                windowManager.removeView(view)
            } catch (_: Exception) {}
            overlayView = null
            attached = false
        }
    }

    private fun ensureAttached() {
        if (!attached || overlayView == null) {
            try {
                val view = CursorOverlayView(context)
                val params = WindowManager.LayoutParams(
                    WindowManager.LayoutParams.MATCH_PARENT,
                    WindowManager.LayoutParams.MATCH_PARENT,
                    WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
                    WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                        WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE or
                        WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or
                        WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
                    PixelFormat.TRANSLUCENT
                ).apply {
                    gravity = Gravity.TOP or Gravity.START
                }
                windowManager.addView(view, params)
                overlayView = view
                attached = true
            } catch (_: Exception) {}
        }
    }

    private fun rescheduleAutoHide(delayMs: Long = AUTO_HIDE_CURSOR_MS) {
        mainHandler.removeCallbacks(autoHideCursorRunnable)
        mainHandler.postDelayed(autoHideCursorRunnable, delayMs)
    }

    private class CursorOverlayView(context: Context) : View(context) {

        private val density = context.resources.displayMetrics.density
        private val orangeColor = Color.parseColor("#E67E22")
        private val editableColor = Color.parseColor("#10B981")
        private val thinkingColor = Color.parseColor("#F59E0B")
        private val pausedColor = Color.parseColor("#FBBF24")
        private val errorColor = Color.parseColor("#EF4444")

        private val boxStrokePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            strokeWidth = 2f * density
            color = orangeColor
        }
        private val boxFillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.FILL
            color = Color.argb(26, 230, 126, 34)
        }
        private val editableFillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.FILL
            color = Color.argb(28, 16, 185, 129)
        }
        private val highlightStrokePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            strokeWidth = 2.6f * density
            color = orangeColor
        }
        private val highlightFillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.FILL
            color = Color.argb(38, 230, 126, 34)
        }
        private val badgeBgPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.FILL
            color = orangeColor
        }
        private val badgeTextPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.WHITE
            textSize = 11f * density
            isFakeBoldText = true
        }
        private val cursorFillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.FILL
            color = orangeColor
        }
        private val cursorShadowPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.FILL
            color = Color.argb(85, 0, 0, 0)
        }
        private val cursorStrokePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            strokeWidth = 2.2f * density
            color = Color.WHITE
            strokeJoin = Paint.Join.ROUND
        }
        private val haloPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            strokeWidth = 3f * density
            color = orangeColor
        }
        private val innerHaloPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            strokeWidth = 2f * density
            color = orangeColor
        }
        private val swipePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            strokeWidth = 4f * density
            strokeCap = Paint.Cap.ROUND
            color = Color.argb(200, 230, 126, 34)
        }
        private val pillBgPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.FILL
            color = Color.argb(232, 15, 23, 42)
        }
        private val pillBorderPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            strokeWidth = 1.4f * density
            color = orangeColor
        }
        private val pillDotPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.FILL
            color = orangeColor
        }
        private val pillDotGlowPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.FILL
            color = orangeColor
        }
        private val pillTextPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.WHITE
            textSize = 12f * density
            isFakeBoldText = true
        }

        private var cursorVisible = false
        private var cursorX = 360f
        private var cursorY = 640f
        private var cursorLabel = ""
        private var cursorState = "moving"
        private var cursorScale = 1f
        private var pulsePhase = 0f

        private var rippleProgress = 1f
        private var rippleX = 0f
        private var rippleY = 0f

        private var swipeAlpha = 0
        private var swipeStartX = 0f
        private var swipeStartY = 0f
        private var swipeEndX = 0f
        private var swipeEndY = 0f

        private var highlightAlpha = 0f
        private var highlightEditable = false
        private val highlightBox = RectF()

        private var tags: List<OverlayTagBox> = emptyList()
        private var moveAnimator: ValueAnimator? = null
        private var rippleAnimator: ValueAnimator? = null
        private var pressAnimator: ValueAnimator? = null
        private var swipeAnimator: ValueAnimator? = null
        private var highlightAnimator: ValueAnimator? = null
        private var pulseAnimator: ValueAnimator? = null
        private val pointerPath = Path()
        private val tempRect = RectF()
        private val easeInterpolator = PathInterpolator(0.4f, 0f, 0.2f, 1f)

        private fun accentColorForState(state: String): Int = when (state.lowercase()) {
            "thinking" -> thinkingColor
            "typing", "done" -> editableColor
            "paused" -> pausedColor
            "error" -> errorColor
            "clicking", "moving", "idle" -> orangeColor
            else -> orangeColor
        }

        private fun ensurePulseRunning() {
            if (pulseAnimator?.isRunning == true) return
            pulseAnimator = ValueAnimator.ofFloat(0f, (Math.PI * 2.0).toFloat()).apply {
                duration = 1400L
                repeatCount = ValueAnimator.INFINITE
                addUpdateListener { anim ->
                    if (!cursorVisible) {
                        cancel()
                        return@addUpdateListener
                    }
                    pulsePhase = anim.animatedValue as Float
                    invalidate()
                }
                start()
            }
        }

        fun moveTo(targetX: Float, targetY: Float, label: String, ripple: Boolean, state: String) {
            val viewW = if (width > 0) width.toFloat() else resources.displayMetrics.widthPixels.toFloat()
            val viewH = if (height > 0) height.toFloat() else resources.displayMetrics.heightPixels.toFloat()
            val clampedTargetX = targetX.coerceIn(6f * density, max(6f * density, viewW - 6f * density))
            val clampedTargetY = targetY.coerceIn(6f * density, max(6f * density, viewH - 6f * density))

            val startX = if (cursorVisible) cursorX else clampedTargetX
            val startY = if (cursorVisible) cursorY else clampedTargetY
            cursorVisible = true
            cursorState = state.ifBlank { if (ripple) "clicking" else "moving" }
            cursorLabel = label.take(36)
            ensurePulseRunning()

            val dx = clampedTargetX - startX
            val dy = clampedTargetY - startY
            val dist = hypot(dx.toDouble(), dy.toDouble()).toFloat()

            // Subtle organic quadratic bezier control point perpendicular to travel vector
            val ctrlX: Float
            val ctrlY: Float
            if (dist > 4f) {
                val sign = if (((clampedTargetX + clampedTargetY).toInt() and 1) == 0) 1f else -1f
                val curveMag = min(82f * density, dist * 0.16f) * sign
                val nx = -dy / dist
                val ny = dx / dist
                ctrlX = (startX + clampedTargetX) * 0.5f + nx * curveMag
                ctrlY = (startY + clampedTargetY) * 0.5f + ny * curveMag
            } else {
                ctrlX = clampedTargetX
                ctrlY = clampedTargetY
            }

            val durationMs = if (dist < 2f) {
                0L
            } else {
                (280L + (dist / (3.2f * density)).toLong()).coerceIn(300L, 750L)
            }

            moveAnimator?.cancel()
            if (durationMs == 0L) {
                cursorX = clampedTargetX
                cursorY = clampedTargetY
                if (ripple) triggerRipple(clampedTargetX, clampedTargetY)
            } else {
                moveAnimator = ValueAnimator.ofFloat(0f, 1f).apply {
                    duration = durationMs
                    interpolator = easeInterpolator
                    addUpdateListener { anim ->
                        val t = anim.animatedValue as Float
                        val inv = 1f - t
                        cursorX = inv * inv * startX + 2f * inv * t * ctrlX + t * t * clampedTargetX
                        cursorY = inv * inv * startY + 2f * inv * t * ctrlY + t * t * clampedTargetY
                        invalidate()
                    }
                    addListener(object : android.animation.AnimatorListenerAdapter() {
                        override fun onAnimationEnd(animation: android.animation.Animator) {
                            cursorX = clampedTargetX
                            cursorY = clampedTargetY
                            if (ripple && cursorVisible) {
                                triggerRipple(clampedTargetX, clampedTargetY)
                            }
                            invalidate()
                        }
                    })
                    start()
                }
            }
            invalidate()
        }

        fun highlightRect(left: Float, top: Float, right: Float, bottom: Float, editable: Boolean, durationMs: Long) {
            highlightBox.set(left, top, right, bottom)
            highlightEditable = editable
            highlightAnimator?.cancel()
            highlightAnimator = ValueAnimator.ofFloat(1f, 0f).apply {
                duration = durationMs.coerceIn(450L, 3500L)
                interpolator = easeInterpolator
                addUpdateListener { anim ->
                    highlightAlpha = anim.animatedValue as Float
                    invalidate()
                }
                start()
            }
            invalidate()
        }

        fun showSwipe(sx: Float, sy: Float, ex: Float, ey: Float, label: String) {
            swipeStartX = sx
            swipeStartY = sy
            swipeEndX = ex
            swipeEndY = ey
            cursorVisible = true
            cursorState = "moving"
            cursorLabel = label.take(36)
            cursorX = ex
            cursorY = ey
            ensurePulseRunning()

            swipeAnimator?.cancel()
            swipeAnimator = ValueAnimator.ofInt(220, 0).apply {
                duration = 700L
                addUpdateListener { anim ->
                    swipeAlpha = anim.animatedValue as Int
                    invalidate()
                }
                start()
            }
            invalidate()
        }

        private fun triggerRipple(x: Float, y: Float) {
            rippleX = x
            rippleY = y
            rippleAnimator?.cancel()
            rippleAnimator = ValueAnimator.ofFloat(0f, 1f).apply {
                duration = 560L
                interpolator = easeInterpolator
                addUpdateListener { anim ->
                    rippleProgress = anim.animatedValue as Float
                    invalidate()
                }
                start()
            }
            pressAnimator?.cancel()
            pressAnimator = ValueAnimator.ofFloat(1f, 0.84f, 1f).apply {
                duration = 240L
                interpolator = easeInterpolator
                addUpdateListener { anim ->
                    cursorScale = anim.animatedValue as Float
                    invalidate()
                }
                start()
            }
        }

        fun setTags(newTags: List<OverlayTagBox>) {
            tags = newTags
            invalidate()
        }

        fun hideCursor() {
            moveAnimator?.cancel()
            rippleAnimator?.cancel()
            pressAnimator?.cancel()
            swipeAnimator?.cancel()
            highlightAnimator?.cancel()
            pulseAnimator?.cancel()
            cursorVisible = false
            cursorScale = 1f
            swipeAlpha = 0
            highlightAlpha = 0f
            rippleProgress = 1f
            invalidate()
        }

        fun clearAll() {
            tags = emptyList()
            hideCursor()
        }

        override fun onDetachedFromWindow() {
            moveAnimator?.cancel()
            rippleAnimator?.cancel()
            pressAnimator?.cancel()
            swipeAnimator?.cancel()
            highlightAnimator?.cancel()
            pulseAnimator?.cancel()
            super.onDetachedFromWindow()
        }

        override fun onDraw(canvas: Canvas) {
            super.onDraw(canvas)

            // 1. Numbered screen tags for interactive & editable elements
            val corner = 6f * density
            for (tag in tags) {
                tempRect.set(tag.left, tag.top, tag.right, tag.bottom)
                boxStrokePaint.color = if (tag.editable) editableColor else orangeColor
                canvas.drawRoundRect(
                    tempRect,
                    corner,
                    corner,
                    if (tag.editable) editableFillPaint else boxFillPaint
                )
                canvas.drawRoundRect(tempRect, corner, corner, boxStrokePaint)

                val badgeText = "#${tag.id}"
                val textW = badgeTextPaint.measureText(badgeText)
                val badgeW = textW + 10f * density
                val badgeH = 18f * density
                val bx = min(max(4f * density, tag.left), max(4f * density, width - badgeW - 4f * density))
                val by = if (tag.top - badgeH > 4f * density) tag.top - badgeH + 2f * density else tag.top + 2f * density
                tempRect.set(bx, by, bx + badgeW, by + badgeH)
                badgeBgPaint.color = if (tag.editable) editableColor else orangeColor
                canvas.drawRoundRect(tempRect, 4f * density, 4f * density, badgeBgPaint)
                canvas.drawText(badgeText, bx + 5f * density, by + badgeH - 5f * density, badgeTextPaint)
            }

            // 2. Target element highlight box before click/edit
            if (highlightAlpha > 0.01f) {
                val baseColor = if (highlightEditable) editableColor else orangeColor
                highlightFillPaint.color = Color.argb(
                    (highlightAlpha * 48).toInt().coerceIn(0, 48),
                    Color.red(baseColor),
                    Color.green(baseColor),
                    Color.blue(baseColor)
                )
                highlightStrokePaint.color = Color.argb(
                    (highlightAlpha * 235).toInt().coerceIn(0, 235),
                    Color.red(baseColor),
                    Color.green(baseColor),
                    Color.blue(baseColor)
                )
                canvas.drawRoundRect(highlightBox, 8f * density, 8f * density, highlightFillPaint)
                canvas.drawRoundRect(highlightBox, 8f * density, 8f * density, highlightStrokePaint)
            }

            // 3. Swipe trail line
            if (swipeAlpha > 0) {
                swipePaint.alpha = swipeAlpha
                canvas.drawLine(swipeStartX, swipeStartY, swipeEndX, swipeEndY, swipePaint)
            }

            val accent = accentColorForState(cursorState)

            // 4. Double concentric tap ripple pulse
            if (rippleProgress < 1f) {
                val outerRadius = (10f + 42f * rippleProgress) * density
                haloPaint.color = accent
                haloPaint.alpha = ((1f - rippleProgress) * 230).toInt().coerceIn(0, 230)
                canvas.drawCircle(rippleX, rippleY, outerRadius, haloPaint)

                if (rippleProgress > 0.14f) {
                    val innerP = ((rippleProgress - 0.14f) / 0.86f).coerceIn(0f, 1f)
                    val innerRadius = (6f + 26f * innerP) * density
                    innerHaloPaint.color = accent
                    innerHaloPaint.alpha = ((1f - innerP) * 210).toInt().coerceIn(0, 210)
                    canvas.drawCircle(rippleX, rippleY, innerRadius, innerHaloPaint)
                }
            }

            // 5. Visual agent pointer cursor + pulsing status dot action pill
            if (cursorVisible) {
                val s = 1.05f * density * cursorScale
                pointerPath.reset()
                pointerPath.moveTo(cursorX, cursorY)
                pointerPath.lineTo(cursorX, cursorY + 24f * s)
                pointerPath.lineTo(cursorX + 6.5f * s, cursorY + 18f * s)
                pointerPath.lineTo(cursorX + 12f * s, cursorY + 26f * s)
                pointerPath.lineTo(cursorX + 16f * s, cursorY + 24f * s)
                pointerPath.lineTo(cursorX + 10.5f * s, cursorY + 16f * s)
                pointerPath.lineTo(cursorX + 19f * s, cursorY + 15.5f * s)
                pointerPath.close()

                canvas.save()
                canvas.translate(1.5f * density, 2.5f * density)
                canvas.drawPath(pointerPath, cursorShadowPaint)
                canvas.restore()

                cursorFillPaint.color = accent
                canvas.drawPath(pointerPath, cursorFillPaint)
                canvas.drawPath(pointerPath, cursorStrokePaint)

                if (cursorLabel.isNotBlank()) {
                    val padLeft = 10f * density
                    val padRight = 11f * density
                    val dotRadius = 3.6f * density
                    val dotGap = 7f * density
                    val pillH = 25f * density
                    val textW = pillTextPaint.measureText(cursorLabel)
                    val pillW = padLeft + dotRadius * 2f + dotGap + textW + padRight
                    val maxPx = max(8f * density, width - pillW - 8f * density)
                    val rawPx = if (cursorX + 20f * density + pillW < width) {
                        cursorX + 18f * density
                    } else {
                        cursorX - pillW - 10f * density
                    }
                    val px = rawPx.coerceIn(8f * density, maxPx)
                    val maxPy = max(8f * density, height - pillH - 12f * density)
                    val py = (cursorY + 24f * density).coerceIn(8f * density, maxPy)

                    tempRect.set(px, py, px + pillW, py + pillH)
                    pillBorderPaint.color = accent
                    canvas.drawRoundRect(tempRect, 12.5f * density, 12.5f * density, pillBgPaint)
                    canvas.drawRoundRect(tempRect, 12.5f * density, 12.5f * density, pillBorderPaint)

                    val dotCx = px + padLeft + dotRadius
                    val dotCy = py + pillH * 0.5f
                    val pulseFactor = (sin(pulsePhase.toDouble()).toFloat() + 1f) * 0.5f
                    pillDotGlowPaint.color = accent
                    pillDotGlowPaint.alpha = (45 + (pulseFactor * 85).toInt()).coerceIn(0, 140)
                    canvas.drawCircle(dotCx, dotCy, dotRadius + (2.5f + 2.2f * pulseFactor) * density, pillDotGlowPaint)
                    pillDotPaint.color = accent
                    canvas.drawCircle(dotCx, dotCy, dotRadius, pillDotPaint)

                    canvas.drawText(
                        cursorLabel,
                        dotCx + dotRadius + dotGap,
                        py + pillH - 8f * density,
                        pillTextPaint
                    )
                }
            }
        }
    }

    companion object {
        private const val AUTO_HIDE_CURSOR_MS = 8_000L
    }
}
