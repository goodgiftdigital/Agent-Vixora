/**
 * Background & Screen-Off Call Continuity Utilities for Vixora Live Voice.
 *
 * Uses standard Web Platform APIs so mobile browsers (Android Chrome / iOS Safari / PWAs)
 * keep microphone capture and AI voice playback alive when the phone screen is switched off:
 *  1. MediaStreamAudioDestinationNode -> real playing <audio> element + ultra-low keep-alive tone
 *  2. AudioWorkletProcessor mic capture running on the dedicated real-time audio thread
 *  3. MediaSession API lock-screen metadata & call controls
 *  4. AudioContext statechange + visibilitychange auto-resume guard
 */

export interface BackgroundPlaybackHandle {
  destinationNode: AudioNode;
  cleanup: () => void;
}

export interface MicCaptureHandle {
  cleanup: () => void;
  mode: 'worklet' | 'script-processor';
}

const MIC_WORKLET_PROCESSOR_CODE = `
class VixoraMicCaptureProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this._bufferSize = 2048;
    this._buffer = new Float32Array(this._bufferSize);
    this._offset = 0;
  }

  process(inputs) {
    const input = inputs[0];
    if (!input || !input[0] || input[0].length === 0) return true;
    const channel = input[0];
    let i = 0;
    while (i < channel.length) {
      const remaining = this._bufferSize - this._offset;
      const toCopy = Math.min(remaining, channel.length - i);
      this._buffer.set(channel.subarray(i, i + toCopy), this._offset);
      this._offset += toCopy;
      i += toCopy;

      if (this._offset >= this._bufferSize) {
        const chunk = this._buffer.slice(0);
        let sum = 0;
        for (let j = 0; j < chunk.length; j++) {
          sum += chunk[j] * chunk[j];
        }
        const rms = Math.sqrt(sum / chunk.length);
        this.port.postMessage({ pcm: chunk, rms }, [chunk.buffer]);
        this._offset = 0;
      }
    }
    return true;
  }
}
registerProcessor('vixora-mic-capture', VixoraMicCaptureProcessor);
`;

/**
 * Routes Web Audio playback through a real <audio> element backed by a
 * MediaStreamAudioDestinationNode so mobile OSes recognize it as an active
 * audio session and do not suspend playback/mic when the screen locks.
 */
