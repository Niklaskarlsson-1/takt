'use client';

import { useMemo, useRef, useState } from 'react';
import { inScale, isRoot, noteName, SCALES, STEPS_PER_BAR, SYNTH_LABELS, SYNTH_RANGES, type Note, type SongData, type SynthTrack } from '@takt/engine';
import { trackColor } from './controls';
import type { Presence } from './use-collab';

const ROW = 22; // px per tonrad
const MIN_COL = 20; // px per steg som minst

interface Props {
  track: SynthTrack;
  song: SongData;
  step: number;
  editable: boolean;
  others: Presence[];
  onPut: (note: Note) => void;
  onRemove: (id: string) => void;
  onAudition: (pitch: number) => void;
  onHover: (target: string | null) => void;
}

type Drag =
  | { mode: 'move'; note: Note; grabStep: number; grabPitch: number; moved: boolean }
  | { mode: 'resize'; note: Note; moved: boolean };

const newId = () => crypto.randomUUID().slice(0, 12);

export function PianoRoll({ track, song, step, editable, others, onPut, onRemove, onAudition, onHover }: Props) {
  const steps = STEPS_PER_BAR * song.bars;
  const range = SYNTH_RANGES[track.id];
  const [scaleLock, setScaleLock] = useState(true);
  const [length, setLength] = useState(track.id === 'pad' ? 8 : 2);
  const [cursor, setCursor] = useState({ pitch: range.low + 12, step: 0 });
  const [announcement, setAnnouncement] = useState('');
  const area = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);

  const notes = track.notes.filter((n) => n.step < steps);

  // Tonraderna, högst upp först. Med skallås visas bara skalans toner (och toner som redan finns).
  const rows = useMemo(() => {
    const used = new Set(notes.map((n) => n.pitch));
    const list: number[] = [];
    for (let p = range.high; p >= range.low; p--) {
      if (!scaleLock || inScale(p, song.key, song.scale) || used.has(p)) list.push(p);
    }
    return list;
  }, [notes, range, scaleLock, song.key, song.scale]);
  const rowOf = (pitch: number) => rows.indexOf(pitch);

  const noteAt = (pitch: number, s: number) => notes.find((n) => n.pitch === pitch && s >= n.step && s < n.step + n.length);

  /** Pekarens position som steg och tonhöjd. */
  function locate(e: { clientX: number; clientY: number }) {
    const rect = area.current!.getBoundingClientRect();
    const s = Math.floor(((e.clientX - rect.left) / rect.width) * steps);
    const r = Math.floor((e.clientY - rect.top) / ROW);
    return { step: Math.max(0, Math.min(steps - 1, s)), pitch: rows[Math.max(0, Math.min(rows.length - 1, r))] };
  }

  function onAreaPointerDown(e: React.PointerEvent) {
    if (!editable || e.button !== 0) return;
    const at = locate(e);
    const existing = noteAt(at.pitch, at.step);
    area.current!.setPointerCapture(e.pointerId);
    if (existing) {
      const rect = area.current!.getBoundingClientRect();
      const endX = rect.left + ((existing.step + existing.length) / steps) * rect.width;
      drag.current = endX - e.clientX < 8 ? { mode: 'resize', note: existing, moved: false } : { mode: 'move', note: existing, grabStep: at.step, grabPitch: at.pitch, moved: false };
      return;
    }
    const note: Note = { id: newId(), step: at.step, pitch: at.pitch, length: Math.min(length, steps - at.step), velocity: 0.8 };
    onPut(note);
    onAudition(at.pitch);
    // Håll in och dra direkt för att göra den nya tonen längre.
    drag.current = { mode: 'resize', note, moved: true };
  }

  function onAreaPointerMove(e: React.PointerEvent) {
    const at = locate(e);
    onHover(`note:${track.id}:${at.pitch}:${at.step}`);
    const d = drag.current;
    if (!d) return;
    if (d.mode === 'resize') {
      const len = Math.max(1, Math.min(steps - d.note.step, at.step - d.note.step + 1));
      if (len !== d.note.length) {
        d.note = { ...d.note, length: len };
        d.moved = true;
        onPut(d.note);
        setLength(len);
      }
    } else {
      const ds = at.step - d.grabStep;
      const pitchRow = rowOf(d.note.pitch) + (rowOf(at.pitch) - rowOf(d.grabPitch));
      const pitch = rows[Math.max(0, Math.min(rows.length - 1, pitchRow))];
      const s = Math.max(0, Math.min(steps - d.note.length, d.note.step + ds));
      if (s !== d.note.step || pitch !== d.note.pitch) {
        const pitchChanged = pitch !== d.note.pitch;
        d.note = { ...d.note, step: s, pitch };
        d.grabStep = at.step;
        d.grabPitch = at.pitch;
        d.moved = true;
        onPut(d.note);
        if (pitchChanged) onAudition(pitch);
      }
    }
  }

  function onAreaPointerUp() {
    const d = drag.current;
    drag.current = null;
    // Ett klick utan att dra tar bort tonen.
    if (d && !d.moved && d.mode === 'move') onRemove(d.note.id);
  }

  function onKeyDown(e: React.KeyboardEvent) {
    const idx = rowOf(cursor.pitch) < 0 ? 0 : rowOf(cursor.pitch);
    const move = (pitch: number, s: number) => {
      setCursor({ pitch, step: s });
      const n = noteAt(pitch, s);
      setAnnouncement(`${noteName(pitch)}, steg ${s + 1}${n ? `, ton ${n.length} steg lång` : ''}`);
      onHover(`note:${track.id}:${pitch}:${s}`);
    };
    switch (e.key) {
      case 'ArrowUp':
        e.preventDefault();
        move(rows[Math.max(0, idx - 1)], cursor.step);
        break;
      case 'ArrowDown':
        e.preventDefault();
        move(rows[Math.min(rows.length - 1, idx + 1)], cursor.step);
        break;
      case 'ArrowLeft':
        e.preventDefault();
        move(cursor.pitch, Math.max(0, cursor.step - 1));
        break;
      case 'ArrowRight':
        e.preventDefault();
        move(cursor.pitch, Math.min(steps - 1, cursor.step + 1));
        break;
      case 'Enter':
      case ' ': {
        e.preventDefault();
        if (!editable) return;
        const n = noteAt(cursor.pitch, cursor.step);
        if (n) {
          onRemove(n.id);
          setAnnouncement(`Tog bort ${noteName(n.pitch)}`);
        } else {
          onPut({ id: newId(), step: cursor.step, pitch: cursor.pitch, length: Math.min(length, steps - cursor.step), velocity: 0.8 });
          onAudition(cursor.pitch);
          setAnnouncement(`La till ${noteName(cursor.pitch)}, ${length} steg`);
        }
        break;
      }
      case 'Delete':
      case 'Backspace': {
        const n = noteAt(cursor.pitch, cursor.step);
        if (n && editable) {
          e.preventDefault();
          onRemove(n.id);
          setAnnouncement(`Tog bort ${noteName(n.pitch)}`);
        }
        break;
      }
      case '+':
      case '-': {
        e.preventDefault();
        const n = noteAt(cursor.pitch, cursor.step);
        const base = n?.length ?? length;
        const next = Math.max(1, Math.min(steps - (n?.step ?? cursor.step), base + (e.key === '+' ? 1 : -1)));
        setLength(next);
        if (n && editable) onPut({ ...n, length: next });
        setAnnouncement(`Längd ${next} steg`);
        break;
      }
    }
  }

  const color = trackColor(track.id);
  const markers = others.flatMap((o) => {
    const m = o.hover?.match(new RegExp(`^note:${track.id}:(\\d+):(\\d+)$`));
    return m ? [{ who: o, pitch: Number(m[1]), step: Number(m[2]) }] : [];
  });

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-4 text-xs text-muted">
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={scaleLock} onChange={(e) => setScaleLock(e.target.checked)} className="accent-accent" />
          Visa bara toner i skalan ({SCALES[song.scale].length} toner)
        </label>
        <span>
          Ny ton: <strong className="text-text">{length}</strong> steg
        </span>
        <span className="hidden md:inline">Klicka för att lägga till · dra kanten för längd · dra tonen för att flytta · klicka för att ta bort</span>
      </div>

      <div className="flex overflow-x-auto rounded-xl border border-line bg-bg">
        {/* Tangenterna till vänster */}
        <div className="sticky left-0 z-10 shrink-0 border-r border-line bg-panel" aria-hidden>
          {rows.map((p) => (
            <button
              key={p}
              type="button"
              tabIndex={-1}
              onClick={() => onAudition(p)}
              className={`flex w-14 items-center justify-end pr-2 font-mono text-[10px] ${isRoot(p, song.key) ? 'font-bold text-text' : 'text-faint'} hover:bg-raised`}
              style={{ height: ROW }}
            >
              {noteName(p)}
            </button>
          ))}
        </div>

        <div className="relative min-w-0 flex-1" style={{ minWidth: steps * MIN_COL }}>
          <div
            ref={area}
            role="application"
            aria-roledescription="pianorulle"
            aria-label={`${SYNTH_LABELS[track.id]}: pianorulle`}
            aria-describedby="roll-help"
            tabIndex={0}
            onKeyDown={onKeyDown}
            onPointerDown={onAreaPointerDown}
            onPointerMove={onAreaPointerMove}
            onPointerUp={onAreaPointerUp}
            onPointerLeave={() => onHover(null)}
            onBlur={() => onHover(null)}
            className={`relative select-none outline-none focus-visible:ring-2 focus-visible:ring-accent ${editable ? 'cursor-crosshair' : 'cursor-default'}`}
            style={{ height: rows.length * ROW }}
          >
            {/* Rader: grundtonen ljusare, toner utanför skalan mörkare */}
            {rows.map((p, r) => (
              <div
                key={p}
                className={`absolute inset-x-0 border-b border-line/40 ${isRoot(p, song.key) ? 'bg-raised/60' : inScale(p, song.key, song.scale) ? 'bg-panel-2/60' : 'bg-bg'}`}
                style={{ top: r * ROW, height: ROW }}
              />
            ))}
            {/* Taktslag */}
            {Array.from({ length: steps / 4 }, (_, b) => (
              <div
                key={b}
                className={`absolute inset-y-0 border-l ${b % 4 === 0 ? 'border-line' : 'border-line/40'}`}
                style={{ left: `${((b * 4) / steps) * 100}%` }}
              />
            ))}
            {/* Spelhuvud */}
            {step >= 0 && <div className="absolute inset-y-0 w-0.5 bg-text/70" style={{ left: `${(step / steps) * 100}%` }} aria-hidden />}

            {notes.map((n) => {
              const r = rowOf(n.pitch);
              if (r < 0) return null;
              return (
                <div
                  key={n.id}
                  className="absolute rounded-[4px] border border-black/30 shadow-sm"
                  style={{
                    left: `calc(${(n.step / steps) * 100}% + 1px)`,
                    width: `calc(${(n.length / steps) * 100}% - 2px)`,
                    top: r * ROW + 2,
                    height: ROW - 4,
                    background: color,
                    opacity: 0.5 + n.velocity * 0.5,
                  }}
                >
                  <span className="absolute inset-y-0 right-0 w-2 cursor-ew-resize rounded-r-[4px] bg-black/15" aria-hidden />
                </div>
              );
            })}

            {/* Andras pekare */}
            {markers.map(({ who, pitch, step: s }) => {
              const r = rowOf(pitch);
              if (r < 0) return null;
              return (
                <div
                  key={who.clientId}
                  className="pointer-events-none absolute rounded-[4px]"
                  style={{ left: `${(s / steps) * 100}%`, width: `${100 / steps}%`, top: r * ROW, height: ROW, boxShadow: `inset 0 0 0 2px ${who.color}` }}
                  aria-hidden
                >
                  <span className="absolute -top-4 left-0 rounded px-1 text-[10px] font-semibold whitespace-nowrap text-bg" style={{ background: who.color }}>
                    {who.name.split(' ')[0]}
                  </span>
                </div>
              );
            })}

            {/* Tangentbordsmarkören */}
            {rowOf(cursor.pitch) >= 0 && (
              <div
                className="pointer-events-none absolute hidden rounded-[4px] ring-2 ring-accent-strong [div:focus-visible>&]:block"
                style={{ left: `${(cursor.step / steps) * 100}%`, width: `${100 / steps}%`, top: rowOf(cursor.pitch) * ROW, height: ROW }}
                aria-hidden
              />
            )}
          </div>
        </div>
      </div>

      <p id="roll-help" className="sr-only">
        Använd piltangenterna för att flytta markören. Enter lägger till eller tar bort en ton. Plus och minus ändrar längden.
      </p>
      <p className="sr-only" aria-live="polite">
        {announcement}
      </p>
    </div>
  );
}
