/**
 * Körs i webbläsarens ljudtråd (AudioWorklet), skild från sidans JavaScript.
 * Byggs till apps/web/public/engine-worklet.js av scripts/build-worklet.ts.
 *
 * Sidan skickar meddelanden (ny låt, spela, stoppa, provlyssna) och får
 * tillbaka vilket steg som spelas, så att rutnätet kan visa var vi är.
 */

import { Renderer } from './renderer';
import type { SongData } from './song';

declare const sampleRate: number;
declare function registerProcessor(name: string, ctor: unknown): void;
/** Den del av ljudtrådens meddelandeport som används. */
interface WorkletPort {
  postMessage(message: unknown): void;
  onmessage: ((event: { data: WorkletMessage }) => void) | null;
}
declare class AudioWorkletProcessor {
  readonly port: WorkletPort;
}

export type WorkletMessage =
  | { type: 'song'; song: SongData }
  | { type: 'play'; step?: number }
  | { type: 'stop' }
  | { type: 'audition'; track: string; pitch?: number };

export type WorkletEvent = { type: 'step'; step: number } | { type: 'stopped' };

class EngineProcessor extends AudioWorkletProcessor {
  private renderer = new Renderer(sampleRate);
  private lastStep = -1;

  constructor() {
    super();
    this.port.onmessage = (e) => {
      const msg = e.data;
      switch (msg.type) {
        case 'song':
          this.renderer.setSong(msg.song);
          break;
        case 'play':
          this.renderer.play(msg.step ?? 0);
          this.lastStep = -1;
          break;
        case 'stop':
          this.renderer.stop();
          this.post({ type: 'stopped' });
          break;
        case 'audition':
          this.renderer.audition(msg.track, msg.pitch);
          break;
      }
    };
  }

  private post(event: WorkletEvent) {
    this.port.postMessage(event);
  }

  process(_inputs: Float32Array[][], outputs: Float32Array[][]): boolean {
    const [left, right] = outputs[0];
    this.renderer.process(left, right ?? left);
    if (this.renderer.playing) {
      const step = this.renderer.currentStep;
      if (step !== this.lastStep) {
        this.lastStep = step;
        this.post({ type: 'step', step });
      }
    }
    return true;
  }
}

registerProcessor('takt-engine', EngineProcessor);
