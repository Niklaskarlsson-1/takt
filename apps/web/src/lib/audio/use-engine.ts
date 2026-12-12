'use client';

import { useSyncExternalStore } from 'react';
import { engine, type EngineState } from './engine';

const SERVER: EngineState = { owner: null, playing: false, step: -1 };

/** Motorns läge (spelar, vilket steg) för den som äger uppspelningen. */
export function useEngine(owner: string) {
  const state = useSyncExternalStore(engine.subscribe, engine.getState, () => SERVER);
  const mine = state.owner === owner;
  return {
    playing: mine && state.playing,
    step: mine && state.playing ? state.step : -1,
  };
}
