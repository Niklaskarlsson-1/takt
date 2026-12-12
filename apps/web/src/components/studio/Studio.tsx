'use client';

import Link from 'next/link';
import { useEffect, useState, useTransition } from 'react';
import { DRUM_LABELS, SYNTH_IDS, SYNTH_LABELS, type DrumKind, type SongData, type SynthId } from '@takt/engine';
import { clearDrum, clearSynth, putNote, removeNote, setDrumParam, setDrumStep, setSetting, setSynthParam } from '@takt/engine/ydoc';
import { renameSong } from '@/app/studio/actions';
import { engine } from '@/lib/audio/engine';
import { useEngine } from '@/lib/audio/use-engine';
import { Chat } from './Chat';
import { trackColor } from './controls';
import { DrumGrid } from './DrumGrid';
import { PianoRoll } from './PianoRoll';
import { HistoryDialog } from './HistoryDialog';
import { ShareDialog } from './ShareDialog';
import { DrumPanel, SynthPanel } from './TrackPanels';
import { Transport } from './Transport';
import { setLocalPresence, useCollab, usePresence, type ConnectionStatus } from './use-collab';

export interface StudioProps {
  songId: string;
  title: string;
  initial: SongData;
  me: { id: string; name: string };
  access: 'OWNER' | 'EDITOR' | 'VIEWER';
  /** Realtidsserverns adress, t.ex. wss://takt-realtime.onrender.com. */
  realtimeUrl: string;
  /** Fler knappar i sidhuvudet, t.ex. dela och exportera. Renderas av servern. */
  actions?: React.ReactNode;
}

type View = 'drums' | SynthId;
const OWNER = 'studio';

const STATUS_TEXT: Record<ConnectionStatus, string> = {
  connecting: 'Ansluter…',
  connected: 'Live',
  offline: 'Frånkopplad, försöker igen',
  denied: 'Ingen åtkomst',
};

