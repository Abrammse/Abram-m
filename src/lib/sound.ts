// Festive Web Audio + iOS Media-Playback Sound Engine for Secret Santa

// Tiny valid 1-sample silent WAV used to switch iOS Safari/Chrome audio session
// to Media Playback on user interaction so sound works even with silent switch on.
const SILENT_WAV_DATA_URI =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

class ChristmasSoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private enabled = true;
  private unlocked = false;
  private bgTimer: number | null = null;
  private bgPlaying = false;
  private bgStep = 0;

  constructor() {
    if (typeof window !== 'undefined') {
      const unlockOnce = () => {
        this.unlock();
      };
      window.addEventListener('touchstart', unlockOnce, { passive: true, once: true });
      window.addEventListener('pointerdown', unlockOnce, { passive: true, once: true });
      window.addEventListener('click', unlockOnce, { passive: true, once: true });
    }
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public isUnlocked(): boolean {
    return this.unlocked;
  }

  public setEnabled(next: boolean): void {
    this.enabled = next;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(next ? 0.85 : 0, this.ctx.currentTime, 0.02);
    }
    if (!next) {
      this.stopBackgroundMusic();
    } else {
      this.unlock();
    }
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      const compressor = this.ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-14, this.ctx.currentTime);
      compressor.knee.setValueAtTime(18, this.ctx.currentTime);
      compressor.ratio.setValueAtTime(6, this.ctx.currentTime);
      compressor.attack.setValueAtTime(0.005, this.ctx.currentTime);
      compressor.release.setValueAtTime(0.15, this.ctx.currentTime);

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(this.enabled ? 0.85 : 0, this.ctx.currentTime);

      this.masterGain.connect(compressor);
      compressor.connect(this.ctx.destination);
    }
    return this.ctx;
  }

  /**
   * Must be called synchronously inside a user tap/click handler BEFORE any `await`
   * so iOS Safari/Chrome unlocks audio for subsequent async wheel ticks & fanfare.
   */
  public unlock(): void {
    if (typeof window === 'undefined') return;

    // iOS 17+ Web AudioSession API: ensures playback channel works on iPhone
    try {
      const nav = navigator as unknown as { audioSession?: { type: string } };
      if (nav.audioSession) {
        nav.audioSession.type = 'playback';
      }
    } catch {
      // Ignore unsupported browsers
    }

    const ctx = this.ensureContext();
    if (!ctx) return;

    if (ctx.state === 'suspended') {
      void ctx.resume();
    }

    if (!this.unlocked) {
      this.unlocked = true;
      // Prime HTMLAudioElement on iOS so hardware media volume controls sound
      try {
        const silentAudio = new Audio(SILENT_WAV_DATA_URI);
        silentAudio.setAttribute('playsinline', 'true');
        void silentAudio.play().catch(() => undefined);
      } catch {
        // Ignore
      }

      // Play a 1-sample silent buffer directly into AudioContext
      try {
        const buffer = ctx.createBuffer(1, 1, 22050);
        const src = ctx.createBufferSource();
        src.buffer = buffer;
        src.connect(ctx.destination);
        src.start(0);
      } catch {
        // Ignore
      }
    }
  }

  private runWhenReady(fn: (ctx: AudioContext, dest: AudioNode) => void): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const dest = this.masterGain;

    if (ctx.state === 'suspended') {
      void ctx
        .resume()
        .then(() => {
          if (this.enabled && ctx.state === 'running') {
            fn(ctx, dest);
          }
        })
        .catch(() => undefined);
      return;
    }

    fn(ctx, dest);
  }

  private scheduleBellNote(
    ctx: AudioContext,
    dest: AudioNode,
    freq: number,
    startTime: number,
    duration: number,
    volume: number,
  ): void {
    // Primary warm tone
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, startTime);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0008, startTime + duration);

    osc.connect(gain);
    gain.connect(dest);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);

    // Bright sleigh-bell harmonic overtone (2x frequency)
    const harmonic = ctx.createOscillator();
    const hGain = ctx.createGain();
    harmonic.type = 'sine';
    harmonic.frequency.setValueAtTime(freq * 2, startTime);

    hGain.gain.setValueAtTime(0.0001, startTime);
    hGain.gain.linearRampToValueAtTime(volume * 0.35, startTime + 0.01);
    hGain.gain.exponentialRampToValueAtTime(0.0005, startTime + duration * 0.65);

    harmonic.connect(hGain);
    hGain.connect(dest);
    harmonic.start(startTime);
    harmonic.stop(startTime + duration * 0.7 + 0.02);
  }

  public playJingle(): void {
    this.unlock();
    this.runWhenReady((ctx, dest) => {
      // Classic "Jingle Bells" opening motif: E5 E5 E5 | E5 E5 E5 | E5 G5 C5 D5 E5
      const melody: Array<{ freq: number; time: number; dur: number }> = [
        { freq: 659.25, time: 0.0, dur: 0.2 },
        { freq: 659.25, time: 0.18, dur: 0.2 },
        { freq: 659.25, time: 0.36, dur: 0.35 },
        { freq: 659.25, time: 0.66, dur: 0.2 },
        { freq: 659.25, time: 0.84, dur: 0.2 },
        { freq: 659.25, time: 1.02, dur: 0.35 },
        { freq: 659.25, time: 1.32, dur: 0.2 },
        { freq: 783.99, time: 1.5, dur: 0.2 },
        { freq: 523.25, time: 1.68, dur: 0.24 },
        { freq: 587.33, time: 1.9, dur: 0.18 },
        { freq: 659.25, time: 2.08, dur: 0.55 },
      ];
      const now = ctx.currentTime + 0.02;
      for (const note of melody) {
        this.scheduleBellNote(ctx, dest, note.freq, now + note.time, note.dur, 0.34);
      }
    });
  }

  public startBackgroundMusic(): void {
    if (!this.enabled || this.bgPlaying) return;
    this.unlock();
    this.bgPlaying = true;
    this.bgStep = 0;

    // Gentle festive Christmas music-box loop (Jingle Bells chorus)
    const loopNotes: Array<number | null> = [
      659.25, 659.25, 659.25, null,
      659.25, 659.25, 659.25, null,
      659.25, 783.99, 523.25, 587.33,
      659.25, null, null, null,
      698.46, 698.46, 698.46, 698.46,
      698.46, 659.25, 659.25, 659.25,
      659.25, 587.33, 587.33, 659.25,
      587.33, null, 783.99, null,
    ];

    const playStep = () => {
      if (!this.enabled || !this.bgPlaying) return;
      const freq = loopNotes[this.bgStep % loopNotes.length];
      this.bgStep += 1;
      if (freq) {
        this.runWhenReady((ctx, dest) => {
          this.scheduleBellNote(ctx, dest, freq, ctx.currentTime + 0.01, 0.34, 0.14);
        });
      }
    };

    playStep();
    this.bgTimer = window.setInterval(playStep, 300);
  }

  public stopBackgroundMusic(): void {
    this.bgPlaying = false;
    if (this.bgTimer !== null) {
      window.clearInterval(this.bgTimer);
      this.bgTimer = null;
    }
  }

  public playTick(pitchFactor = 1): void {
    this.runWhenReady((ctx, dest) => {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(920 * pitchFactor, now);
      osc.frequency.exponentialRampToValueAtTime(280, now + 0.05);

      gain.gain.setValueAtTime(0.32, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);

      osc.connect(gain);
      gain.connect(dest);
      osc.start(now);
      osc.stop(now + 0.06);
    });
  }

  public playRevealFanfare(): void {
    this.runWhenReady((ctx, dest) => {
      const now = ctx.currentTime + 0.02;
      const notes = [
        { freq: 523.25, t: 0.0, d: 0.45, v: 0.34 },
        { freq: 659.25, t: 0.09, d: 0.45, v: 0.36 },
        { freq: 783.99, t: 0.18, d: 0.5, v: 0.38 },
        { freq: 1046.5, t: 0.28, d: 0.9, v: 0.44 },
        { freq: 1318.5, t: 0.42, d: 0.95, v: 0.36 },
        { freq: 1567.98, t: 0.54, d: 1.0, v: 0.32 },
      ];
      for (const n of notes) {
        this.scheduleBellNote(ctx, dest, n.freq, now + n.t, n.d, n.v);
      }
    });
  }
}

export const soundEngine = new ChristmasSoundEngine();
