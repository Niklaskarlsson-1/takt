'use client';

import { useRef } from 'react';
import { DRUM_LABELS, STEPS_PER_BAR, type DrumKind, type SongData } from '@takt/engine';
import { ToggleChip, trackColor } from './controls';
import type { Presence } from './use-collab';

interface Props {
  song: SongData;
  step: number;
  editable: boolean;
  others: Presence[];
  onStep: (kind: DrumKind, step: number, velocity: number) => void;
  onAudition: (kind: DrumKind) => void;
  onMix: (kind: DrumKind, key: 'mute' | 'solo', value: boolean) => void;
  onHover: (target: string | null) => void;
}

/**
 * Trumrutnätet. Klicka för att sätta ett slag, Skift-klicka för ett svagare.
 * Dra över flera rutor för att måla. Piltangenterna flyttar mellan rutorna.
 */
export function DrumGrid({ song, step, editable, others, onStep, onAudition, onMix, onHover }: Props) {
  const steps = STEPS_PER_BAR * song.bars;
  // Vid dragning: sätter vi på eller tar vi bort slag?
  const paint = useRef<number | null>(null);
  const gridRef = useRef<HTMLDivElement>(null);

  const hoverOf = (kind: string, i: number) => others.filter((o) => o.hover === `drum:${kind}:${i}`);

  function moveFocus(row: number, col: number) {
    const cell = gridRef.current?.querySelector<HTMLElement>(`[data-row="${row}"][data-col="${col}"]`);
    cell?.focus();
  }

  return (
    <div className="overflow-x-auto pb-2" onPointerUp={() => (paint.current = null)} onPointerLeave={() => (paint.current = null)}>
      <div
        ref={gridRef}
        role="grid"
        aria-label="Trummor"
        aria-readonly={!editable}
        className="grid min-w-max gap-y-1.5"
        style={{ gridTemplateColumns: `11.5rem repeat(${steps}, minmax(1.1rem, 1fr))` }}
      >
        {song.drums.map((d, row) => (
          <div key={d.kind} role="row" className="contents">
            <div role="rowheader" className="sticky left-0 z-10 flex items-center gap-1.5 bg-panel pr-3">
              <button
                type="button"
                onClick={() => onAudition(d.kind)}
                className="flex min-w-0 flex-1 items-center gap-2 rounded-md px-1.5 py-1 text-left text-sm font-medium hover:bg-raised"
                title="Provlyssna"
              >
                <span className="size-2.5 shrink-0 rounded-full" style={{ background: trackColor(d.kind) }} aria-hidden />
                <span className="truncate">{DRUM_LABELS[d.kind]}</span>
              </button>
              <ToggleChip pressed={d.mute} onClick={() => onMix(d.kind, 'mute', !d.mute)} label={`Tysta ${DRUM_LABELS[d.kind]}`} activeClass="bg-danger text-bg" disabled={!editable}>
                M
              </ToggleChip>
              <ToggleChip pressed={d.solo} onClick={() => onMix(d.kind, 'solo', !d.solo)} label={`Solo ${DRUM_LABELS[d.kind]}`} activeClass="bg-clap text-bg" disabled={!editable}>
                S
              </ToggleChip>
            </div>
            {Array.from({ length: steps }, (_, i) => {
              const v = d.steps[i];
              const beat = Math.floor(i / 4) % 2 === 0;
              const viewers = hoverOf(d.kind, i);
              return (
                <div key={i} role="gridcell" className="px-[2px]">
                  <button
                    type="button"
                    data-row={row}
                    data-col={i}
                    tabIndex={row === 0 && i === 0 ? 0 : -1}
                    aria-pressed={v > 0}
                    aria-label={`${DRUM_LABELS[d.kind]}, steg ${i + 1}${v > 0 && v < 1 ? ', svagt' : ''}`}
                    disabled={!editable}
                    onPointerDown={(e) => {
                      if (!editable || e.button !== 0) return;
                      e.currentTarget.releasePointerCapture(e.pointerId);
                      const next = v > 0 ? 0 : e.shiftKey ? 0.5 : 1;
                      paint.current = next;
                      onStep(d.kind, i, next);
                      if (next > 0 && step < 0) onAudition(d.kind);
                    }}
                    onPointerEnter={(e) => {
                      onHover(`drum:${d.kind}:${i}`);
                      if (paint.current !== null && e.buttons === 1 && (v > 0) !== (paint.current > 0)) onStep(d.kind, i, paint.current);
                    }}
                    onPointerLeave={() => onHover(null)}
                    onKeyDown={(e) => {
                      const moves: Record<string, [number, number]> = { ArrowRight: [0, 1], ArrowLeft: [0, -1], ArrowDown: [1, 0], ArrowUp: [-1, 0] };
                      const m = moves[e.key];
                      if (m) {
                        e.preventDefault();
                        moveFocus((row + m[0] + song.drums.length) % song.drums.length, (i + m[1] + steps) % steps);
                      } else if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onStep(d.kind, i, v > 0 ? 0 : e.shiftKey ? 0.5 : 1);
                      }
                    }}
                    onFocus={(e) => {
                      // Bara den fokuserade rutan ska nås med Tab, resten med piltangenterna.
                      gridRef.current?.querySelectorAll('[data-row]').forEach((el) => el.setAttribute('tabindex', '-1'));
                      e.currentTarget.setAttribute('tabindex', '0');
                    }}
                    className={`relative block h-10 w-full rounded-md border transition-[background-color,transform] duration-75 ${
                      v > 0 ? 'border-transparent' : beat ? 'border-line bg-raised/70 hover:bg-raised' : 'border-line/60 bg-panel-2 hover:bg-raised'
                    } ${i === step ? 'ring-2 ring-text/70' : ''} disabled:cursor-default`}
                    style={v > 0 ? { background: trackColor(d.kind), opacity: 0.45 + v * 0.55 } : undefined}
                  >
                    {viewers.length > 0 && (
                      <span className="pointer-events-none absolute inset-0 rounded-md" style={{ boxShadow: `0 0 0 2px ${viewers[0].color}` }} aria-hidden>
                        <span className="absolute -top-5 left-0 z-20 rounded px-1 text-[10px] font-semibold whitespace-nowrap text-bg" style={{ background: viewers[0].color }}>
                          {viewers[0].name.split(' ')[0]}
                        </span>
                      </span>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        ))}

        {/* Stegnummer under rutnätet */}
        <div aria-hidden className="contents">
          <div />
          {Array.from({ length: steps }, (_, i) => (
            <div key={i} className={`text-center font-mono text-[10px] ${i % 4 === 0 ? 'text-muted' : 'text-faint/50'}`}>
              {i % 4 === 0 ? i / 4 + 1 : '·'}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
