/**
 * Låtmodellen. En låt är en loop på 1–4 takter med 16 steg per takt,
 * sex trumspår och tre melodispår. Allt är vanlig JSON så att samma data
 * kan skickas till ljudmotorn, sparas i databasen och renderas på servern.
 */

export const STEPS_PER_BAR = 16;
export const MAX_BARS = 4;
export const MAX_STEPS = STEPS_PER_BAR * MAX_BARS;

export const DRUM_KINDS = ['kick', 'snare', 'clap', 'hat', 'openhat', 'tom'] as const;
export type DrumKind = (typeof DRUM_KINDS)[number];

export const SYNTH_IDS = ['bass', 'lead', 'pad'] as const;
export type SynthId = (typeof SYNTH_IDS)[number];

export const WAVES = ['saw', 'square', 'triangle', 'sine'] as const;
export type Wave = (typeof WAVES)[number];

export const SCALES = {
  minor: [0, 2, 3, 5, 7, 8, 10],
  major: [0, 2, 4, 5, 7, 9, 11],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  pentatonic: [0, 3, 5, 7, 10],
} as const;
export type ScaleId = keyof typeof SCALES;

export const DELAY_TIMES = ['1/8', '3/16', '1/4'] as const;
export type DelayTime = (typeof DELAY_TIMES)[number];

/** Gemensamt för alla spår. Alla värden ligger mellan 0 och 1 utom pan (−1 till 1). */
export interface TrackMix {
  volume: number;
  pan: number;
  mute: boolean;
  solo: boolean;
  reverbSend: number;
  delaySend: number;
}

export interface DrumTrack extends TrackMix {
  kind: DrumKind;
  /** Styrka per steg, 0 = av. Alltid MAX_STEPS lång; steg efter låtens längd hörs inte. */
  steps: number[];
  /** Tonhöjd i halvtoner, −12 till 12. */
  tune: number;
  decay: number;
}

export interface Note {
  id: string;
  step: number;
  /** MIDI-nummer, 60 = mellersta C. */
  pitch: number;
  /** Längd i steg. */
  length: number;
  velocity: number;
}

export interface SynthTrack extends TrackMix {
  id: SynthId;
  notes: Note[];
  wave: Wave;
  cutoff: number;
  resonance: number;
  /** Hur mycket envelopet öppnar filtret. */
  envAmount: number;
  attack: number;
  decay: number;
  sustain: number;
  release: number;
  /** Två svagt förstämda oscillatorer gör ljudet bredare. 0 = en oscillator. */
  detune: number;
  drive: number;
}

export interface SongData {
  version: 1;
  bpm: number;
  /** 0 = rakt, 0,5 = mycket shuffle. */
  swing: number;
  bars: number;
  /** Grundton 0–11 (0 = C). */
  key: number;
  scale: ScaleId;
  masterVolume: number;
  reverbSize: number;
  delayTime: DelayTime;
  delayFeedback: number;
  drums: DrumTrack[];
  synths: SynthTrack[];
}

export const DRUM_LABELS: Record<DrumKind, string> = {
  kick: 'Bastrumma',
  snare: 'Virvel',
  clap: 'Handklapp',
  hat: 'Hihat',
  openhat: 'Öppen hihat',
  tom: 'Tom',
};

export const SYNTH_LABELS: Record<SynthId, string> = {
  bass: 'Bas',
  lead: 'Melodi',
  pad: 'Matta',
};

/** Vilket tonområde varje melodispår visar i pianorullen. */
export const SYNTH_RANGES: Record<SynthId, { low: number; high: number }> = {
  bass: { low: 33, high: 57 },
  lead: { low: 57, high: 84 },
  pad: { low: 48, high: 72 },
};

// --- Standardlåt ------------------------------------------------------------

const MIX: TrackMix = { volume: 0.8, pan: 0, mute: false, solo: false, reverbSend: 0, delaySend: 0 };

function pattern(...hits: number[]): number[] {
  const steps = new Array<number>(MAX_STEPS).fill(0);
  for (let bar = 0; bar < MAX_BARS; bar++) {
    for (const h of hits) steps[bar * STEPS_PER_BAR + h] = 1;
  }
  return steps;
}