export function attachBackgroundPlaybackPipeline(
  outputCtx: AudioContext
): BackgroundPlaybackHandle {
  let audioEl: HTMLAudioElement | null = null;
  let streamDest: MediaStreamAudioDestinationNode | null = null;
  let masterGain: GainNode | null = null;
  let keepAliveOsc: OscillatorNode | null = null;
  let keepAliveGain: GainNode | null = null;
  let destinationNode: AudioNode = outputCtx.destination;

  try {
    if (typeof outputCtx.createMediaStreamDestination === 'function' && typeof Audio !== 'undefined') {
      streamDest = outputCtx.createMediaStreamDestination();
      masterGain = outputCtx.createGain();
      masterGain.gain.value = 1.0;
      masterGain.connect(streamDest);

      // Ultra-low non-zero carrier keeps mobile OS audio session awake while Vixora is listening.
      // 0.00005 linear amplitude (~-86 dB) is completely inaudible to humans and phone speakers.
      keepAliveOsc = outputCtx.createOscillator();
      keepAliveGain = outputCtx.createGain();
      keepAliveOsc.type = 'sine';
      keepAliveOsc.frequency.value = 18;
      keepAliveGain.gain.value = 0.00005;
      keepAliveOsc.connect(keepAliveGain);
      keepAliveGain.connect(streamDest);
      keepAliveOsc.start();

      audioEl = document.createElement('audio');
      audioEl.autoplay = true;
      audioEl.setAttribute('playsinline', '');
      audioEl.setAttribute('webkit-playsinline', '');
      audioEl.srcObject = streamDest.stream;
      audioEl.volume = 1.0;

      // Keep off-screen inside DOM so Android WebViews never garbage-collect the active audio element
      audioEl.style.position = 'fixed';
      audioEl.style.width = '1px';
      audioEl.style.height = '1px';
      audioEl.style.opacity = '0';
      audioEl.style.pointerEvents = 'none';
      audioEl.style.left = '-9999px';
      document.body.appendChild(audioEl);

      const playPromise = audioEl.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          // If hidden <audio> autoplay is blocked, route masterGain straight to outputCtx.destination
          try {
            if (masterGain) {
              masterGain.disconnect();
              masterGain.connect(outputCtx.destination);
            }
          } catch {}
        });
      }

      destinationNode = masterGain;

      // Safety fallback: if audioEl pauses unexpectedly while call is active, resume it
      const ensurePlaying = () => {
        if (audioEl && audioEl.paused && audioEl.srcObject) {
          audioEl.play().catch(() => {});
        }
      };
      audioEl.addEventListener('pause', ensurePlaying);

      return {
        destinationNode,
        cleanup: () => {
          if (audioEl) {
            audioEl.removeEventListener('pause', ensurePlaying);
            try { audioEl.pause(); } catch {}
            try { audioEl.srcObject = null; } catch {}
            try { audioEl.remove(); } catch {}
            audioEl = null;
          }
          if (keepAliveOsc) {
            try { keepAliveOsc.stop(); } catch {}
            try { keepAliveOsc.disconnect(); } catch {}
            keepAliveOsc = null;
          }
          if (keepAliveGain) {
            try { keepAliveGain.disconnect(); } catch {}
            keepAliveGain = null;
          }
          if (masterGain) {
            try { masterGain.disconnect(); } catch {}
            masterGain = null;
          }
          if (streamDest) {
            try { streamDest.disconnect(); } catch {}
            streamDest = null;
          }
        }
      };
    }
  } catch {
    destinationNode = outputCtx.destination;
  }

  return {
    destinationNode,
    cleanup: () => {
      // No extra nodes to tear down in fallback mode
    }
  };
}

/**
 * Starts microphone capture using AudioWorklet (dedicated real-time audio thread that survives
 * phone screen lock / backgrounding) with automatic fallback to ScriptProcessorNode.
 */
export async function createBackgroundMicCapture(
  inputCtx: AudioContext,
  stream: MediaStream,
  onChunk: (pcm: Float32Array, rms: number) => void
): Promise<MicCaptureHandle> {
  const source = inputCtx.createMediaStreamSource(stream);

  // Silent sink gain so mic monitoring never echoes back out the phone speaker
  const muteGain = inputCtx.createGain();
  muteGain.gain.value = 0;
  muteGain.connect(inputCtx.destination);

  if (
    typeof AudioWorkletNode !== 'undefined' &&
    inputCtx.audioWorklet &&
    typeof inputCtx.audioWorklet.addModule === 'function'
  ) {
    let blobUrl: string | null = null;
    try {
      const blob = new Blob([MIC_WORKLET_PROCESSOR_CODE], { type: 'application/javascript' });
      blobUrl = URL.createObjectURL(blob);
      await inputCtx.audioWorklet.addModule(blobUrl);

      const workletNode = new AudioWorkletNode(inputCtx, 'vixora-mic-capture', {
        numberOfInputs: 1,
        numberOfOutputs: 1,
        channelCount: 1
      });

      workletNode.port.onmessage = (evt: MessageEvent<{ pcm: Float32Array; rms: number }>) => {
        if (evt.data?.pcm) {
          onChunk(evt.data.pcm, evt.data.rms || 0);
        }
      };

      source.connect(workletNode);
      workletNode.connect(muteGain);

      return {
        mode: 'worklet',
        cleanup: () => {
          try { workletNode.port.onmessage = null; } catch {}
          try { source.disconnect(); } catch {}
          try { workletNode.disconnect(); } catch {}
          try { muteGain.disconnect(); } catch {}
          if (blobUrl) {
            try { URL.revokeObjectURL(blobUrl); } catch {}
          }
        }
      };
    } catch {
      if (blobUrl) {
        try { URL.revokeObjectURL(blobUrl); } catch {}
      }
      // Fall through to ScriptProcessorNode fallback
    }
  }

  // Fallback for older WebViews without AudioWorklet
  const processor = inputCtx.createScriptProcessor(2048, 1, 1);
  processor.onaudioprocess = (e) => {
    const inputData = e.inputBuffer.getChannelData(0);
    let sum = 0;
    for (let i = 0; i < inputData.length; i++) {
      sum += inputData[i] * inputData[i];
    }
    const rms = Math.sqrt(sum / inputData.length);
    onChunk(inputData, rms);
  };
  source.connect(processor);
  processor.connect(muteGain);

  return {
    mode: 'script-processor',
    cleanup: () => {
      try { processor.onaudioprocess = null; } catch {}
      try { source.disconnect(); } catch {}
      try { processor.disconnect(); } catch {}
      try { muteGain.disconnect(); } catch {}
    }
  };
}

