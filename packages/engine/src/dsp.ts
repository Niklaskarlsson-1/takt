/**
 * Byggstenarna för ljudet. Allt räknas ut sampel för sampel i ren TypeScript,
 * utan Web Audio-noder, så att exakt samma kod kan köras i webbläsarens
 * AudioWorklet och i Node när en låt exporteras.
 */

import type { Wave } from './song';

/** Brus som alltid ger samma följd för samma frö. Gör exporter reproducerbara och testbara. */
export class Noise {
  private state: number;
  constructor(seed = 0x2545f491) {
    this.state = seed >>> 0 || 1;
  }
  next(): number {
    // xorshift32
    let x = this.state;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.state = x >>> 0;
    return (this.state / 0xffffffff) * 2 - 1;
  }
}

/** Mjukar upp hacken i fyrkant- och sågtandsvågor så att de inte låter metalliskt (PolyBLEP). */
function polyBlep(t: number, dt: number): number {
  if (t < dt) {
    t /= dt;
    return t + t - t * t - 1;
  }
  if (t > 1 - dt) {
    t = (t - 1) / dt;
    return t * t + t + t + 1;
  }
  return 0;
}

export class Oscillator {
  phase = 0;
  constructor(phase = 0) {
    this.phase = phase;
  }

  next(wave: Wave, freq: number, sampleRate: number): number {
    const dt = Math.min(freq / sampleRate, 0.5);
    const t = this.phase;
    let v: number;
    switch (wave) {
      case 'saw':
        v = 2 * t - 1 - polyBlep(t, dt);
        break;
      case 'square':
        v = (t < 0.5 ? 1 : -1) + polyBlep(t, dt) - polyBlep((t + 0.5) % 1, dt);
        break;
      case 'triangle':
        v = 1 - 4 * Math.abs(t - 0.5);
        break;
      default:
        v = Math.sin(2 * Math.PI * t);
    }
    this.phase += dt;
    if (this.phase >= 1) this.phase -= 1;
    return v;
  }
}

/**
 * Tillståndsvariabelfilter (Andrew Simpers TPT-variant). Stabilt även när
 * frekvensen ändras snabbt, vilket behövs när envelopet öppnar filtret.
 */
export class Filter {
  private ic1 = 0;
  private ic2 = 0;

  lowpass(input: number, cutoff: number, resonance: number, sampleRate: number): number {
    return this.run(input, cutoff, resonance, sampleRate).low;
  }

  highpass(input: number, cutoff: number, resonance: number, sampleRate: number): number {
    return this.run(input, cutoff, resonance, sampleRate).high;
  }

  bandpass(input: number, cutoff: number, resonance: number, sampleRate: number): number {
    return this.run(input, cutoff, resonance, sampleRate).band;
  }

  private run(v0: number, cutoff: number, resonance: number, sampleRate: number) {
    const fc = Math.min(Math.max(cutoff, 20), sampleRate * 0.45);
    const g = Math.tan((Math.PI * fc) / sampleRate);
    const k = 2 - 1.9 * resonance;
    const a1 = 1 / (1 + g * (g + k));
    const a2 = g * a1;
    const a3 = g * a2;
    const v3 = v0 - this.ic2;
    const v1 = a1 * this.ic1 + a2 * v3;
    const v2 = this.ic2 + a2 * this.ic1 + a3 * v3;
    this.ic1 = 2 * v1 - this.ic1;
    this.ic2 = 2 * v2 - this.ic2;
    return { low: v2, band: v1, high: v0 - k * v1 - v2 };
  }
}

export type EnvStage = 'attack' | 'decay' | 'sustain' | 'release' | 'off';

/** ADSR-envelope. Attack är linjär, decay och release exponentiella som i analoga syntar. */
export class Envelope {
  stage: EnvStage = 'off';
  level = 0;
  private attackStep = 0;
  private decayCoef = 0;
  private releaseCoef = 0;
  private sustain = 0;

  /** Tider i sekunder. */
  start(attack: number, decay: number, sustain: number, release: number, sampleRate: number) {
    this.attackStep = 1 / Math.max(1, attack * sampleRate);
    this.decayCoef = 1 - Math.exp(-1 / Math.max(1, decay * sampleRate * 0.3));
    this.releaseCoef = 1 - Math.exp(-1 / Math.max(1, release * sampleRate * 0.3));
    this.sustain = sustain;
    this.stage = 'attack';
  }

  release() {
    if (this.stage !== 'off') this.stage = 'release';
  }

