import { SCALES, type ScaleId } from './song';

const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

export function midiToFreq(pitch: number): number {
  return 440 * 2 ** ((pitch - 69) / 12);
}

/** "A3", "C#4" osv. MIDI 60 = C4. */
export function noteName(pitch: number): string {
  return `${NAMES[((pitch % 12) + 12) % 12]}${Math.floor(pitch / 12) - 1}`;
}

export function keyName(key: number): string {
  return NAMES[((key % 12) + 12) % 12];
}

export function inScale(pitch: number, key: number, scale: ScaleId): boolean {
  const degree = (((pitch - key) % 12) + 12) % 12;
  return (SCALES[scale] as readonly number[]).includes(degree);
}

export function isRoot(pitch: number, key: number): boolean {
  return (((pitch - key) % 12) + 12) % 12 === 0;
}
