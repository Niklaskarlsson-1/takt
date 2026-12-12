import { describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import {
  demoSong,
  emptySong,
  encodeWav,
  inScale,
  loopSeconds,
  midiToFreq,
  normalizeSong,
  noteName,
  peaks,
  Renderer,
  renderSong,
} from '../src';
import { createUndoManager, putNote, readSong, setDrumStep, setSetting, songToUpdate, updateToDoc, writeSong } from '../src/ydoc';

const rms = (a: Float32Array) => Math.sqrt(a.reduce((s, v) => s + v * v, 0) / a.length);

describe('musikteori', () => {
  it('räknar ut frekvenser och tonnamn', () => {
    expect(midiToFreq(69)).toBe(440);
    expect(midiToFreq(57)).toBeCloseTo(220);
    expect(noteName(60)).toBe('C4');
    expect(noteName(70)).toBe('A#4');
  });

  it('vet vilka toner som hör till skalan', () => {
    expect(inScale(57, 9, 'minor')).toBe(true); // A i a-moll
    expect(inScale(61, 9, 'minor')).toBe(false); // C# i a-moll
    expect(inScale(61, 9, 'major')).toBe(true); // C# i A-dur
  });
});

describe('normalizeSong', () => {
  it('lagar trasig data i stället för att krascha', () => {
    const song = normalizeSong({ bpm: 9999, bars: 3, scale: 'jazz', drums: 'nej', synths: [{ id: 'bass', notes: [{ step: -1 }, { step: 2, pitch: 40 }] }] });
    expect(song.bpm).toBe(180);
    expect(song.bars).toBe(2);
    expect(song.scale).toBe('minor');
    expect(song.drums).toHaveLength(6);
    expect(song.synths.find((s) => s.id === 'bass')!.notes).toHaveLength(1);
  });

  it('låter en giltig låt vara som den är', () => {
    const demo = demoSong();
    expect(normalizeSong(JSON.parse(JSON.stringify(demo)))).toEqual(demo);
  });
});

describe('rendering', () => {
  it('ger ljud av rätt längd utan ogiltiga värden', () => {
    const song = demoSong();
    const { left, right, sampleRate } = renderSong(song, { sampleRate: 22050, loops: 1, tailSeconds: 1 });
    const expected = Math.round(loopSeconds(song) * sampleRate) + sampleRate;
    expect(Math.abs(left.length - expected)).toBeLessThan(200);
    expect(left.every(Number.isFinite) && right.every(Number.isFinite)).toBe(true);
    expect(Math.max(...left.map(Math.abs))).toBeLessThanOrEqual(1);
    expect(rms(left)).toBeGreaterThan(0.01);
  });

  it('är tyst när låten är tom', () => {
    const { left } = renderSong(emptySong(), { sampleRate: 22050, loops: 1, tailSeconds: 0 });
    expect(rms(left)).toBe(0);
  });

  it('ger exakt samma ljud varje gång', () => {
    const a = renderSong(demoSong(), { sampleRate: 22050, loops: 1, tailSeconds: 0 });
    const b = renderSong(demoSong(), { sampleRate: 22050, loops: 1, tailSeconds: 0 });
    expect(a.left).toEqual(b.left);
  });

  it('respekterar mute och solo', () => {
    const song = demoSong();
    for (const t of [...song.drums, ...song.synths]) t.mute = true;
    expect(rms(renderSong(song, { sampleRate: 22050, loops: 1, tailSeconds: 0 }).left)).toBe(0);

    const solo = demoSong();
    solo.drums.find((d) => d.kind === 'kick')!.solo = true;
    const full = rms(renderSong(demoSong(), { sampleRate: 22050, loops: 1, tailSeconds: 0 }).left);
    const kickOnly = rms(renderSong(solo, { sampleRate: 22050, loops: 1, tailSeconds: 0 }).left);
    expect(kickOnly).toBeGreaterThan(0);
    expect(kickOnly).toBeLessThan(full);
  });

  it('rapporterar rätt steg och loopar runt', () => {
    const song = emptySong();
    song.bars = 1;
    const r = new Renderer(16000);
    r.setSong(song);
    r.play(0);
    const step = Math.round((16000 * 60) / song.bpm / 4);
    const buf = new Float32Array(step * 5);
    r.process(buf, new Float32Array(buf.length));
    expect(r.currentStep).toBe(5);
    const rest = new Float32Array(step * 11);
    r.process(rest, new Float32Array(rest.length));
    expect(r.currentStep).toBe(0);
  });

  it('skapar en giltig WAV-fil och vågformsdata', () => {
    const { left, right, sampleRate } = renderSong(demoSong(), { sampleRate: 22050, loops: 1, tailSeconds: 0 });
    const wav = encodeWav(left, right, sampleRate);
    expect(new TextDecoder().decode(wav.slice(0, 4))).toBe('RIFF');
    expect(wav.length).toBe(44 + left.length * 4);
    const p = peaks(left, right, 50);
    expect(p).toHaveLength(50);
    expect(Math.max(...p)).toBeGreaterThan(0.1);
  });
});

describe('Yjs-dokumentet', () => {
  it('går fram och tillbaka mellan låt och dokument', () => {
    const demo = demoSong();
    expect(readSong(updateToDoc(songToUpdate(demo)))).toEqual(demo);
  });

  it('slår ihop samtidiga ändringar från två personer', () => {
    const a = new Y.Doc();
    writeSong(a, emptySong());
    const b = updateToDoc(Y.encodeStateAsUpdate(a));

    setDrumStep(a, 'kick', 0, 1);
    setDrumStep(b, 'kick', 4, 1);
    setSetting(a, 'bpm', 128);
    putNote(b, 'bass', { id: 'x', step: 2, pitch: 45, length: 2, velocity: 0.8 });

    Y.applyUpdate(a, Y.encodeStateAsUpdate(b));
    Y.applyUpdate(b, Y.encodeStateAsUpdate(a));

    const songA = readSong(a);
    expect(songA).toEqual(readSong(b));
    expect(songA.drums.find((d) => d.kind === 'kick')!.steps.slice(0, 5)).toEqual([1, 0, 0, 0, 1]);
    expect(songA.bpm).toBe(128);
    expect(songA.synths.find((s) => s.id === 'bass')!.notes).toHaveLength(1);
  });

  it('ångrar bara egna ändringar', () => {
    const a = new Y.Doc();
    writeSong(a, emptySong());
    const b = updateToDoc(Y.encodeStateAsUpdate(a));
    const undo = createUndoManager(a);

    setDrumStep(a, 'snare', 4, 1);
    setDrumStep(b, 'hat', 2, 1);
    Y.applyUpdate(a, Y.encodeStateAsUpdate(b), 'remote');
    undo.undo();

    const song = readSong(a);
    expect(song.drums.find((d) => d.kind === 'snare')!.steps[4]).toBe(0);
    expect(song.drums.find((d) => d.kind === 'hat')!.steps[2]).toBe(1);
  });
});
