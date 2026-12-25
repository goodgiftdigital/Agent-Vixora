package com.goodgift.agentbridge.voice

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.pm.PackageManager
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioManager
import android.media.AudioRecord
import android.media.AudioTrack
import android.media.MediaRecorder
import android.util.Base64
import androidx.core.content.ContextCompat
import com.goodgift.agentbridge.bridge.BridgeProtocol
import com.goodgift.agentbridge.model.LiveVoiceStatus
import com.goodgift.agentbridge.model.PairedCredentials
import com.goodgift.agentbridge.safety.SafetyPolicy
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import org.json.JSONObject
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Native bidirectional Live Voice WebSocket client connecting directly to
 * the existing Vixora backend (/ws/live?client=android) using Gemini Live API.
 * Uses 16kHz 16-bit mono PCM microphone capture and 24kHz 16-bit mono PCM playback.
 * Zero API keys are stored on device.
 */
class VixoraLiveVoiceClient(
    private val context: Context,
    private val scope: CoroutineScope,
    private val onStatusChange: (LiveVoiceStatus, String?) -> Unit,
    private val onUserTranscript: (String) -> Unit,
    private val onAssistantTranscript: (String) -> Unit,
    private val onToolEvent: (name: String, status: String, summary: String) -> Unit,
    private val onInterrupted: () -> Unit,
    private val onSpeakingChanged: (Boolean) -> Unit
) {
    private val httpClient = OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(0, TimeUnit.MILLISECONDS)
        .writeTimeout(15, TimeUnit.SECONDS)
        .pingInterval(25, TimeUnit.SECONDS)
        .build()

    private val audioManager = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
    private val running = AtomicBoolean(false)
    private val muted = AtomicBoolean(false)
    private val speakerOn = AtomicBoolean(true)
    private val speakingLock = Any()

    private var webSocket: WebSocket? = null
    private var audioRecord: AudioRecord? = null
    private var audioTrack: AudioTrack? = null
    private var recordJob: Job? = null
    private var pingJob: Job? = null
    private var speakDecayJob: Job? = null
    private var previousAudioMode: Int = AudioManager.MODE_NORMAL
    private var previousSpeakerState: Boolean = false
    private var audioModeCaptured = false

    fun hasMicrophonePermission(): Boolean {
        return ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.RECORD_AUDIO
        ) == PackageManager.PERMISSION_GRANTED
    }

    fun isActive(): Boolean = running.get()

    fun setMuted(isMuted: Boolean) {
        muted.set(isMuted)
    }

    fun setSpeakerphone(enabled: Boolean) {
        speakerOn.set(enabled)
        try {
            @Suppress("DEPRECATION")
            audioManager.isSpeakerphoneOn = enabled
        } catch (_: Exception) {}
    }

    fun start(
        creds: PairedCredentials,
        userFullName: String = "Creator",
        voiceName: String = "Kore"
    ) {
        if (running.get()) return
        if (!SafetyPolicy.isSafeServerOrigin(creds.serverUrl)) {
            onStatusChange(LiveVoiceStatus.ERROR, "Insecure server URL blocked (use https://).")
            return
        }
        if (!hasMicrophonePermission()) {
            onStatusChange(LiveVoiceStatus.ERROR, "Microphone permission is required for Live Voice.")
            return
        }

        running.set(true)
        onStatusChange(LiveVoiceStatus.CONNECTING, null)
        configureAudioRouting()
        prepareAudioTrack()

        val wsUrl = BridgeProtocol.toLiveVoiceWebSocketUrl(creds.serverUrl)
        val request = Request.Builder()
            .url(wsUrl)
            .header("Authorization", "Bearer ${creds.token}")
            .build()

        webSocket = httpClient.newWebSocket(request, object : WebSocketListener() {
            override fun onOpen(webSocket: WebSocket, response: Response) {
                val startPayload = JSONObject().apply {
                    put("type", "start")
                    put("userFullName", userFullName.ifBlank { "Creator" }.take(60))
                    put("voiceName", voiceName.ifBlank { "Kore" }.take(32))
                    put("activeTab", "android")
                }.toString()
                webSocket.send(startPayload)
                startPingLoop()
            }

            override fun onMessage(webSocket: WebSocket, text: String) {
                handleServerMessage(text)
            }

            override fun onClosing(webSocket: WebSocket, code: Int, reason: String) {
                webSocket.close(1000, null)
            }

            override fun onClosed(webSocket: WebSocket, code: Int, reason: String) {
                if (running.get()) {
                    val err = if (code == 4001) {
                        "Pairing token rejected for Live Voice. Please re-pair."
                    } else {
                        null
                    }
                    stopInternal(if (err != null) LiveVoiceStatus.ERROR else LiveVoiceStatus.IDLE, err)
                }
            }

            override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) {
                val code = response?.code
                val msg = when {
                    code == 401 || code == 403 -> "Unauthorized pairing token for Live Voice."
                    else -> t.message ?: "Live Voice connection failed."
                }
                stopInternal(LiveVoiceStatus.ERROR, msg)
            }
        })
    }

    fun stop() {
        if (!running.get() && webSocket == null) return
        try {
            webSocket?.send(JSONObject().put("type", "stop").toString())
        } catch (_: Exception) {}
        stopInternal(LiveVoiceStatus.IDLE, null)
    }

    private fun handleServerMessage(raw: String) {
        val json = try {
            JSONObject(raw)
        } catch (_: Exception) {
            return
        }

        when (json.optString("type")) {
            "ready" -> {
                onStatusChange(LiveVoiceStatus.LIVE, null)
                startMicrophoneCapture()
            }

            "audio" -> {
                val b64 = json.optString("data")
                if (b64.isNotEmpty()) {
                    playPcmChunk(b64)
                }
            }

            "input_transcript" -> {
                val text = json.optString("text")
                if (text.isNotBlank()) onUserTranscript(text)
            }

            "output_transcript" -> {
                val text = json.optString("text")
                if (text.isNotBlank()) onAssistantTranscript(text)
            }

            "interrupted" -> {
                flushPlayback()
                onSpeakingChanged(false)
                onInterrupted()
            }

            "tool_event" -> {
                val name = json.optString("name", "tool")
                val status = json.optString("status", "running")
                val summary = json.optString("summary", "")
                onToolEvent(name, status, summary)
            }

            "error" -> {
                val errMsg = json.optString("message").ifBlank { "Live Voice session error." }
                stopInternal(LiveVoiceStatus.ERROR, errMsg)
            }

            "closed" -> {
                stopInternal(LiveVoiceStatus.IDLE, null)
            }
        }
    }

    @SuppressLint("MissingPermission")
    private fun startMicrophoneCapture() {
        if (recordJob != null || !running.get()) return
        if (!hasMicrophonePermission()) {
            stopInternal(LiveVoiceStatus.ERROR, "Microphone permission revoked.")
            return
        }

        recordJob = scope.launch(Dispatchers.IO) {
            val sampleRate = 16_000
            val channelConfig = AudioFormat.CHANNEL_IN_MONO
            val audioFormat = AudioFormat.ENCODING_PCM_16BIT
            val minBuf = AudioRecord.getMinBufferSize(sampleRate, channelConfig, audioFormat)
            val bufferSize = maxOf(minBuf * 2, 6400)

            var recorder: AudioRecord? = null
            try {
                recorder = tryCreateAudioRecord(MediaRecorder.AudioSource.VOICE_COMMUNICATION, sampleRate, channelConfig, audioFormat, bufferSize)
                    ?: tryCreateAudioRecord(MediaRecorder.AudioSource.MIC, sampleRate, channelConfig, audioFormat, bufferSize)

                if (recorder == null || recorder.state != AudioRecord.STATE_INITIALIZED) {
                    stopInternal(LiveVoiceStatus.ERROR, "Could not initialize phone microphone.")
                    return@launch
                }

                audioRecord = recorder
                recorder.startRecording()

                val readBuffer = ByteArray(3200) // ~100ms at 16kHz 16-bit mono
                while (isActive && running.get()) {
                    val read = recorder.read(readBuffer, 0, readBuffer.size)
                    if (read > 0 && !muted.get()) {
                        val b64 = Base64.encodeToString(readBuffer, 0, read, Base64.NO_WRAP)
                        val payload = JSONObject().apply {
                            put("type", "audio")
                            put("data", b64)
                        }.toString()
                        webSocket?.send(payload)
                    } else if (read < 0) {
                        delay(40)
                    }
                }
            } catch (se: SecurityException) {
                stopInternal(LiveVoiceStatus.ERROR, "Microphone permission denied.")
            } catch (e: Exception) {
                if (running.get()) {
                    stopInternal(LiveVoiceStatus.ERROR, e.message ?: "Microphone stream interrupted.")
                }
            } finally {
                try {
                    recorder?.stop()
                } catch (_: Exception) {}
                try {
                    recorder?.release()
                } catch (_: Exception) {}
                audioRecord = null
            }
        }
    }

    @SuppressLint("MissingPermission")
    private fun tryCreateAudioRecord(
        source: Int,
        sampleRate: Int,
        channelConfig: Int,
        audioFormat: Int,
        bufferSize: Int
    ): AudioRecord? {
        return try {
            val rec = AudioRecord(source, sampleRate, channelConfig, audioFormat, bufferSize)
            if (rec.state == AudioRecord.STATE_INITIALIZED) {
                rec
            } else {
                rec.release()
                null
            }
        } catch (_: Exception) {
            null
        }
    }

    private fun prepareAudioTrack() {
        releaseAudioTrack()
        try {
            val sampleRate = 24_000
            val channelOut = AudioFormat.CHANNEL_OUT_MONO
            val encoding = AudioFormat.ENCODING_PCM_16BIT
            val minBuf = AudioTrack.getMinBufferSize(sampleRate, channelOut, encoding)
            val bufferSize = maxOf(minBuf * 2, 9600)

            val track = AudioTrack.Builder()
                .setAudioAttributes(
                    AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_VOICE_COMMUNICATION)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                        .build()
                )
                .setAudioFormat(
                    AudioFormat.Builder()
                        .setEncoding(encoding)
                        .setSampleRate(sampleRate)
                        .setChannelMask(channelOut)
                        .build()
                )
                .setBufferSizeInBytes(bufferSize)
                .setTransferMode(AudioTrack.MODE_STREAM)
                .build()
            track.play()
            audioTrack = track
        } catch (_: Exception) {
            audioTrack = null
        }
    }

    private fun playPcmChunk(base64Data: String) {
        val bytes = try {
            Base64.decode(base64Data, Base64.DEFAULT)
        } catch (_: Exception) {
            return
        }
        if (bytes.isEmpty()) return

        synchronized(speakingLock) {
            val track = audioTrack ?: return
            try {
                track.write(bytes, 0, bytes.size, AudioTrack.WRITE_NON_BLOCKING)
                onSpeakingChanged(true)
                speakDecayJob?.cancel()
                speakDecayJob = scope.launch {
                    delay(450)
                    onSpeakingChanged(false)
                }
            } catch (_: Exception) {}
        }
    }

    private fun flushPlayback() {
        synchronized(speakingLock) {
            val track = audioTrack ?: return
            try {
                track.pause()
                track.flush()
                track.play()
            } catch (_: Exception) {}
        }
    }

    private fun releaseAudioTrack() {
        synchronized(speakingLock) {
            val track = audioTrack
            audioTrack = null
            try {
                track?.pause()
                track?.flush()
                track?.release()
            } catch (_: Exception) {}
        }
    }

    private fun configureAudioRouting() {
        try {
            if (!audioModeCaptured) {
                previousAudioMode = audioManager.mode
                @Suppress("DEPRECATION")
                previousSpeakerState = audioManager.isSpeakerphoneOn
                audioModeCaptured = true
            }
            audioManager.mode = AudioManager.MODE_IN_COMMUNICATION
            @Suppress("DEPRECATION")
            audioManager.isSpeakerphoneOn = speakerOn.get()
        } catch (_: Exception) {}
    }

    private fun restoreAudioRouting() {
        if (!audioModeCaptured) return
        try {
            audioManager.mode = previousAudioMode
            @Suppress("DEPRECATION")
            audioManager.isSpeakerphoneOn = previousSpeakerState
        } catch (_: Exception) {}
        audioModeCaptured = false
    }

    private fun startPingLoop() {
        pingJob?.cancel()
        pingJob = scope.launch {
            while (isActive && running.get()) {
                delay(20_000L)
                try {
                    webSocket?.send(JSONObject().put("type", "ping").toString())
                } catch (_: Exception) {}
            }
        }
    }

    private fun stopInternal(finalStatus: LiveVoiceStatus, error: String?) {
        val wasRunning = running.getAndSet(false)
        pingJob?.cancel()
        pingJob = null
        speakDecayJob?.cancel()
        speakDecayJob = null
        recordJob?.cancel()
        recordJob = null

        val socket = webSocket
        webSocket = null
        try {
            socket?.close(1000, "Session ended")
        } catch (_: Exception) {}

        releaseAudioTrack()
        restoreAudioRouting()
        onSpeakingChanged(false)

        if (wasRunning || finalStatus == LiveVoiceStatus.ERROR || error != null) {
            onStatusChange(finalStatus, error)
        }
    }
}
