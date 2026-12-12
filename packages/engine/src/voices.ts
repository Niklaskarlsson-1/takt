/**
 * Röster: ett ljud som spelas från att det startar tills det tystnat.
 * Trummorna är syntetiserade från sinusvågor och brus i stället för samplingar,
 * så motorn behöver inga ljudfiler.
 */

import { Envelope, Filter, Noise, Oscillator, drive } from './dsp';
import type { DrumKind, SynthTrack } from './song';
import { midiToFreq } from './theory';

export interface Voice {
  /** Vilket spår rösten hör till, för volym, panorering och sändningar. */
  track: string;
  done: boolean;
  next(): number;
  /** Släpp tangenten: rösten tonar ut. */
  release(): void;
}

const expDecay = (seconds: number, sampleRate: number) => Math.exp(-1 / Math.max(1, seconds * sampleRate));

export class DrumVoice implements Voice {
  done = false;
  private t = 0;
  private osc = new Oscillator();
  private filter = new Filter();
  private filter2 = new Filter();
  private amp = 1;
  private noiseAmp = 1;
  private ampCoef: number;
  private noiseCoef: number;
  private pitch: number;
  private tuneRatio: number;

  constructor(
    public track: DrumKind,
    private velocity: number,
    tune: number,
    decay: number,
    private sampleRate: number,
    private noise: Noise
  ) {
    this.tuneRatio = 2 ** (tune / 12);
    const len = 0.4 + decay * 1.2; // 0,4–1,6 gånger standardlängden
    const seconds: Record<DrumKind, [number, number]> = {
      kick: [0.18 * len, 0.01],
      snare: [0.06 * len, 0.09 * len],
      clap: [0.01, 0.12 * len],
      hat: [0.01, 0.025 * len],
      openhat: [0.01, 0.18 * len],
      tom: [0.16 * len, 0.01],
    };
    const [tone, noiseLen] = seconds[track];
    this.ampCoef = expDecay(tone, sampleRate);
    this.noiseCoef = expDecay(noiseLen, sampleRate);
    this.pitch = { kick: 160, snare: 190, clap: 0, hat: 0, openhat: 0, tom: 140 }[track] * this.tuneRatio;
  }

  release() {
    // Trummor spelar alltid klart, utom öppen hihat som stängs av en vanlig hihat.
    if (this.track === 'openhat') this.noiseCoef = expDecay(0.01, this.sampleRate);
  }

  next(): number {
    const sr = this.sampleRate;
    const time = this.t / sr;
    this.t++;
    let out = 0;

    switch (this.track) {
      case 'kick': {
        // Tonen faller snabbt från ~160 Hz till ~45 Hz: det ger "dunsen".
        const freq = 45 * this.tuneRatio + (this.pitch - 45 * this.tuneRatio) * Math.exp(-time * 28);
        out = this.osc.next('sine', freq, sr) * this.amp;
        if (time < 0.004) out += this.noise.next() * 0.25 * (1 - time / 0.004); // klick i anslaget
        this.amp *= this.ampCoef;
        out = drive(out, 0.25);
        break;
      }
      case 'tom': {
        const freq = this.pitch * (0.6 + 0.4 * Math.exp(-time * 12));
        out = this.osc.next('sine', freq, sr) * this.amp;
        this.amp *= this.ampCoef;
        break;
      }
      case 'snare': {
        const tone = this.osc.next('triangle', this.pitch * (1 + 0.5 * Math.exp(-time * 40)), sr) * this.amp * 0.6;
        const n = this.filter.highpass(this.noise.next(), 1800, 0.1, sr) * this.noiseAmp;
        out = tone + n * 0.8;
        this.amp *= this.ampCoef;
        this.noiseAmp *= this.noiseCoef;
        break;
      }
      case 'clap': {
        // Tre snabba smällar följda av en svans, som när flera klappar samtidigt.
        const env = time < 0.03 ? Math.exp(-((time % 0.01) * 300)) : this.noiseAmp;
        if (time >= 0.03) this.noiseAmp *= this.noiseCoef;
        out = this.filter.bandpass(this.noise.next(), 1100 * this.tuneRatio, 0.35, sr) * env * 2.2;
        break;
      }
      case 'hat':
      case 'openhat': {
        const n = this.filter.highpass(this.noise.next(), 7000 * this.tuneRatio, 0.2, sr);
        out = this.filter2.highpass(n, 9000 * this.tuneRatio, 0, sr) * this.noiseAmp * 0.7;
        this.noiseAmp *= this.noiseCoef;
        break;
      }
    }

    const silent =
      this.track === 'kick' || this.track === 'tom'
        ? this.amp < 1e-4
        : this.track === 'snare'
          ? this.amp < 1e-4 && this.noiseAmp < 1e-4
          : time > 0.03 && this.noiseAmp < 1e-4;
    if (silent) this.done = true;
    return out * this.velocity;
  }
}

/** Tidsparametrar 0–1 görs om till sekunder med en kurva, så små värden går att finjustera. */
export const seconds = {
  attack: (v: number) => 0.001 + v * v * 2,
  decay: (v: number) => 0.02 + v * v * 2,
  release: (v: number) => 0.02 + v * v * 3,
};

/** cutoff 0–1 görs om till 40 Hz–20 kHz på en logaritmisk skala, som örat hör. */
export const cutoffHz = (v: number) => 40 * 2 ** (v * 9);

export class SynthVoice implements Voice {
  done = false;
  private osc1 = new Oscillator(0);
  private osc2 = new Oscillator(0.37);
  private filter = new Filter();
  private amp = new Envelope();
  private filterEnv = new Envelope();
  private freq: number;
  /** Hur många sampel tills tonen släpps. */
  private remaining: number;

  constructor(
    public track: string,
    private params: SynthTrack,
    pitch: number,
    private velocity: number,
    durationSamples: number,
    private sampleRate: number
  ) {
    this.freq = midiToFreq(pitch);
    this.remaining = durationSamples;
    const p = params;
    this.amp.start(seconds.attack(p.attack), seconds.decay(p.decay), p.sustain, seconds.release(p.release), sampleRate);
    this.filterEnv.start(seconds.attack(p.attack) * 0.5, seconds.decay(p.decay), 0, seconds.release(p.release), sampleRate);
  }

  /** Uppdatera parametrar medan tonen spelar, så att vridningar på rattar hörs direkt. */
  setParams(params: SynthTrack) {
    this.params = params;
  }

  release() {
    this.amp.release();
    this.filterEnv.release();
  }

  next(): number {
    if (this.remaining > 0 && --this.remaining === 0) this.release();
    const p = this.params;
    const sr = this.sampleRate;

    let v: number;
    if (p.detune > 0) {
      const spread = 2 ** ((p.detune * 18) / 1200); // upp till 18 cent
      v = (this.osc1.next(p.wave, this.freq * spread, sr) + this.osc2.next(p.wave, this.freq / spread, sr)) * 0.5;
    } else {
      v = this.osc1.next(p.wave, this.freq, sr);
    }

    const env = this.amp.next();
    const fenv = this.filterEnv.next();
    const cutoff = cutoffHz(p.cutoff) * 2 ** (p.envAmount * 5 * fenv);
    v = this.filter.lowpass(v, cutoff, p.resonance, sr);
    v = drive(v, p.drive);

    if (this.amp.stage === 'off') this.done = true;
    return v * env * this.velocity * 0.5;
  }
}