/**
 * Registers MediaSession metadata & lock-screen controls so Android and iOS
 * treat the active conversation as a live background call even when the screen turns off.
 */
export function registerCallMediaSession(options: {
  title: string;
  artist: string;
  onHangUp: () => void;
  onResume: () => void;
}): () => void {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) {
    return () => {};
  }

  const ms = navigator.mediaSession;
  try {
    if (typeof MediaMetadata !== 'undefined') {
      ms.metadata = new MediaMetadata({
        title: options.title,
        artist: options.artist,
        album: 'Vixora Studio Hands-Free',
        artwork: [
          { src: '/icon-192.jpg', sizes: '192x192', type: 'image/jpeg' },
          { src: '/icon-192.jpg', sizes: '512x512', type: 'image/jpeg' }
        ]
      });
    }
    ms.playbackState = 'playing';
  } catch {}

  const safeSetAction = (action: MediaSessionAction, handler: MediaSessionActionHandler | null) => {
    try {
      ms.setActionHandler(action, handler);
    } catch {}
  };

  safeSetAction('play', () => {
    options.onResume();
    try { ms.playbackState = 'playing'; } catch {}
  });
  safeSetAction('pause', () => {
    // Some Bluetooth/lock-screen controls tap pause; keep listening unless user taps Stop/Hang Up,
    // or resume silently so accidental screen lock never mutes the AI mid-call.
    options.onResume();
  });
  safeSetAction('stop', () => {
    options.onHangUp();
  });

  return () => {
    try { ms.playbackState = 'none'; } catch {}
    try { ms.metadata = null; } catch {}
    safeSetAction('play', null);
    safeSetAction('pause', null);
    safeSetAction('stop', null);
  };
}

/**
 * Auto-resumes AudioContexts immediately when mobile OS suspends/interrupts them
 * on screen lock, unlock, or incoming notification.
 */
export function attachAudioContextAutoResume(
  getContexts: () => Array<AudioContext | null | undefined>,
  isCallActive: () => boolean
): () => void {
  const resumeAll = () => {
    if (!isCallActive()) return;
    for (const ctx of getContexts()) {
      if (ctx && (ctx.state === 'suspended' || (ctx.state as string) === 'interrupted')) {
        ctx.resume().catch(() => {});
      }
    }
  };

  const listeners: Array<{ target: EventTarget; type: string; fn: EventListener }> = [];
  const bind = (target: EventTarget, type: string, fn: EventListener) => {
    target.addEventListener(type, fn);
    listeners.push({ target, type, fn });
  };

  bind(document, 'visibilitychange', resumeAll);
  bind(window, 'pageshow', resumeAll);
  bind(window, 'focus', resumeAll);

  for (const ctx of getContexts()) {
    if (ctx) bind(ctx, 'statechange', resumeAll);
  }

  // Periodic lightweight check keeps mobile WebViews awake during screen-off calls
  const intervalId = window.setInterval(resumeAll, 4000);

  return () => {
    window.clearInterval(intervalId);
    for (const l of listeners) {
      try { l.target.removeEventListener(l.type, l.fn); } catch {}
    }
  };
}
