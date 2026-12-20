// Synthesised sound: engine hum tied to throttle, ring chimes, bridge whoosh,
// hull thuds and a landing fanfare. No audio files, no network.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engine = null;
    this.engineGain = null;
    this.prop = null;
  }

  /** Browsers need a gesture first; main.js calls this on first input. */
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    this.master.connect(this.ctx.destination);
    // Engine: two detuned saws through a low-pass, pitch follows throttle.
    this.engine = this.ctx.createOscillator();
    this.engine.type = 'sawtooth';
    this.prop = this.ctx.createOscillator();
    this.prop.type = 'square';
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engine.connect(filter);
    this.prop.connect(filter);
    filter.connect(this.engineGain);
    this.engineGain.connect(this.master);
    this.engine.start();
    this.prop.start();
  }

  setEngine(throttle, speed, flying) {
    if (!this.ctx || !this.engine) return;
    const t = this.ctx.currentTime;
    const rpm = 52 + throttle * 88 + speed * 0.22;
    this.engine.frequency.setTargetAtTime(rpm, t, 0.08);
    this.prop.frequency.setTargetAtTime(rpm * 2.02, t, 0.08);
    this.engineGain.gain.setTargetAtTime(flying ? 0.045 + throttle * 0.05 : 0, t, 0.12);
  }

  tone(freq, dur, type = 'sine', gain = 0.16, slideTo = null, delay = 0) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  ring(centre) {
    this.tone(880, 0.22, 'sine', 0.18);
    this.tone(1318, 0.3, 'sine', 0.16, null, 0.07);
    if (centre) this.tone(1760, 0.42, 'triangle', 0.18, null, 0.14);
  }

  miss() { this.tone(220, 0.3, 'triangle', 0.12, 164); }
  thud() { this.tone(74, 0.28, 'sine', 0.32, 42); }
  splash() { this.tone(320, 0.4, 'triangle', 0.14, 90); }
  warning() { this.tone(1174, 0.12, 'square', 0.05); }
  click() { this.tone(660, 0.06, 'triangle', 0.08); }

  fanfare(grade) {
    const base = grade >= 3 ? [523, 659, 784, 1046] : [440, 554, 659];
    base.forEach((f, i) => this.tone(f, 0.34, 'triangle', 0.16, null, i * 0.11));
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }
}
