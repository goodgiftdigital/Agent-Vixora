package com.goodgift.agentbridge.capture

import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.PixelFormat
import android.hardware.display.DisplayManager
import android.hardware.display.VirtualDisplay
import android.media.ImageReader
import android.media.projection.MediaProjection
import android.media.projection.MediaProjectionManager
import android.os.Handler
import android.os.Looper
import android.util.Base64
import java.io.ByteArrayOutputStream
import kotlin.math.min

/**
 * Optional, user-consented MediaProjection helper for single-frame screen understanding.
 * Accessibility tree remains the primary mechanism; frames are never written to disk
 * and capture stops immediately on revoke, Emergency STOP, or session end.
 */
class ScreenCaptureManager(
    private val context: Context,
    private val onStateChanged: (Boolean) -> Unit
) {
    private var mediaProjection: MediaProjection? = null
    private var virtualDisplay: VirtualDisplay? = null
    private var imageReader: ImageReader? = null
    private val handler = Handler(Looper.getMainLooper())

    val isActive: Boolean
        get() = mediaProjection != null

    fun createConsentIntent(): Intent {
        val manager = context.getSystemService(Context.MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
        return manager.createScreenCaptureIntent()
    }

    fun startFromConsent(resultCode: Int, data: Intent): Boolean {
        stop()
        return try {
            val manager = context.getSystemService(Context.MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
            val projection = manager.getMediaProjection(resultCode, data) ?: return false
            projection.registerCallback(object : MediaProjection.Callback() {
                override fun onStop() {
                    stop()
                }
            }, handler)
            mediaProjection = projection
            onStateChanged(true)
            true
        } catch (_: Exception) {
            stop()
            false
        }
    }

    fun captureSingleFrameDataUrl(maxWidth: Int = 720, quality: Int = 55): String? {
        val projection = mediaProjection ?: return null
        val metrics = context.resources.displayMetrics
        val scale = min(1f, maxWidth.toFloat() / metrics.widthPixels.toFloat())
        val width = (metrics.widthPixels * scale).toInt().coerceAtLeast(240)
        val height = (metrics.heightPixels * scale).toInt().coerceAtLeast(320)

        var reader: ImageReader? = null
        var display: VirtualDisplay? = null
        return try {
            reader = ImageReader.newInstance(width, height, PixelFormat.RGBA_8888, 2)
            imageReader = reader
            display = projection.createVirtualDisplay(
                "GGDAgentFrame",
                width,
                height,
                metrics.densityDpi,
                DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR,
                reader.surface,
                null,
                handler
            )
            virtualDisplay = display

            Thread.sleep(160)
            val image = reader.acquireLatestImage() ?: return null
            image.use { img ->
                val plane = img.planes[0]
                val buffer = plane.buffer
                val pixelStride = plane.pixelStride
                val rowStride = plane.rowStride
                val rowPadding = rowStride - pixelStride * width
                val rawBitmap = Bitmap.createBitmap(
                    width + rowPadding / pixelStride,
                    height,
                    Bitmap.Config.ARGB_8888
                )
                rawBitmap.copyPixelsFromBuffer(buffer)
                val cropped = Bitmap.createBitmap(rawBitmap, 0, 0, width, height)
                rawBitmap.recycle()

                val out = ByteArrayOutputStream()
                cropped.compress(Bitmap.CompressFormat.JPEG, quality.coerceIn(30, 80), out)
                cropped.recycle()

                val b64 = Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
                if (b64.length > 1_800_000) null else "data:image/jpeg;base64,$b64"
            }
        } catch (_: Exception) {
            null
        } finally {
            try {
                display?.release()
            } catch (_: Exception) {}
            try {
                reader?.close()
            } catch (_: Exception) {}
            virtualDisplay = null
            imageReader = null
        }
    }

    fun stop() {
        try {
            virtualDisplay?.release()
        } catch (_: Exception) {}
        try {
            imageReader?.close()
        } catch (_: Exception) {}
        try {
            mediaProjection?.stop()
        } catch (_: Exception) {}
        virtualDisplay = null
        imageReader = null
        mediaProjection = null
        onStateChanged(false)
    }
}
