'use client';

import { DRUM_LABELS, SYNTH_LABELS, WAVES, type DrumTrack, type SynthId, type SynthTrack, type TrackMix, type Wave } from '@takt/engine';
import { Segmented, Slider, trackColor } from './controls';

const pct = (v: number) => `${Math.round(v * 100)}`;
const pan = (v: number) => (Math.abs(v) < 0.02 ? 'C' : v < 0 ? `V${Math.round(-v * 100)}` : `H${Math.round(v * 100)}`);

type MixKey = 'volume' | 'pan' | 'reverbSend' | 'delaySend';

const WAVE_LABELS: Record<Wave, string> = { saw: 'Såg', square: 'Fyrkant', triangle: 'Triangel', sine: 'Sinus' };

function MixControls<T extends TrackMix>({
  track,
  color,
  editable,
  onChange,
}: {
  track: T;
  color: string;
  editable: boolean;
  onChange: (key: MixKey, value: number) => void;
}) {
  return (
    <>
      <Slider label="Volym" value={track.volume} onChange={(v) => onChange('volume', v)} disabled={!editable} color={color} format={pct} />
      <Slider label="Panorering" value={track.pan} min={-1} max={1} onChange={(v) => onChange('pan', v)} disabled={!editable} color={color} format={pan} />
      <Slider label="Rumklang" value={track.reverbSend} onChange={(v) => onChange('reverbSend', v)} disabled={!editable} color={color} format={pct} />
      <Slider label="Eko" value={track.delaySend} onChange={(v) => onChange('delaySend', v)} disabled={!editable} color={color} format={pct} />
    </>
  );
}

/** Ljudinställningar för ett trumspår. */
export function DrumPanel({
  track,
  editable,
  onChange,
  onClear,
}: {
  track: DrumTrack;
  editable: boolean;
  onChange: <K extends 'tune' | 'decay' | MixKey>(key: K, value: DrumTrack[K]) => void;
  onClear: () => void;
}) {
  const color = trackColor(track.kind);
  return (
    <section aria-label={`Ljud för ${DRUM_LABELS[track.kind]}`} className="grid grid-cols-2 gap-x-5 gap-y-3 sm:grid-cols-3 lg:grid-cols-7">
      <Slider label="Stämning" value={track.tune} min={-12} max={12} step={1} onChange={(v) => onChange('tune', v)} disabled={!editable} color={color} format={(v) => `${v > 0 ? '+' : ''}${v} st`} />
      <Slider label="Längd" value={track.decay} onChange={(v) => onChange('decay', v)} disabled={!editable} color={color} format={pct} />
      <MixControls track={track} color={color} editable={editable} onChange={(k, v) => onChange(k, v)} />
      <div className="flex items-end">
        <button type="button" className="btn btn-ghost w-full py-1.5 text-xs" onClick={onClear} disabled={!editable}>
          Rensa spåret
        </button>
      </div>
    </section>
  );
}


/** Ljudinställningar för ett melodispår: oscillator, filter, envelope och mix. */
export function SynthPanel({
  track,
  editable,
  onChange,
  onClear,
}: {
  track: SynthTrack;
  editable: boolean;
  onChange: <K extends Exclude<keyof SynthTrack, 'id' | 'notes'>>(key: K, value: SynthTrack[K]) => void;
  onClear: () => void;
}) {
  const color = trackColor(track.id);
  const group = 'rounded-xl border border-line bg-bg/40 p-3';
  return (
    <section aria-label={`Ljud för ${SYNTH_LABELS[track.id as SynthId]}`} className="grid gap-3 md:grid-cols-2">
      <fieldset className={group}>
        <legend className="px-1 text-xs font-semibold text-muted">Oscillator</legend>
        <div className="mb-3">
          <Segmented label="Vågform" value={track.wave} options={WAVES.map((w) => ({ value: w, label: WAVE_LABELS[w] }))} onChange={(v) => onChange('wave', v)} disabled={!editable} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Slider label="Bredd" value={track.detune} onChange={(v) => onChange('detune', v)} disabled={!editable} color={color} format={pct} />
          <Slider label="Distorsion" value={track.drive} onChange={(v) => onChange('drive', v)} disabled={!editable} color={color} format={pct} />
        </div>
      </fieldset>
      <fieldset className={group}>
        <legend className="px-1 text-xs font-semibold text-muted">Filter</legend>
        <div className="grid grid-cols-2 gap-3">
          <Slider label="Brytfrekvens" value={track.cutoff} onChange={(v) => onChange('cutoff', v)} disabled={!editable} color={color} format={(v) => `${Math.round(40 * 2 ** (v * 9))} Hz`} />
          <Slider label="Resonans" value={track.resonance} onChange={(v) => onChange('resonance', v)} disabled={!editable} color={color} format={pct} />
          <Slider label="Filterrörelse" value={track.envAmount} onChange={(v) => onChange('envAmount', v)} disabled={!editable} color={color} format={pct} />
        </div>
      </fieldset>
      <fieldset className={group}>
        <legend className="px-1 text-xs font-semibold text-muted">Envelope</legend>
        <div className="grid grid-cols-2 gap-3">
          <Slider label="Attack" value={track.attack} onChange={(v) => onChange('attack', v)} disabled={!editable} color={color} format={pct} />
          <Slider label="Decay" value={track.decay} onChange={(v) => onChange('decay', v)} disabled={!editable} color={color} format={pct} />
          <Slider label="Sustain" value={track.sustain} onChange={(v) => onChange('sustain', v)} disabled={!editable} color={color} format={pct} />
          <Slider label="Release" value={track.release} onChange={(v) => onChange('release', v)} disabled={!editable} color={color} format={pct} />
        </div>
      </fieldset>
      <fieldset className={group}>
        <legend className="px-1 text-xs font-semibold text-muted">Mix</legend>
        <div className="grid grid-cols-2 gap-3">
          <MixControls track={track} color={color} editable={editable} onChange={(k, v) => onChange(k, v)} />
        </div>
        <button type="button" className="btn btn-ghost mt-3 w-full py-1.5 text-xs" onClick={onClear} disabled={!editable}>
          Ta bort alla toner
        </button>
      </fieldset>
    </section>
  );
}
