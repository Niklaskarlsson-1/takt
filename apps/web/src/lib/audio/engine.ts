'use client';

/**
 * En gemensam ljudmotor för hela sidan. Webbläsare tillåter bara ljud efter
 * att användaren klickat på något, så AudioContext skapas först när man
 * trycker på play eller provlyssnar.
 *
 * Studion, flödet och låtsidorna använder samma motor; den som startar
 * uppspelning tar över från den som spelade innan.
 */

import type { SongData, WorkletEvent, WorkletMessage } from '@takt/engine';

type Listener = () => void;

export interface EngineState {
  /** Vem som spelar just nu, t.ex. "studio" eller ett låt-id. */
  owner: string | null;
  playing: boolean;
  step: number;
}

let context: AudioContext | null = null;
let node: AudioWorkletNode | null = null;
let starting: Promise<AudioWorkletNode> | null = null;
let state: EngineState = { owner: null, playing: false, step: -1 };
let currentSong: SongData | null = null;
const listeners = new Set<Listener>();

function emit(next: Partial<EngineState>) {
  state = { ...state, ...next };
  for (const l of listeners) l();
}

function send(message: WorkletMessage) {
  node?.port.postMessage(message);
}

async function ensureNode(): Promise<AudioWorkletNode> {
  if (node) {
    if (context?.state === 'suspended') await context.resume();
    return node;
  }
  starting ??= (async () => {
    context = new AudioContext({ latencyHint: 'interactive' });
    await context.audioWorklet.addModule('/engine-worklet.js');
    const n = new AudioWorkletNode(context, 'takt-engine', { numberOfInputs: 0, outputChannelCount: [2] });
    n.connect(context.destination);
    n.port.onmessage = (e: MessageEvent<WorkletEvent>) => {
      if (e.data.type === 'step') emit({ step: e.data.step });
      if (e.data.type === 'stopped') emit({ playing: false, step: -1 });
    };
    node = n;
    if (currentSong) send({ type: 'song', song: currentSong });
    return n;
  })();
  return starting;
}

export const engine = {
  subscribe(listener: Listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },

  getState: () => state,

  /** Skicka låten till motorn. Billigt att anropa ofta; motorn behåller takten. */
  setSong(song: SongData, owner: string) {
    if (state.owner && state.owner !== owner && state.playing) return;
    currentSong = song;
    send({ type: 'song', song });
  },

  async play(song: SongData, owner: string, fromStep = 0) {
    currentSong = song;
    await ensureNode();
    send({ type: 'song', song });
    send({ type: 'play', step: fromStep });
    emit({ owner, playing: true, step: fromStep });
  },

  stop() {
    send({ type: 'stop' });
    emit({ playing: false, step: -1 });
  },

  /** Spela ett enstaka ljud, t.ex. när man klickar i rutnätet. */
  async audition(song: SongData, track: string, pitch?: number) {
    if (!state.playing) currentSong = song;
    await ensureNode();
    if (!state.playing) send({ type: 'song', song });
    send({ type: 'audition', track, pitch });
  },
};
