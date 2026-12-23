// Synthesised sound: a little engine, a cheerful bass-and-arp loop and the
// one-shot cues for crates, boosts, hits and the finish. No audio files —
// everything is oscillators and filtered noise, started on first input.

export class GameAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.musicTimer = null;
    this.step = 0;
    this.engineOsc = null;
    this.engineGain = null;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    // Engine: a sawtooth through a low-pass, pitched by speed each frame.
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 70;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 620;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc.connect(filter).connect(this.engineGain).connect(this.master);
    this.engineOsc.start();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  setEngine(speedFrac, racing) {
    if (!this.ctx || !this.engineOsc) return;
    const t = this.ctx.currentTime;
    this.engineOsc.frequency.setTargetAtTime(64 + speedFrac * 210, t, 0.06);
    this.engineGain.gain.setTargetAtTime(racing ? 0.035 + speedFrac * 0.03 : 0, t, 0.09);
  }

  tone(freq, dur = 0.16, type = 'square', vol = 0.16, slideTo = null, delay = 0) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  noise(dur = 0.3, vol = 0.2, freq = 900, delay = 0) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    const gain = this.ctx.createGain();
    gain.gain.value = vol;
    src.connect(filter).connect(gain).connect(this.master);
    src.start(t0);
  }

  cue(name) {
    if (!this.ctx) return;
    switch (name) {
      case 'count': this.tone(440, 0.14, 'square', 0.18); break;
      case 'go': this.tone(880, 0.42, 'square', 0.22); this.noise(0.5, 0.1, 1400); break;
      case 'crate': this.tone(660, 0.1, 'triangle', 0.2); this.tone(990, 0.14, 'triangle', 0.2, null, 0.08); break;
      case 'itemReady': this.tone(784, 0.1, 'square', 0.14); this.tone(1175, 0.16, 'square', 0.14, null, 0.09); break;
      case 'boost': case 'pad': case 'driftBoost':
        this.noise(0.45, 0.22, 700); this.tone(220, 0.4, 'sawtooth', 0.1, 660); break;
      case 'shield': this.tone(523, 0.25, 'sine', 0.2, 784); break;
      case 'shieldBlock': case 'pop': this.tone(980, 0.18, 'sine', 0.22, 320); break;
      case 'drop': this.tone(330, 0.16, 'triangle', 0.16, 180); break;
      case 'lantern': this.tone(1046, 0.3, 'sine', 0.16, 1568); break;
      case 'spin': this.tone(700, 0.55, 'square', 0.16, 140); this.noise(0.4, 0.16, 500); break;
      case 'rivalSpin': this.tone(520, 0.3, 'triangle', 0.08, 200); break;
      case 'bump': this.noise(0.12, 0.18, 260); break;
      case 'finalLap': [659, 784, 1046].forEach((f, i) => this.tone(f, 0.18, 'square', 0.16, null, i * 0.11)); break;
      case 'finish':
        [523, 659, 784, 1046, 784, 1046].forEach((f, i) => this.tone(f, 0.24, 'square', 0.18, null, i * 0.14));
        this.noise(1.4, 0.12, 1800, 0.2);
        break;
      default: break;
    }
  }

  startMusic() {
    if (!this.ctx || this.musicTimer) return;
    // A sunny I–V–vi–IV loop: bass on the beat, sparkle arpeggio on top.
    const roots = [130.81, 98.0, 110.0, 87.31]; // C3 G2 A2 F2
    const arp = [523.25, 659.25, 783.99, 659.25, 587.33, 783.99, 880.0, 783.99];
    this.musicTimer = setInterval(() => {
      if (this.muted) return;
      const bar = Math.floor(this.step / 8) % 4;
      if (this.step % 2 === 0) this.tone(roots[bar] * (this.step % 8 === 6 ? 1.5 : 1), 0.22, 'triangle', 0.14);
      this.tone(arp[this.step % 8] * (bar === 3 ? 0.89 : 1), 0.13, 'square', 0.045);
      this.step += 1;
    }, 190);
  }

  stopMusic() {
    if (this.musicTimer) clearInterval(this.musicTimer);
    this.musicTimer = null;
  }
}