export function emptyDrums(): DrumTrack[] {
  return DRUM_KINDS.map((kind) => ({ ...MIX, kind, steps: new Array(MAX_STEPS).fill(0), tune: 0, decay: 0.5 }));
}

const SYNTH_DEFAULTS: Record<SynthId, Omit<SynthTrack, 'notes'>> = {
  bass: { ...MIX, id: 'bass', wave: 'saw', cutoff: 0.35, resonance: 0.35, envAmount: 0.4, attack: 0, decay: 0.25, sustain: 0.4, release: 0.1, detune: 0, drive: 0.3, volume: 0.75 },
  lead: { ...MIX, id: 'lead', wave: 'square', cutoff: 0.55, resonance: 0.2, envAmount: 0.3, attack: 0.02, decay: 0.3, sustain: 0.5, release: 0.25, detune: 0.3, drive: 0, volume: 0.55, delaySend: 0.35, reverbSend: 0.2 },
  pad: { ...MIX, id: 'pad', wave: 'saw', cutoff: 0.45, resonance: 0.1, envAmount: 0.1, attack: 0.55, decay: 0.5, sustain: 0.8, release: 0.6, detune: 0.6, drive: 0, volume: 0.45, reverbSend: 0.5 },
};

export function emptySynths(): SynthTrack[] {
  return SYNTH_IDS.map((id) => ({ ...SYNTH_DEFAULTS[id], notes: [] }));
}

export function emptySong(): SongData {
  return {
    version: 1,
    bpm: 110,
    swing: 0,
    bars: 2,
    key: 9,
    scale: 'minor',
    masterVolume: 0.8,
    reverbSize: 0.5,
    delayTime: '3/16',
    delayFeedback: 0.35,
    drums: emptyDrums(),
    synths: emptySynths(),
  };
}

/** En färdig loop i a-moll så att studion inte är tom första gången. */
export function demoSong(): SongData {
  const song = emptySong();
  const drum = (kind: DrumKind) => song.drums.find((d) => d.kind === kind)!;
  drum('kick').steps = pattern(0, 4, 8, 12);
  drum('snare').steps = pattern(4, 12);
  drum('snare').reverbSend = 0.2;
  drum('hat').steps = pattern(2, 6, 10, 14).map((v, i) => (v ? 0.8 : i % 2 === 1 ? 0.35 : 0));
  drum('openhat').steps = pattern(14).map((v, i) => (Math.floor(i / 16) % 2 === 1 ? v : 0));
  drum('clap').steps = pattern(12).map((v, i) => (Math.floor(i / 16) % 2 === 1 ? v * 0.7 : 0));
  drum('clap').reverbSend = 0.3;

  let n = 0;
  const note = (step: number, pitch: number, length: number, velocity = 0.8): Note => ({ id: `demo${n++}`, step, pitch, length, velocity });
  const synth = (id: SynthId) => song.synths.find((s) => s.id === id)!;

  // A – F – C – G
  synth('bass').notes = [
    note(0, 45, 3), note(3, 45, 1), note(6, 57, 1), note(8, 45, 2), note(11, 45, 1), note(14, 52, 2),
    note(16, 41, 3), note(19, 41, 1), note(22, 53, 1), note(24, 48, 3), note(27, 48, 1), note(30, 43, 2),
  ];
  synth('lead').notes = [
    note(0, 76, 2), note(3, 72, 1), note(4, 74, 2), note(7, 72, 1), note(8, 69, 4), note(14, 72, 2),
    note(16, 77, 2), note(19, 76, 1), note(20, 74, 2), note(23, 72, 1), note(24, 71, 6),
  ];
  synth('pad').notes = [
    note(0, 57, 16, 0.6), note(0, 60, 16, 0.6), note(0, 64, 16, 0.6),
    note(16, 53, 8, 0.6), note(16, 57, 8, 0.6), note(16, 60, 8, 0.6),
    note(24, 55, 8, 0.6), note(24, 59, 8, 0.6), note(24, 62, 8, 0.6),
  ];
  return song;
}

// --- Validering -------------------------------------------------------------

const clamp = (v: unknown, min: number, max: number, fallback: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
const bool = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : fallback);
const oneOf = <T extends string>(v: unknown, options: readonly T[], fallback: T): T =>
  options.includes(v as T) ? (v as T) : fallback;

