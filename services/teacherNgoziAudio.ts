import { NgoziComputedTimeline, NgoziSfxType } from './teacherNgoziService';

export interface NgoziAudioMixConfig {
  musicMode: 'synth' | 'uploaded' | 'none';
  musicVolume: number; // Strictly 0.0 - 0.20 (default 0.12 = 12% well below voice)
  uploadedMusicBuffer?: AudioBuffer | null;
  customSfxBuffers?: Partial<Record<Exclude<NgoziSfxType, 'none'>, AudioBuffer | null>>;
}

export interface ScheduledAudioHandle {
  stop: () => void;
}

class TeacherNgoziAudioEngine {
  private liveCtx: AudioContext | null = null;

  public getLiveContext(): AudioContext {
    if (!this.liveCtx || this.liveCtx.state === 'closed') {
      const Ctx = window.AudioContext || (window as any).webkitAudioContext;
      this.liveCtx = new Ctx();
    }
    if (this.liveCtx.state === 'suspended') {
      this.liveCtx.resume().catch(() => {});
    }
    return this.liveCtx;
  }

  // Clamp music strictly below voiceover (~10–15%, hard max 20%)
  public clampMusicVolume(vol: number): number {
    if (!Number.isFinite(vol)) return 0.12;
    return Math.min(0.2, Math.max(0, vol));
  }

