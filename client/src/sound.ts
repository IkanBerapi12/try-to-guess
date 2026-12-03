class SoundEffects {
  private ctx: AudioContext | null = null;
  public muted = false;

  private getContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private tone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    gain = 0.07,
    delay = 0
  ) {
    const ctx = this.getContext();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    const t = ctx.currentTime + delay;
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + duration);
  }

  hit() {
    this.tone(523.25, 0.08, 'triangle', 0.08, 0);
    this.tone(659.25, 0.1, 'triangle', 0.08, 0.07);
    this.tone(783.99, 0.15, 'sine', 0.08, 0.14);
  }

  miss() {
    this.tone(330, 0.09, 'triangle', 0.06, 0);
    this.tone(246.94, 0.16, 'triangle', 0.06, 0.08);
  }

  setComplete() {
    this.tone(587.33, 0.09, 'sine', 0.09, 0);
    this.tone(739.99, 0.09, 'sine', 0.09, 0.08);
    this.tone(880, 0.11, 'sine', 0.09, 0.16);
    this.tone(1174.66, 0.22, 'sine', 0.1, 0.24);
  }

  card() {
    this.tone(440, 0.06, 'triangle', 0.05, 0);
  }

  victory() {
    this.tone(523.25, 0.12, 'sine', 0.09, 0);
    this.tone(659.25, 0.12, 'sine', 0.09, 0.11);
    this.tone(783.99, 0.12, 'sine', 0.09, 0.22);
    this.tone(1046.5, 0.3, 'sine', 0.1, 0.33);
  }
}

export const sfx = new SoundEffects();