export function Studio({ songId, title, initial, me, access, realtimeUrl, actions }: StudioProps) {
  const { doc, song, status, provider, undo, color } = useCollab(songId, initial, me, realtimeUrl);
  const others = usePresence(provider);
  const { playing, step } = useEngine(OWNER);
  const [view, setView] = useState<View>('drums');
  const [drum, setDrum] = useState<DrumKind>('kick');
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const [dialog, setDialog] = useState<'share' | 'history' | null>(null);
  const editable = access !== 'VIEWER' && status !== 'denied';

  // Skicka varje ändring till ljudmotorn, så att man hör den direkt, även medan låten spelar.
  useEffect(() => {
    engine.setSong(song, OWNER);
  }, [song]);

  // Stoppa uppspelningen när man lämnar studion.
  useEffect(() => () => {
    if (engine.getState().owner === OWNER) engine.stop();
  }, []);

  useEffect(() => {
    if (!undo) return;
    const update = () => {
      setCanUndo(undo.canUndo());
      setCanRedo(undo.canRedo());
    };
    undo.on('stack-item-added', update);
    undo.on('stack-item-popped', update);
    undo.on('stack-cleared', update);
    return () => {
      undo.off('stack-item-added', update);
      undo.off('stack-item-popped', update);
      undo.off('stack-cleared', update);
    };
  }, [undo]);

  useEffect(() => setLocalPresence(provider, 'view', view), [provider, view]);

  const toggle = () => (playing ? engine.stop() : engine.play(song, OWNER));

  // Kortkommandon: mellanslag spelar, Ctrl+Z ångrar, Ctrl+Skift+Z eller Ctrl+Y gör om.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const target = e.target as HTMLElement;
      const typing = target.closest('input, textarea, select, [contenteditable], [role="application"], [role="grid"]');
      if (e.key === ' ' && !typing && !target.closest('button')) {
        e.preventDefault();
        if (engine.getState().playing && engine.getState().owner === OWNER) engine.stop();
        else engine.play(song, OWNER);
      }
      if ((e.ctrlKey || e.metaKey) && !target.closest('input, textarea')) {
        const k = e.key.toLowerCase();
        if (k === 'z' && !e.shiftKey) {
          e.preventDefault();
          undo?.undo();
        } else if ((k === 'z' && e.shiftKey) || k === 'y') {
          e.preventDefault();
          undo?.redo();
        }
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [song, undo]);

  const hover = (target: string | null) => setLocalPresence(provider, 'hover', target);
  const synth = view === 'drums' ? null : song.synths.find((s) => s.id === view)!;
  const drumTrack = song.drums.find((d) => d.kind === drum)!;

  const tabs: { id: View; label: string }[] = [{ id: 'drums', label: 'Trummor' }, ...SYNTH_IDS.map((id) => ({ id, label: SYNTH_LABELS[id] }))];

  return (
    <div className="container-page space-y-5 py-6">
      <header className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <TitleField songId={songId} title={title} editable={editable} />
        <div className="flex items-center gap-2 text-xs" role="status">
          <span className={`size-2 rounded-full ${status === 'connected' ? 'bg-mint' : status === 'denied' ? 'bg-danger' : 'animate-pulse bg-clap'}`} aria-hidden />
          <span className="text-muted">{STATUS_TEXT[status]}</span>
          {access === 'VIEWER' && <span className="rounded-full bg-raised px-2 py-0.5 text-muted">Endast lyssna</span>}
        </div>

        <ul className="flex -space-x-2" aria-label="I rummet">
          <li title={`${me.name} (du)`} className="grid size-8 place-items-center rounded-full border-2 border-bg text-xs font-bold text-bg" style={{ background: color }}>
            {me.name[0]}
            <span className="sr-only">{me.name} (du)</span>
          </li>
          {others.map((o) => (
            <li key={o.clientId} title={o.name} className="grid size-8 place-items-center rounded-full border-2 border-bg text-xs font-bold text-bg" style={{ background: o.color }}>
              {o.name[0]}
              <span className="sr-only">{o.name}</span>
            </li>
          ))}
        </ul>

        <div className="ml-auto flex flex-wrap items-center gap-2">
          <button type="button" className="btn btn-ghost px-3 py-1.5 text-xs" onClick={() => undo?.undo()} disabled={!canUndo || !editable} aria-keyshortcuts="Control+Z">
            Ångra
          </button>
          <button type="button" className="btn btn-ghost px-3 py-1.5 text-xs" onClick={() => undo?.redo()} disabled={!canRedo || !editable} aria-keyshortcuts="Control+Shift+Z">
            Gör om
          </button>
          <button type="button" className="btn btn-ghost px-3 py-1.5 text-xs" onClick={() => setDialog('history')}>
            Historik
          </button>
          {access === 'OWNER' && (
            <button type="button" className="btn btn-primary px-3 py-1.5 text-xs" onClick={() => setDialog('share')}>
              Dela
            </button>
          )}
          {actions}
        </div>
      </header>

      <Transport song={song} playing={playing} editable={editable} onToggle={toggle} onSet={(k, v) => setSetting(doc, k, v)} />

      <div className="grid gap-5 xl:grid-cols-[1fr_18rem]">
        <div className="card min-w-0 p-4">
          <div role="tablist" aria-label="Spår" className="mb-4 flex flex-wrap gap-1 border-b border-line pb-3">
            {tabs.map((t) => {
              const here = others.filter((o) => o.view === t.id);
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  id={`tab-${t.id}`}
                  aria-selected={view === t.id}
                  aria-controls="track-panel"
                  onClick={() => setView(t.id)}
                  className={`flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold transition ${view === t.id ? 'bg-raised text-text' : 'text-muted hover:text-text'}`}
                >
                  {t.id !== 'drums' && <span className="size-2.5 rounded-full" style={{ background: trackColor(t.id) }} aria-hidden />}
                  {t.label}
                  {here.map((o) => (
                    <span key={o.clientId} className="size-2 rounded-full" style={{ background: o.color }} title={`${o.name} är här`} aria-hidden />
                  ))}
                </button>
              );
            })}
          </div>

          <div id="track-panel" role="tabpanel" aria-labelledby={`tab-${view}`} className="space-y-5">
            {synth ? (
              <>
                <PianoRoll
                  key={synth.id}
                  track={synth}
                  song={song}
                  step={step}
                  editable={editable}
                  others={others}
                  onPut={(n) => putNote(doc, synth.id, n)}
                  onRemove={(id) => removeNote(doc, synth.id, id)}
                  onAudition={(p) => engine.audition(song, synth.id, p)}
                  onHover={hover}
                />
                <SynthPanel track={synth} editable={editable} onChange={(k, v) => setSynthParam(doc, synth.id, k, v)} onClear={() => clearSynth(doc, synth.id)} />
              </>
            ) : (
              <>
                <DrumGrid
                  song={song}
                  step={step}
                  editable={editable}
                  others={others}
                  onStep={(kind, i, v) => {
                    setDrum(kind);
                    setDrumStep(doc, kind, i, v);
                  }}
                  onAudition={(kind) => {
                    setDrum(kind);
                    engine.audition(song, kind);
                  }}
                  onMix={(kind, key, value) => setDrumParam(doc, kind, key, value)}
                  onHover={hover}
                />
                <div className="rounded-xl border border-line bg-bg/40 p-4">
                  <div className="mb-3 flex items-center gap-3">
                    <label htmlFor="drum-select" className="text-xs font-semibold text-muted">Ljud för</label>
                    <select id="drum-select" className="field-input w-auto py-1 text-sm" value={drum} onChange={(e) => setDrum(e.target.value as DrumKind)}>
                      {song.drums.map((d) => (
                        <option key={d.kind} value={d.kind}>{DRUM_LABELS[d.kind]}</option>
                      ))}
                    </select>
                  </div>
                  <DrumPanel track={drumTrack} editable={editable} onChange={(k, v) => setDrumParam(doc, drum, k, v)} onClear={() => clearDrum(doc, drum)} />
                </div>
              </>
            )}
          </div>
        </div>

        <Chat doc={doc} me={me.name} color={color} canWrite={editable} />
      </div>

      <HistoryDialog songId={songId} doc={doc} open={dialog === 'history'} onClose={() => setDialog(null)} editable={editable} />
      {access === 'OWNER' && <ShareDialog songId={songId} open={dialog === 'share'} onClose={() => setDialog(null)} />}

      <p className="text-xs text-faint">
        Mellanslag spelar och stoppar · Ctrl+Z ångrar dina egna ändringar · <Link href="/mina-latar" className="underline hover:text-text">Tillbaka till dina låtar</Link>
      </p>
    </div>
  );
}

function TitleField({ songId, title, editable }: { songId: string; title: string; editable: boolean }) {
  const [value, setValue] = useState(title);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  // Om någon annan byter namn och sidan laddas om, visa det nya namnet.
  const [prev, setPrev] = useState(title);
  if (prev !== title) {
    setPrev(title);
    setValue(title);
  }

  function save() {
    if (value.trim() === title) return;
    startTransition(async () => {
      const res = await renameSong(songId, value);
      setError(res.error ?? null);
      if (res.error) setValue(title);
    });
  }

  if (!editable) return <h1 className="text-2xl font-bold">{title}</h1>;
  return (
    <div>
      <h1 className="sr-only">{title}</h1>
      <label htmlFor="song-title" className="sr-only">Låtens namn</label>
      <input
        id="song-title"
        value={value}
        maxLength={80}
        onChange={(e) => setValue(e.target.value)}
        onBlur={save}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        className="-ml-2 rounded-lg border border-transparent bg-transparent px-2 py-1 font-display text-2xl font-bold hover:border-line focus:border-accent focus:outline-none"
      />
      {error && <p className="field-error" role="alert">{error}</p>}
    </div>
  );
}
