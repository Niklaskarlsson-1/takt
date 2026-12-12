/**
 * Renderaren spelar en låt: den räknar ut när varje trumslag och ton ska
 * starta, håller koll på rösterna och mixar dem genom effekterna till
 * vänster och höger kanal. Den används både live (en bit på 128 sampel i
 * taget i en AudioWorklet) och för export (hela låten på en gång).
 */

import { Noise, PingPongDelay, Reverb, drive, panGains } from './dsp';
import { STEPS_PER_BAR, type DrumKind, type SongData, type SynthTrack, type TrackMix } from './song';
import { DrumVoice, SynthVoice, type Voice } from './voices';

const DELAY_STEPS = { '1/8': 2, '3/16': 3, '1/4': 4 } as const;
const MAX_VOICES = 48;

interface ScheduledEvent {
  /** Var i loopen händelsen startar, i sampel. */
  at: number;
  step: number;
  kind: 'drum' | 'note';
  track: string;
  pitch: number;
  velocity: number;
  /** För toner: hur länge tangenten hålls, i sampel. */
  duration: number;
}

export class Renderer {
  private song: SongData | null = null;
  private events: ScheduledEvent[] = [];
  private loopLength = 1;
  private stepLength = 1;
  /** Position i loopen, i sampel. */
  private position = 0;
  private nextEvent = 0;
  private voices: Voice[] = [];
  private noise = new Noise();
  private delay: PingPongDelay;
  private reverb: Reverb;
  private mix = new Map<string, { l: number; r: number; reverb: number; delay: number; audible: boolean }>();
  playing = false;

  constructor(readonly sampleRate: number) {
    this.delay = new PingPongDelay(sampleRate);
    this.reverb = new Reverb(sampleRate);
  }

  /** Byt låt utan att tappa takten: positionen behålls som andel av loopen. */
  setSong(song: SongData) {
    const fraction = this.song ? this.position / this.loopLength : 0;
    this.song = song;
    this.stepLength = Math.round((this.sampleRate * 60) / song.bpm / 4);
    this.loopLength = this.stepLength * STEPS_PER_BAR * song.bars;
    this.position = Math.floor(fraction * this.loopLength) % this.loopLength;
    this.events = this.schedule(song);
    this.nextEvent = this.events.findIndex((e) => e.at >= this.position);
    if (this.nextEvent < 0) this.nextEvent = this.events.length;
    this.updateMix(song);
    for (const v of this.voices) {
      if (v instanceof SynthVoice) {
        const params = song.synths.find((s) => s.id === v.track);
        if (params) v.setParams(params);
      }
    }
  }

  play(fromStep = 0) {
    this.playing = true;
    this.seek(fromStep);
  }

  stop() {
    this.playing = false;
    for (const v of this.voices) v.release();
  }

  seek(step: number) {
    this.position = (Math.max(0, step) * this.stepLength) % this.loopLength;
    this.nextEvent = this.events.findIndex((e) => e.at >= this.position);
    if (this.nextEvent < 0) this.nextEvent = this.events.length;
  }

  /** Steget som spelas just nu (0 till takter × 16 − 1). */
  get currentStep(): number {
    return Math.floor(this.position / this.stepLength);
  }

  /** Spela ett ljud direkt, t.ex. när man klickar i rutnätet. */
  audition(track: string, pitch = 60, velocity = 0.9) {
    if (!this.song) return;
    const drum = this.song.drums.find((d) => d.kind === track);
    if (drum) {
      this.start({ at: 0, step: 0, kind: 'drum', track, pitch: 0, velocity, duration: 0 });
      return;
    }
    this.start({ at: 0, step: 0, kind: 'note', track, pitch, velocity, duration: this.stepLength * 2 });
  }

  /**
   * Fyll buffertarna med ljud. Anropas med 128 sampel i taget i webbläsaren
   * och med större bitar vid export.
   */
  process(left: Float32Array, right: Float32Array, offset = 0, frames = left.length) {
    const song = this.song;
    for (let i = offset; i < offset + frames; i++) {
      if (song && this.playing) {
        while (this.nextEvent < this.events.length && this.events[this.nextEvent].at <= this.position) {
          this.start(this.events[this.nextEvent++]);
        }
      }

      let l = 0;
      let r = 0;
      let revL = 0;
      let revR = 0;
      let dlyL = 0;
      let dlyR = 0;

      for (let v = this.voices.length - 1; v >= 0; v--) {
        const voice = this.voices[v];
        const sample = voice.next();
        if (voice.done) {
          this.voices.splice(v, 1);
          continue;
        }
        const m = this.mix.get(voice.track);
        if (!m || !m.audible) continue;
        const sl = sample * m.l;
        const sr = sample * m.r;
        l += sl;
        r += sr;
        revL += sl * m.reverb;
        revR += sr * m.reverb;
        dlyL += sl * m.delay;
        dlyR += sr * m.delay;
      }

      if (song) {
        const delaySeconds = (DELAY_STEPS[song.delayTime] * this.stepLength) / this.sampleRate;
        const [dl, dr] = this.delay.process(dlyL, dlyR, delaySeconds, song.delayFeedback);
        const [rl, rr] = this.reverb.process(revL + dl * 0.3, revR + dr * 0.3, song.reverbSize);
        l += dl + rl;
        r += dr + rr;
        const master = song.masterVolume * 0.9;
        // Mjuk begränsning så att det aldrig klipper hårt, hur mycket man än skruvar upp.
        left[i] = drive(l * master, 0.15);
        right[i] = drive(r * master, 0.15);
      } else {
        left[i] = 0;
        right[i] = 0;
      }

      if (this.playing) {
        this.position++;
        if (this.position >= this.loopLength) {
          this.position = 0;
          this.nextEvent = 0;
        }
      }
    }
  }

