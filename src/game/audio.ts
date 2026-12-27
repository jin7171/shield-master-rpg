type SfxKind =
  | 'click'
  | 'slash'
  | 'heavy_hit'
  | 'shield_clang'
  | 'abyss'
  | 'pulse'
  | 'lightning'
  | 'heal'
  | 'telegraph'
  | 'combo'
  | 'victory'
  | 'defeat';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtor) return null;
      this.ctx = new AudioCtor();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(val: boolean): void {
    this.muted = val;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  public play(kind: SfxKind): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const jitter = 0.94 + Math.random() * 0.12;

    const tone = (
      freqStart: number,
      freqEnd: number,
      duration: number,
      type: OscillatorType,
      gainPeak: number,
      delay = 0
    ) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freqStart * jitter, now + delay);
      osc.frequency.exponentialRampToValueAtTime(Math.max(24, freqEnd * jitter), now + delay + duration);

      gain.gain.setValueAtTime(0.0001, now + delay);
      gain.gain.linearRampToValueAtTime(gainPeak, now + delay + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + delay + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + delay);
      osc.stop(now + delay + duration + 0.02);
    };

    switch (kind) {
      case 'click':
        tone(520, 380, 0.06, 'triangle', 0.06);
        break;
      case 'slash':
        tone(420, 140, 0.14, 'sawtooth', 0.11);
        tone(760, 240, 0.09, 'triangle', 0.07, 0.02);
        break;
      case 'heavy_hit':
        tone(170, 48, 0.24, 'sawtooth', 0.16);
        tone(95, 36, 0.28, 'sine', 0.18, 0.01);
        break;
      case 'shield_clang':
        tone(340, 180, 0.18, 'square', 0.09);
        tone(620, 540, 0.22, 'triangle', 0.08, 0.01);
        break;
      case 'abyss':
        tone(120, 52, 0.42, 'sine', 0.17);
        tone(210, 88, 0.36, 'triangle', 0.09, 0.05);
        break;
      case 'pulse':
        tone(140, 34, 0.45, 'sawtooth', 0.18);
        tone(290, 62, 0.34, 'triangle', 0.14, 0.03);
        tone(520, 140, 0.22, 'sine', 0.1, 0.08);
        break;
      case 'lightning':
        tone(920, 180, 0.16, 'sawtooth', 0.11);
        tone(640, 110, 0.24, 'square', 0.08, 0.06);
        break;
      case 'heal':
        tone(440, 554, 0.18, 'sine', 0.09);
        tone(554, 659, 0.22, 'sine', 0.09, 0.09);
        break;
      case 'telegraph':
        tone(220, 330, 0.25, 'sawtooth', 0.1);
        tone(330, 440, 0.3, 'triangle', 0.1, 0.18);
        break;
      case 'combo':
        tone(330, 660, 0.18, 'triangle', 0.12);
        tone(495, 880, 0.22, 'sawtooth', 0.11, 0.08);
        tone(160, 46, 0.38, 'sine', 0.16, 0.16);
        break;
      case 'victory':
        tone(392, 392, 0.15, 'triangle', 0.1, 0);
        tone(494, 494, 0.15, 'triangle', 0.1, 0.13);
        tone(587, 587, 0.18, 'triangle', 0.11, 0.26);
        tone(784, 784, 0.42, 'triangle', 0.12, 0.42);
        break;
      case 'defeat':
        tone(330, 294, 0.24, 'triangle', 0.1, 0);
        tone(277, 220, 0.32, 'triangle', 0.1, 0.22);
        tone(196, 146, 0.45, 'sine', 0.12, 0.48);
        break;
    }
  }
}

export const soundEngine = new SoundEngine();
