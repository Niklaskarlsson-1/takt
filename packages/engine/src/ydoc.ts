/**
 * Låten som ett Yjs-dokument, så att flera kan redigera samtidigt.
 *
 * Strukturen är vald så att samtidiga ändringar inte krockar i onödan:
 * varje trumsteg och varje ton är en egen nyckel. Klickar två personer på
 * olika steg samtidigt behålls båda; ändrar de samma steg vinner den senaste.
 *
 *   settings: { bpm, swing, bars, ... }
 *   drums:    { kick: { volume, ..., steps: { "0": 1, "4": 0.8 } }, ... }
 *   synths:   { bass: { wave, cutoff, ..., notes: { [id]: Note } }, ... }
 */

import * as Y from 'yjs';
import {
  DRUM_KINDS,
  MAX_STEPS,
  normalizeSong,
  SYNTH_IDS,
  type DrumKind,
  type DrumTrack,
  type Note,
  type SongData,
  type SynthId,
  type SynthTrack,
} from './song';

/** Ändringar som görs med det här ursprunget kan ångras av användaren. */
export const LOCAL = Symbol('takt-local');

type SettingKey = Exclude<keyof SongData, 'version' | 'drums' | 'synths'>;
type DrumParam = Exclude<keyof DrumTrack, 'kind' | 'steps'>;
type SynthParam = Exclude<keyof SynthTrack, 'id' | 'notes'>;

const settings = (doc: Y.Doc) => doc.getMap<unknown>('settings');
const drums = (doc: Y.Doc) => doc.getMap<Y.Map<unknown>>('drums');
const synths = (doc: Y.Doc) => doc.getMap<Y.Map<unknown>>('synths');

/** Fyller ett tomt dokument med en låt. */
export function writeSong(doc: Y.Doc, input: SongData) {
  const song = normalizeSong(input);
  doc.transact(() => {
    const s = settings(doc);
    for (const [k, v] of Object.entries(song)) {
      if (k !== 'drums' && k !== 'synths' && k !== 'version') s.set(k, v);
    }
    for (const d of song.drums) {
      const m = new Y.Map<unknown>();
      const { kind, steps, ...params } = d;
      for (const [k, v] of Object.entries(params)) m.set(k, v);
      const stepMap = new Y.Map<number>();
      steps.forEach((v, i) => v > 0 && stepMap.set(String(i), v));
      m.set('steps', stepMap);
      drums(doc).set(kind, m);
    }
    for (const t of song.synths) {
      const m = new Y.Map<unknown>();
      const { id, notes, ...params } = t;
      for (const [k, v] of Object.entries(params)) m.set(k, v);
      const noteMap = new Y.Map<Note>();
      for (const n of notes) noteMap.set(n.id, n);
      m.set('notes', noteMap);
      synths(doc).set(id, m);
    }
  });
}

/** En låt som en Yjs-uppdatering, för att spara en ny låt i databasen. */
export function songToUpdate(song: SongData): Uint8Array {
  const doc = new Y.Doc();
  writeSong(doc, song);
  return Y.encodeStateAsUpdate(doc);
}

export function updateToDoc(update: Uint8Array): Y.Doc {
  const doc = new Y.Doc();
  Y.applyUpdate(doc, update);
  return doc;
}

/** Läser ut låten som vanlig data. Allt går genom normalizeSong, så resultatet är alltid giltigt. */
export function readSong(doc: Y.Doc): SongData {
  const raw: Record<string, unknown> = { ...settings(doc).toJSON() };
  raw.drums = DRUM_KINDS.map((kind) => {
    const m = drums(doc).get(kind);
    if (!m) return { kind };
    const { steps: stepMap, ...params } = m.toJSON() as Record<string, unknown> & { steps?: Record<string, number> };
    const steps = new Array<number>(MAX_STEPS).fill(0);
    for (const [i, v] of Object.entries(stepMap ?? {})) steps[Number(i)] = v;
    return { ...params, kind, steps };
  });
  raw.synths = SYNTH_IDS.map((id) => {
    const m = synths(doc).get(id);
    if (!m) return { id };
    const { notes, ...params } = m.toJSON() as Record<string, unknown> & { notes?: Record<string, Note> };
    return { ...params, id, notes: Object.values(notes ?? {}).sort((a, b) => a.step - b.step || a.pitch - b.pitch) };
  });
  return normalizeSong(raw);
}

// --- Ändringar --------------------------------------------------------------

function local(doc: Y.Doc, fn: () => void) {
  doc.transact(fn, LOCAL);
}

export function setSetting<K extends SettingKey>(doc: Y.Doc, key: K, value: SongData[K]) {
  local(doc, () => settings(doc).set(key, value));
}

export function setDrumParam<K extends DrumParam>(doc: Y.Doc, kind: DrumKind, key: K, value: DrumTrack[K]) {
  local(doc, () => drums(doc).get(kind)?.set(key, value));
}

/** velocity 0 tar bort slaget. */
export function setDrumStep(doc: Y.Doc, kind: DrumKind, step: number, velocity: number) {
  local(doc, () => {
    const steps = drums(doc).get(kind)?.get('steps') as Y.Map<number> | undefined;
    if (!steps) return;
    if (velocity > 0) steps.set(String(step), velocity);
    else steps.delete(String(step));
  });
}

export function clearDrum(doc: Y.Doc, kind: DrumKind) {
  local(doc, () => (drums(doc).get(kind)?.get('steps') as Y.Map<number> | undefined)?.clear());
}

export function setSynthParam<K extends SynthParam>(doc: Y.Doc, id: SynthId, key: K, value: SynthTrack[K]) {
  local(doc, () => synths(doc).get(id)?.set(key, value));
}

function notes(doc: Y.Doc, id: SynthId) {
  return synths(doc).get(id)?.get('notes') as Y.Map<Note> | undefined;
}

export function putNote(doc: Y.Doc, id: SynthId, note: Note) {
  local(doc, () => notes(doc, id)?.set(note.id, note));
}

export function removeNote(doc: Y.Doc, id: SynthId, noteId: string) {
  local(doc, () => notes(doc, id)?.delete(noteId));
}

export function clearSynth(doc: Y.Doc, id: SynthId) {
  local(doc, () => notes(doc, id)?.clear());
}

/** Ångra/gör om för den här användarens egna ändringar, inte andras. */
export function createUndoManager(doc: Y.Doc): Y.UndoManager {
  return new Y.UndoManager([settings(doc), drums(doc), synths(doc)], {
    trackedOrigins: new Set([LOCAL]),
    captureTimeout: 400,
  });
}

/** Ersätter hela innehållet med en annan låt, t.ex. vid återställning av en version. */
export function replaceSong(doc: Y.Doc, song: SongData) {
  local(doc, () => {
    settings(doc).clear();
    drums(doc).clear();
    synths(doc).clear();
    writeSong(doc, song);
  });
}
