// Soundfactory v0.1.6.0 · Build 10 · 2026-12-06
// Kleiner Flötenton per Web Audio, wenn eine Blockflöte verkauft wird.
const PENTA = [0, 2, 4, 7, 9, 12, 14];

export class Audio {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.last = 0;
    this.step = 0;
  }

  ensure() {
    if (!this.ctx) this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  flute() {
    if (!this.enabled) return;
    this.ensure();
    const now = this.ctx.currentTime;
    if (now - this.last < 0.18) return;
    this.last = now;
    // kleine Melodie: geht die Pentatonik auf und ab
    this.step = (this.step + 1 + Math.floor(Math.random() * 2)) % PENTA.length;
    const freq = 523.25 * Math.pow(2, PENTA[this.step] / 12);
    const ctx = this.ctx;
    const out = ctx.createGain();
    out.gain.setValueAtTime(0, now);
    out.gain.linearRampToValueAtTime(0.12, now + 0.05);
    out.gain.exponentialRampToValueAtTime(0.0008, now + 0.7);
    out.connect(ctx.destination);

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq;
    const vib = ctx.createOscillator();
    vib.frequency.value = 5.5;
    const vibAmt = ctx.createGain();
    vibAmt.gain.value = freq * 0.006;
    vib.connect(vibAmt).connect(osc.frequency);

    // Anblasgeraeusch
    const buf = ctx.createBuffer(1, ctx.sampleRate * 0.15, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = freq * 2; bp.Q.value = 3;
    const nGain = ctx.createGain(); nGain.gain.value = 0.25;
    noise.connect(bp).connect(nGain).connect(out);

    osc.connect(out);
    osc.start(now); vib.start(now); noise.start(now);
    osc.stop(now + 0.75); vib.stop(now + 0.75);
  }

  click() {
    if (!this.enabled) return;
    this.ensure();
    const ctx = this.ctx, now = ctx.currentTime;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = 880; o.type = 'triangle';
    g.gain.setValueAtTime(0.05, now);
    g.gain.exponentialRampToValueAtTime(0.0005, now + 0.08);
    o.connect(g).connect(ctx.destination);
    o.start(now); o.stop(now + 0.09);
  }
}