  next(): number {
    switch (this.stage) {
      case 'attack':
        this.level += this.attackStep;
        if (this.level >= 1) {
          this.level = 1;
          this.stage = 'decay';
        }
        break;
      case 'decay':
        this.level += (this.sustain - this.level) * this.decayCoef;
        if (Math.abs(this.level - this.sustain) < 1e-4) this.stage = 'sustain';
        break;
      case 'sustain':
        this.level = this.sustain;
        break;
      case 'release':
        this.level -= this.level * this.releaseCoef;
        if (this.level < 1e-4) {
          this.level = 0;
          this.stage = 'off';
        }
        break;
    }
    return this.level;
  }
}

/** Mjuk mättnad. 0 = rent, 1 = kraftigt distat. */
export function drive(x: number, amount: number): number {
  if (amount <= 0) return x;
  const gain = 1 + amount * 8;
  return Math.tanh(x * gain) / Math.tanh(gain);
}

/** Ger vänster/höger-förstärkning med konstant upplevd volym. pan: −1 till 1. */
export function panGains(pan: number): [number, number] {
  const angle = ((pan + 1) * Math.PI) / 4;
  return [Math.cos(angle), Math.sin(angle)];
}

// --- Effekter ---------------------------------------------------------------

/** Stereo-eko som studsar mellan vänster och höger, med dämpning i återkopplingen. */
export class PingPongDelay {
  private left: Float32Array;
  private right: Float32Array;
  private index = 0;
  private dampL = 0;
  private dampR = 0;

  constructor(private sampleRate: number) {
    const size = Math.ceil(sampleRate * 2.5);
    this.left = new Float32Array(size);
    this.right = new Float32Array(size);
  }

  process(inL: number, inR: number, delaySeconds: number, feedback: number): [number, number] {
    const size = this.left.length;
    const d = Math.min(size - 1, Math.max(1, Math.round(delaySeconds * this.sampleRate)));
    const read = (this.index - d + size) % size;
    const outL = this.left[read];
    const outR = this.right[read];
    // Ljudet blir mörkare för varje studs, som i ett analogt eko.
    this.dampL += (outR - this.dampL) * 0.35;
    this.dampR += (outL - this.dampR) * 0.35;
    this.left[this.index] = (inL + inR) * 0.5 + this.dampL * feedback;
    this.right[this.index] = this.dampR * feedback;
    this.index = (this.index + 1) % size;
    return [outL, outR];
  }
}

class Comb {
  private buffer: Float32Array;
  private index = 0;
  private store = 0;
  constructor(size: number) {
    this.buffer = new Float32Array(size);
  }
  process(input: number, feedback: number, damp: number): number {
    const out = this.buffer[this.index];
    this.store = out * (1 - damp) + this.store * damp;
    this.buffer[this.index] = input + this.store * feedback;
    this.index = (this.index + 1) % this.buffer.length;
    return out;
  }
}

class Allpass {
  private buffer: Float32Array;
  private index = 0;
  constructor(size: number) {
    this.buffer = new Float32Array(size);
  }
  process(input: number): number {
    const buffered = this.buffer[this.index];
    this.buffer[this.index] = input + buffered * 0.5;
    this.index = (this.index + 1) % this.buffer.length;
    return buffered - input;
  }
}

/** Freeverb: åtta kamfilter och fyra allpassfilter per kanal. */
export class Reverb {
  private combsL: Comb[];
  private combsR: Comb[];
  private allL: Allpass[];
  private allR: Allpass[];

  constructor(sampleRate: number) {
    const scale = sampleRate / 44100;
    const combs = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617];
    const alls = [556, 441, 341, 225];
    const spread = 23;
    this.combsL = combs.map((c) => new Comb(Math.round(c * scale)));
    this.combsR = combs.map((c) => new Comb(Math.round((c + spread) * scale)));
    this.allL = alls.map((a) => new Allpass(Math.round(a * scale)));
    this.allR = alls.map((a) => new Allpass(Math.round((a + spread) * scale)));
  }

  process(inL: number, inR: number, size: number): [number, number] {
    const input = (inL + inR) * 0.015;
    const feedback = 0.7 + size * 0.28;
    const damp = 0.45 - size * 0.25;
    let outL = 0;
    let outR = 0;
    for (let i = 0; i < 8; i++) {
      outL += this.combsL[i].process(input, feedback, damp);
      outR += this.combsR[i].process(input, feedback, damp);
    }
    for (let i = 0; i < 4; i++) {
      outL = this.allL[i].process(outL);
      outR = this.allR[i].process(outR);
    }
    return [outL, outR];
  }
}