function mix(raw: Record<string, unknown>, d: TrackMix): TrackMix {
  return {
    volume: clamp(raw.volume, 0, 1, d.volume),
    pan: clamp(raw.pan, -1, 1, d.pan),
    mute: bool(raw.mute, d.mute),
    solo: bool(raw.solo, d.solo),
    reverbSend: clamp(raw.reverbSend, 0, 1, d.reverbSend),
    delaySend: clamp(raw.delaySend, 0, 1, d.delaySend),
  };
}

const obj = (v: unknown): Record<string, unknown> => (typeof v === 'object' && v !== null ? (v as Record<string, unknown>) : {});

/**
 * Gör om okänd data (från databasen, nätet eller en gammal version) till en
 * giltig låt. Saknade eller trasiga värden ersätts med standardvärden, så
 * motorn kan alltid lita på det den får.
 */
export function normalizeSong(input: unknown): SongData {
  const raw = obj(input);
  const base = emptySong();
  const drumsIn = Array.isArray(raw.drums) ? raw.drums.map(obj) : [];
  const synthsIn = Array.isArray(raw.synths) ? raw.synths.map(obj) : [];

  return {
    version: 1,
    bpm: Math.round(clamp(raw.bpm, 60, 180, base.bpm)),
    swing: clamp(raw.swing, 0, 0.5, base.swing),
    bars: [1, 2, 4].includes(raw.bars as number) ? (raw.bars as number) : base.bars,
    key: Math.round(clamp(raw.key, 0, 11, base.key)),
    scale: oneOf(raw.scale, Object.keys(SCALES) as ScaleId[], base.scale),
    masterVolume: clamp(raw.masterVolume, 0, 1, base.masterVolume),
    reverbSize: clamp(raw.reverbSize, 0, 1, base.reverbSize),
    delayTime: oneOf(raw.delayTime, DELAY_TIMES, base.delayTime),
    delayFeedback: clamp(raw.delayFeedback, 0, 0.9, base.delayFeedback),
    drums: base.drums.map((d) => {
      const r = drumsIn.find((x) => x.kind === d.kind) ?? {};
      const steps = Array.isArray(r.steps) ? r.steps : [];
      return {
        ...mix(r, d),
        kind: d.kind,
        steps: d.steps.map((_, i) => clamp(steps[i], 0, 1, 0)),
        tune: clamp(r.tune, -12, 12, d.tune),
        decay: clamp(r.decay, 0, 1, d.decay),
      };
    }),
    synths: base.synths.map((s) => {
      const r = synthsIn.find((x) => x.id === s.id) ?? {};
      const notes = (Array.isArray(r.notes) ? r.notes : []).map(obj).flatMap((n, i): Note[] => {
        const step = clamp(n.step, 0, MAX_STEPS - 1, -1);
        const pitch = clamp(n.pitch, 0, 127, -1);
        if (step < 0 || pitch < 0) return [];
        return [{
          id: typeof n.id === 'string' && n.id ? n.id.slice(0, 40) : `n${i}`,
          step: Math.round(step),
          pitch: Math.round(pitch),
          length: Math.round(clamp(n.length, 1, MAX_STEPS, 1)),
          velocity: clamp(n.velocity, 0.05, 1, 0.8),
        }];
      });
      return {
        ...mix(r, s),
        id: s.id,
        notes: notes.slice(0, 512),
        wave: oneOf(r.wave, WAVES, s.wave),
        cutoff: clamp(r.cutoff, 0, 1, s.cutoff),
        resonance: clamp(r.resonance, 0, 1, s.resonance),
        envAmount: clamp(r.envAmount, 0, 1, s.envAmount),
        attack: clamp(r.attack, 0, 1, s.attack),
        decay: clamp(r.decay, 0, 1, s.decay),
        sustain: clamp(r.sustain, 0, 1, s.sustain),
        release: clamp(r.release, 0, 1, s.release),
        detune: clamp(r.detune, 0, 1, s.detune),
        drive: clamp(r.drive, 0, 1, s.drive),
      };
    }),
  };
}

/** Hur många sekunder en loop är. */
export function loopSeconds(song: Pick<SongData, 'bpm' | 'bars'>): number {
  return (60 / song.bpm) * 4 * song.bars;
}
