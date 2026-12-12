'use client';

import { useId, type ReactNode } from 'react';

/** Ett skjutreglage med etikett och värde. Bygger på <input type="range">, så det fungerar med tangentbord och skärmläsare. */
export function Slider({
  label,
  value,
  onChange,
  min = 0,
  max = 1,
  step = 0.01,
  format = (v) => `${Math.round(v * 100)}`,
  disabled,
  color,
  compact,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  format?: (value: number) => string;
  disabled?: boolean;
  color?: string;
  compact?: boolean;
}) {
  const id = useId();
  return (
    <div className={compact ? '' : 'min-w-0'}>
      <div className="flex items-baseline justify-between gap-2 text-xs">
        <label htmlFor={id} className="truncate text-muted">
          {label}
        </label>
        <span className="font-mono text-[11px] text-faint tabular-nums">{format(value)}</span>
      </div>
      <input
        id={id}
        type="range"
        className="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        aria-valuetext={format(value)}
        style={color ? ({ '--track': color } as React.CSSProperties) : undefined}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  );
}

/** Litet av/på-knapp, t.ex. M (tysta) och S (solo) i mixern. */
export function ToggleChip({
  pressed,
  onClick,
  label,
  children,
  activeClass,
  disabled,
}: {
  pressed: boolean;
  onClick: () => void;
  label: string;
  children: ReactNode;
  activeClass: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={`grid size-5 shrink-0 place-items-center rounded text-[10px] font-bold transition disabled:opacity-40 ${
        pressed ? activeClass : 'bg-raised text-faint hover:text-text'
      }`}
    >
      {children}
    </button>
  );
}

/** En grupp knappar där ett alternativ är valt. */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  disabled,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  disabled?: boolean;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-lg bg-bg p-0.5">
      {options.map((o, i) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          tabIndex={value === o.value ? 0 : -1}
          disabled={disabled}
          onKeyDown={(e) => {
            // Piltangenter flyttar valet, som i en vanlig radioknappsgrupp.
            const dir = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
            if (!dir) return;
            e.preventDefault();
            const next = options[(i + dir + options.length) % options.length];
            onChange(next.value);
            (e.currentTarget.parentElement?.children[(i + dir + options.length) % options.length] as HTMLElement)?.focus();
          }}
          onClick={() => onChange(o.value)}
          className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
            value === o.value ? 'bg-raised text-text shadow' : 'text-muted hover:text-text'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export const trackColor = (id: string) => `var(--color-${id})`;