  private start(e: ScheduledEvent) {
    const song = this.song!;
    if (e.kind === 'drum') {
      const d = song.drums.find((x) => x.kind === e.track)!;
      // En vanlig hihat stänger en öppen, som på ett riktigt trumset.
      if (e.track === 'hat') for (const v of this.voices) if (v.track === 'openhat') v.release();
      this.voices.push(new DrumVoice(d.kind as DrumKind, e.velocity, d.tune, d.decay, this.sampleRate, this.noise));
    } else {
      const s = song.synths.find((x) => x.id === e.track);
      if (!s) return;
      this.voices.push(new SynthVoice(s.id, s, e.pitch, e.velocity, e.duration, this.sampleRate));
    }
    // För många röster samtidigt: släpp de äldsta så att datorn hänger med.
    if (this.voices.length > MAX_VOICES) this.voices.splice(0, this.voices.length - MAX_VOICES);
  }

  private schedule(song: SongData): ScheduledEvent[] {
    const steps = STEPS_PER_BAR * song.bars;
    const swingOffset = Math.round(song.swing * this.stepLength * 0.66);
    const at = (step: number) => step * this.stepLength + (step % 2 === 1 ? swingOffset : 0);
    const events: ScheduledEvent[] = [];

    for (const d of song.drums) {
      for (let step = 0; step < steps; step++) {
        const velocity = d.steps[step];
        if (velocity > 0) events.push({ at: at(step), step, kind: 'drum', track: d.kind, pitch: 0, velocity, duration: 0 });
      }
    }
    for (const s of song.synths) {
      for (const n of s.notes) {
        if (n.step >= steps) continue;
        // Toner som når förbi loopens slut kortas av vid slutet.
        const length = Math.min(n.length, steps - n.step);
        events.push({
          at: at(n.step),
          step: n.step,
          kind: 'note',
          track: s.id,
          pitch: n.pitch,
          velocity: n.velocity,
          duration: Math.max(1, length * this.stepLength - Math.round(this.stepLength * 0.1)),
        });
      }
    }
    return events.sort((a, b) => a.at - b.at);
  }

  private updateMix(song: SongData) {
    const tracks: (TrackMix & { name: string })[] = [
      ...song.drums.map((d) => ({ ...d, name: d.kind })),
      ...song.synths.map((s: SynthTrack) => ({ ...s, name: s.id })),
    ];
    const anySolo = tracks.some((t) => t.solo);
    this.mix.clear();
    for (const t of tracks) {
      const [gl, gr] = panGains(t.pan);
      const vol = t.volume * t.volume; // kvadraten känns jämnare på en ratt
      this.mix.set(t.name, {
        l: gl * vol,
        r: gr * vol,
        reverb: t.reverbSend,
        delay: t.delaySend,
        audible: !t.mute && (!anySolo || t.solo),
      });
    }
  }
}

export interface RenderResult {
  left: Float32Array;
  right: Float32Array;
  sampleRate: number;
}

/**
 * Renderar en låt till ljud, för export. Loopen spelas `loops` gånger och
 * följs av en svans så att eko och rumsklang hinner klinga ut.
 */
export function renderSong(song: SongData, options: { sampleRate?: number; loops?: number; tailSeconds?: number } = {}): RenderResult {
  const sampleRate = options.sampleRate ?? 44100;
  const loops = options.loops ?? 2;
  const tail = options.tailSeconds ?? 2;
  const renderer = new Renderer(sampleRate);
  renderer.setSong(song);
  renderer.play(0);

  const stepLength = Math.round((sampleRate * 60) / song.bpm / 4);
  const loopFrames = stepLength * STEPS_PER_BAR * song.bars;
  const playFrames = loopFrames * loops;
  const total = playFrames + Math.round(tail * sampleRate);
  const left = new Float32Array(total);
  const right = new Float32Array(total);

  const chunk = 4096;
  for (let i = 0; i < total; i += chunk) {
    if (i >= playFrames && renderer.playing) renderer.stop();
    const frames = Math.min(chunk, total - i, i < playFrames ? playFrames - i : total - i);
    renderer.process(left, right, i, frames);
  }
  return { left, right, sampleRate };
}
