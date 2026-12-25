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
import kotlin.math.max
import kotlin.math.min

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
 * Renders a non-blocking, touch-through visual agent cursor, tap ripples,
 * swipe trails, and numbered screen element tags using TYPE_ACCESSIBILITY_OVERLAY.
 * Requires no extra SYSTEM_ALERT_WINDOW permission when hosted by GgdAccessibilityService.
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

    fun moveCursorTo(x: Float, y: Float, label: String = "", ripple: Boolean = false) {
        mainHandler.post {
            ensureAttached()
            overlayView?.moveTo(x, y, label, ripple)
            rescheduleAutoHide()
        }
    }

    fun showSwipeTrail(startX: Float, startY: Float, endX: Float, endY: Float, label: String = "") {
        mainHandler.post {
            ensureAttached()
            overlayView?.showSwipe(startX, startY, endX, endY, label)
            rescheduleAutoHide()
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

    private fun rescheduleAutoHide() {
        mainHandler.removeCallbacks(autoHideCursorRunnable)
        mainHandler.postDelayed(autoHideCursorRunnable, AUTO_HIDE_CURSOR_MS)
    }

    private class CursorOverlayView(context: Context) : View(context) {

        private val density = context.resources.displayMetrics.density
        private val orangeColor = Color.parseColor("#E67E22")
        private val editableColor = Color.parseColor("#10B981")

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
        private val cursorStrokePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            strokeWidth = 2.2f * density
            color = Color.WHITE
            strokeJoin = Paint.Join.ROUND
        }
        private val haloPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            strokeWidth = 3f * density
            color = Color.argb(180, 230, 126, 34)
        }
        private val swipePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            strokeWidth = 4f * density
            strokeCap = Paint.Cap.ROUND
            color = Color.argb(200, 230, 126, 34)
        }
        private val pillBgPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.FILL
            color = Color.argb(225, 15, 23, 42)
        }
        private val pillBorderPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            strokeWidth = 1.2f * density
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

        private var rippleProgress = 1f
        private var rippleX = 0f
        private var rippleY = 0f

        private var swipeAlpha = 0
        private var swipeStartX = 0f
        private var swipeStartY = 0f
        private var swipeEndX = 0f
        private var swipeEndY = 0f

        private var tags: List<OverlayTagBox> = emptyList()
        private var moveAnimator: ValueAnimator? = null
        private var rippleAnimator: ValueAnimator? = null
        private var swipeAnimator: ValueAnimator? = null
        private val pointerPath = Path()
        private val tempRect = RectF()

        fun moveTo(targetX: Float, targetY: Float, label: String, ripple: Boolean) {
            val startX = if (cursorVisible) cursorX else targetX
            val startY = if (cursorVisible) cursorY else targetY
            cursorVisible = true
            cursorLabel = label.take(36)

            moveAnimator?.cancel()
            moveAnimator = ValueAnimator.ofFloat(0f, 1f).apply {
                duration = if (startX == targetX && startY == targetY) 0L else 260L
                interpolator = PathInterpolator(0.4f, 0f, 0.2f, 1f)
                addUpdateListener { anim ->
                    val frac = anim.animatedValue as Float
                    cursorX = startX + (targetX - startX) * frac
                    cursorY = startY + (targetY - startY) * frac
                    invalidate()
                }
                start()
            }

            if (ripple) {
                triggerRipple(targetX, targetY)
            }
            invalidate()
        }

        fun showSwipe(sx: Float, sy: Float, ex: Float, ey: Float, label: String) {
            swipeStartX = sx
            swipeStartY = sy
            swipeEndX = ex
            swipeEndY = ey
            cursorVisible = true
            cursorLabel = label.take(36)
            cursorX = ex
            cursorY = ey

            swipeAnimator?.cancel()
            swipeAnimator = ValueAnimator.ofInt(220, 0).apply {
                duration = 650L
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
                duration = 520L
                interpolator = PathInterpolator(0.4f, 0f, 0.2f, 1f)
                addUpdateListener { anim ->
                    rippleProgress = anim.animatedValue as Float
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
            swipeAnimator?.cancel()
            cursorVisible = false
            swipeAlpha = 0
            rippleProgress = 1f
            invalidate()
        }

        fun clearAll() {
            tags = emptyList()
            hideCursor()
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
                val bx = min(max(4f * density, tag.left), width - badgeW - 4f * density)
                val by = if (tag.top - badgeH > 4f * density) tag.top - badgeH + 2f * density else tag.top + 2f * density
                tempRect.set(bx, by, bx + badgeW, by + badgeH)
                badgeBgPaint.color = if (tag.editable) editableColor else orangeColor
                canvas.drawRoundRect(tempRect, 4f * density, 4f * density, badgeBgPaint)
                canvas.drawText(badgeText, bx + 5f * density, by + badgeH - 5f * density, badgeTextPaint)
            }

            // 2. Swipe trail line
            if (swipeAlpha > 0) {
                swipePaint.alpha = swipeAlpha
                canvas.drawLine(swipeStartX, swipeStartY, swipeEndX, swipeEndY, swipePaint)
            }

            // 3. Tap ripple pulse
            if (rippleProgress < 1f) {
                val radius = (12f + 38f * rippleProgress) * density
                haloPaint.alpha = ((1f - rippleProgress) * 230).toInt().coerceIn(0, 230)
                canvas.drawCircle(rippleX, rippleY, radius, haloPaint)
            }

            // 4. Visual agent pointer cursor + compact live action pill
            if (cursorVisible) {
                val s = 1.05f * density
                pointerPath.reset()
                pointerPath.moveTo(cursorX, cursorY)
                pointerPath.lineTo(cursorX, cursorY + 24f * s)
                pointerPath.lineTo(cursorX + 6.5f * s, cursorY + 18f * s)
                pointerPath.lineTo(cursorX + 12f * s, cursorY + 26f * s)
                pointerPath.lineTo(cursorX + 16f * s, cursorY + 24f * s)
                pointerPath.lineTo(cursorX + 10.5f * s, cursorY + 16f * s)
                pointerPath.lineTo(cursorX + 19f * s, cursorY + 15.5f * s)
                pointerPath.close()

                canvas.drawPath(pointerPath, cursorFillPaint)
                canvas.drawPath(pointerPath, cursorStrokePaint)

                if (cursorLabel.isNotBlank()) {
                    val padX = 10f * density
                    val pillH = 24f * density
                    val textW = pillTextPaint.measureText(cursorLabel)
                    val pillW = textW + padX * 2f
                    val px = if (cursorX + 20f * density + pillW < width) {
                        cursorX + 18f * density
                    } else {
                        max(8f * density, cursorX - pillW - 10f * density)
                    }
                    val py = min(max(8f * density, cursorY + 24f * density), height - pillH - 12f * density)
                    tempRect.set(px, py, px + pillW, py + pillH)
                    canvas.drawRoundRect(tempRect, 12f * density, 12f * density, pillBgPaint)
                    canvas.drawRoundRect(tempRect, 12f * density, 12f * density, pillBorderPaint)
                    canvas.drawText(cursorLabel, px + padX, py + pillH - 7.5f * density, pillTextPaint)
                }
            }
        }
    }

    companion object {
        private const val AUTO_HIDE_CURSOR_MS = 8_000L
    }
}