  public playPop(ctx: BaseAudioContext, destination: AudioNode, time: number, volume = 0.24) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, time);
    osc.frequency.exponentialRampToValueAtTime(920, time + 0.045);
    osc.frequency.exponentialRampToValueAtTime(220, time + 0.11);

    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(volume, time + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.12);

    osc.connect(gain);
    gain.connect(destination);
    osc.start(time);
    osc.stop(time + 0.13);
  }

  public playSparkle(ctx: BaseAudioContext, destination: AudioNode, time: number, volume = 0.18) {
    const notes = [1046.5, 1318.51, 1567.98, 2093.0]; // C6 E6 G6 C7
    notes.forEach((freq, i) => {
      const t = time + i * 0.065;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);

      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(volume, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.55);

      osc.connect(gain);
      gain.connect(destination);
      osc.start(t);
      osc.stop(t + 0.58);
    });
  }

  public playWhoosh(ctx: BaseAudioContext, destination: AudioNode, time: number, volume = 0.18) {
    const duration = 0.28;
    const bufferSize = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(420, time);
    filter.frequency.exponentialRampToValueAtTime(2400, time + 0.13);
    filter.frequency.exponentialRampToValueAtTime(550, time + duration);
    filter.Q.value = 2.4;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(volume, time + 0.09);
    gain.gain.exponentialRampToValueAtTime(0.001, time + duration);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(destination);
    noise.start(time);
    noise.stop(time + duration + 0.02);
  }

  public playDing(ctx: BaseAudioContext, destination: AudioNode, time: number, volume = 0.26) {
    const freqs = [1318.51, 1975.53]; // E6 + B6 warm bell chime
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(f, time);

      gain.gain.setValueAtTime(0.001, time);
      gain.gain.linearRampToValueAtTime(volume * (idx === 0 ? 1 : 0.45), time + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.72);

      osc.connect(gain);
      gain.connect(destination);
      osc.start(time);
      osc.stop(time + 0.75);
    });
  }

  public previewSfx(sfx: Exclude<NgoziSfxType, 'none'>, customBuffer?: AudioBuffer | null) {
    const ctx = this.getLiveContext();
    if (customBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = customBuffer;
      const g = ctx.createGain();
      g.gain.value = 0.5;
      src.connect(g);
      g.connect(ctx.destination);
      src.start(ctx.currentTime);
      return;
    }
    const now = ctx.currentTime + 0.01;
    if (sfx === 'pop') this.playPop(ctx, ctx.destination, now);
    else if (sfx === 'sparkle') this.playSparkle(ctx, ctx.destination, now);
    else if (sfx === 'whoosh') this.playWhoosh(ctx, ctx.destination, now);
    else if (sfx === 'ding') this.playDing(ctx, ctx.destination, now);
  }

  private triggerSfxAt(
    ctx: BaseAudioContext,
    destination: AudioNode,
    sfx: NgoziSfxType,
    when: number,
    customBuffers?: Partial<Record<Exclude<NgoziSfxType, 'none'>, AudioBuffer | null>>,
    activeStoppers?: Array<() => void>
  ) {
    if (sfx === 'none') return;
    const custom = customBuffers?.[sfx];
    if (custom) {
      const src = ctx.createBufferSource();
      src.buffer = custom;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.42, when);
      src.connect(gain);
      gain.connect(destination);
      src.start(when);
      activeStoppers?.push(() => {
        try {
          src.stop();
        } catch {}
      });
      return;
    }

    if (sfx === 'pop') this.playPop(ctx, destination, when);
    else if (sfx === 'sparkle') this.playSparkle(ctx, destination, when);
    else if (sfx === 'whoosh') this.playWhoosh(ctx, destination, when);
    else if (sfx === 'ding') this.playDing(ctx, destination, when);
  }

  private scheduleGentleChildrensMelody(
    ctx: BaseAudioContext,
    destination: AudioNode,
    startAudioTime: number,
    offsetSec: number,
    totalDurationSec: number,
    volume: number,
    activeStoppers: Array<() => void>
  ) {
    const remaining = Math.max(0.1, totalDurationSec - offsetSec);
    const masterGain = ctx.createGain();
    const clampedVol = this.clampMusicVolume(volume);
    masterGain.gain.setValueAtTime(clampedVol, startAudioTime);

    const fadeStart = startAudioTime + Math.max(0, remaining - 1.1);
    masterGain.gain.setValueAtTime(clampedVol, fadeStart);
    masterGain.gain.linearRampToValueAtTime(0.0005, startAudioTime + remaining);
    masterGain.connect(destination);

    // Cheerful C-major pentatonic glockenspiel & soft bass progression
    const progression = [
      [261.63, 329.63, 392.0, 523.25], // C major
      [174.61, 220.0, 261.63, 349.23], // F major
      [196.0, 246.94, 293.66, 392.0], // G major
      [261.63, 329.63, 392.0, 523.25] // C major
    ];
    const stepSec = 0.45;
    const firstStep = Math.floor(offsetSec / stepSec);
    const lastStep = Math.ceil(totalDurationSec / stepSec);

    for (let step = firstStep; step < lastStep; step++) {
      const timelinePos = step * stepSec;
      if (timelinePos < offsetSec - 0.02) continue;
      const playAt = startAudioTime + (timelinePos - offsetSec);
      const bar = Math.floor(step / 4) % progression.length;
      const chord = progression[bar];
      const noteInBar = step % 4;

      const osc = ctx.createOscillator();
      const noteGain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(chord[noteInBar], playAt);

      noteGain.gain.setValueAtTime(0.001, playAt);
      noteGain.gain.linearRampToValueAtTime(0.38, playAt + 0.02);
      noteGain.gain.exponentialRampToValueAtTime(0.001, playAt + stepSec * 0.88);

      osc.connect(noteGain);
      noteGain.connect(masterGain);
      osc.start(playAt);
      osc.stop(playAt + stepSec * 0.92);
      activeStoppers.push(() => {
        try {
          osc.stop();
        } catch {}
      });

      if (noteInBar === 0) {
        const bass = ctx.createOscillator();
        const bassGain = ctx.createGain();
        bass.type = 'triangle';
        bass.frequency.setValueAtTime(chord[0] / 2, playAt);
        bassGain.gain.setValueAtTime(0.001, playAt);
        bassGain.gain.linearRampToValueAtTime(0.32, playAt + 0.04);
        bassGain.gain.exponentialRampToValueAtTime(0.001, playAt + stepSec * 3.6);
        bass.connect(bassGain);
        bassGain.connect(masterGain);
        bass.start(playAt);
        bass.stop(playAt + stepSec * 3.75);
        activeStoppers.push(() => {
          try {
            bass.stop();
          } catch {}
        });
      }
    }
  }

  public scheduleTimelinePlayback(options: {
    ctx: BaseAudioContext;
    destination: AudioNode;
    timeline: NgoziComputedTimeline;
    lineBuffers: Map<string, AudioBuffer>;
    mixConfig: NgoziAudioMixConfig;
    startOffsetSec?: number;
    anchorAudioTime?: number;
  }): ScheduledAudioHandle {
    const {
      ctx,
      destination,
      timeline,
      lineBuffers,
      mixConfig,
      startOffsetSec = 0,
      anchorAudioTime = ctx.currentTime + 0.04
    } = options;

    const activeStoppers: Array<() => void> = [];
    const totalDuration = timeline.totalDurationSec;

    // 1. Master Voice Bus (full clear teacher voice level)
    const voiceBus = ctx.createGain();
    voiceBus.gain.setValueAtTime(1.0, anchorAudioTime);
    voiceBus.connect(destination);

    // 2. Schedule Music Bed (strictly 10-15% volume below voice)
    const musicVol = this.clampMusicVolume(mixConfig.musicVolume);
    if (mixConfig.musicMode === 'uploaded' && mixConfig.uploadedMusicBuffer && musicVol > 0) {
      const musicGain = ctx.createGain();
      const remaining = Math.max(0.1, totalDuration - startOffsetSec);
      musicGain.gain.setValueAtTime(musicVol, anchorAudioTime);
      musicGain.gain.setValueAtTime(musicVol, anchorAudioTime + Math.max(0, remaining - 1.1));
      musicGain.gain.linearRampToValueAtTime(0.0005, anchorAudioTime + remaining);
      musicGain.connect(destination);

      const src = ctx.createBufferSource();
      src.buffer = mixConfig.uploadedMusicBuffer;
      src.loop = true;
      const loopOffset = startOffsetSec % mixConfig.uploadedMusicBuffer.duration;
      src.connect(musicGain);
      src.start(anchorAudioTime, loopOffset, remaining + 0.05);
      activeStoppers.push(() => {
        try {
          src.stop();
        } catch {}
      });
    } else if (mixConfig.musicMode === 'synth' && musicVol > 0) {
      this.scheduleGentleChildrensMelody(
        ctx,
        destination,
        anchorAudioTime,
        startOffsetSec,
        totalDuration,
        musicVol,
        activeStoppers
      );
    }

    // 3. Schedule Every Measured Voiceover Clip + Exact Timed SFX
    for (const seg of timeline.segments) {
      // Voice clip
      const buf = lineBuffers.get(seg.lineId);
      if (buf && seg.audioEndSec > startOffsetSec) {
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.connect(voiceBus);

        if (startOffsetSec <= seg.startSec) {
          const when = anchorAudioTime + (seg.startSec - startOffsetSec);
          src.start(when);
        } else {
          const skip = startOffsetSec - seg.startSec;
          const rem = Math.max(0.01, buf.duration - skip);
          src.start(anchorAudioTime, skip, rem);
        }
        activeStoppers.push(() => {
          try {
            src.stop();
          } catch {}
        });
      }

      // Entry SFX when segment starts
      if (seg.line.sfx !== 'none' && seg.startSec >= startOffsetSec - 0.05) {
        const sfxTime = anchorAudioTime + Math.max(0, seg.startSec - startOffsetSec);
        this.triggerSfxAt(ctx, destination, seg.line.sfx, sfxTime, mixConfig.customSfxBuffers, activeStoppers);
      }

      // "Ding!" at end of 3-second silent answer pause when reveal begins
      if (seg.line.type === 'question' && seg.pauseSec > 0) {
        const revealAt = seg.pauseEndSec;
        if (revealAt >= startOffsetSec - 0.05) {
          const dingTime = anchorAudioTime + Math.max(0, revealAt - startOffsetSec);
          this.triggerSfxAt(ctx, destination, 'ding', dingTime, mixConfig.customSfxBuffers, activeStoppers);
        }
      }
    }

    return {
      stop: () => {
        for (const fn of activeStoppers) fn();
      }
    };
  }
}

export const ngoziAudioEngine = new TeacherNgoziAudioEngine();
