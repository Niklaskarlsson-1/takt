'use client';

import { DELAY_TIMES, keyName, SCALES, type DelayTime, type ScaleId, type SongData } from '@takt/engine';
import { Segmented, Slider } from './controls';

type SettingKey = Exclude<keyof SongData, 'version' | 'drums' | 'synths'>;

const SCALE_LABELS: Record<ScaleId, string> = { minor: 'Moll', major: 'Dur', dorian: 'Dorisk', pentatonic: 'Pentatonisk' };

export function Transport({
  song,
  playing,
  editable,
  onToggle,
  onSet,
}: {
  song: SongData;
  playing: boolean;
  editable: boolean;
  onToggle: () => void;
  onSet: <K extends SettingKey>(key: K, value: SongData[K]) => void;
}) {
  return (
    <div className="card flex flex-wrap items-center gap-x-6 gap-y-4 p-4">
      <button
        type="button"
        onClick={onToggle}
        aria-pressed={playing}
        aria-keyshortcuts="Space"
        className={`grid size-14 shrink-0 place-items-center rounded-full text-bg shadow-lg transition ${playing ? 'bg-mint' : 'bg-accent hover:bg-accent-strong'}`}
        title={playing ? 'Stoppa (mellanslag)' : 'Spela (mellanslag)'}
      >
        <span className="sr-only">{playing ? 'Stoppa' : 'Spela'}</span>
        {playing ? (
          <svg viewBox="0 0 24 24" className="size-6" aria-hidden><rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" /></svg>
        ) : (
          <svg viewBox="0 0 24 24" className="ml-1 size-6" aria-hidden><path d="M7 5v14l12-7z" fill="currentColor" /></svg>
        )}
      </button>

      <div className="w-36">
        <Slider label="Tempo" value={song.bpm} min={60} max={180} step={1} onChange={(v) => onSet('bpm', v)} disabled={!editable} format={(v) => `${v} bpm`} />
      </div>
      <div className="w-32">
        <Slider label="Swing" value={song.swing} min={0} max={0.5} onChange={(v) => onSet('swing', v)} disabled={!editable} format={(v) => `${Math.round(v * 200)}%`} />
      </div>

      <div>
        <div className="mb-1 text-xs text-muted">Takter</div>
        <Segmented label="Antal takter" value={String(song.bars)} options={['1', '2', '4'].map((b) => ({ value: b, label: b }))} onChange={(v) => onSet('bars', Number(v))} disabled={!editable} />
      </div>

      <div className="flex items-end gap-2">
        <label className="text-xs text-muted">
          <span className="mb-1 block">Tonart</span>
          <select className="field-input py-1.5 text-sm" value={song.key} disabled={!editable} onChange={(e) => onSet('key', Number(e.target.value))}>
            {Array.from({ length: 12 }, (_, k) => (
              <option key={k} value={k}>{keyName(k)}</option>
            ))}
          </select>
        </label>
        <label className="text-xs text-muted">
          <span className="mb-1 block">Skala</span>
          <select className="field-input py-1.5 text-sm" value={song.scale} disabled={!editable} onChange={(e) => onSet('scale', e.target.value as ScaleId)}>
            {(Object.keys(SCALES) as ScaleId[]).map((s) => (
              <option key={s} value={s}>{SCALE_LABELS[s]}</option>
            ))}
          </select>
        </label>
      </div>

      <details className="relative ml-auto">
        <summary className="btn btn-ghost cursor-pointer list-none py-1.5 text-xs">Effekter och master</summary>
        <div className="card absolute right-0 z-30 mt-2 grid w-72 gap-3 p-4 shadow-2xl">
          <Slider label="Mastervolym" value={song.masterVolume} onChange={(v) => onSet('masterVolume', v)} disabled={!editable} />
          <Slider label="Rummets storlek" value={song.reverbSize} onChange={(v) => onSet('reverbSize', v)} disabled={!editable} />
          <div>
            <div className="mb-1 text-xs text-muted">Ekots takt</div>
            <Segmented label="Ekots takt" value={song.delayTime} options={DELAY_TIMES.map((d) => ({ value: d, label: d }))} onChange={(v) => onSet('delayTime', v as DelayTime)} disabled={!editable} />
          </div>
          <Slider label="Ekots återkoppling" value={song.delayFeedback} max={0.9} onChange={(v) => onSet('delayFeedback', v)} disabled={!editable} />
        </div>
      </details>
    </div>
  );
}
