"use client";

import { useEffect, useState } from "react";

type Shape = { key: string; d: string; x: number; y: number };
type MapData = { w: number; h: number; districts: Shape[]; divisions?: { key: string; d: string }[] };

// One green, light to dark: more interviews, darker district. Zero stays grey so "no data" never looks like "few".
export const RAMP = ["#d3ede6", "#9fd6c6", "#5fb8a0", "#22917a", "#0b6b5c"];
const EMPTY = "#eef2f1";
/** Marks a person's own districts: amber, the site's accent, so it never reads as part of the green count scale. */
export const MARK = "#d97706";

let cache: Promise<MapData | null> | null = null;
const load = () => (cache ??= fetch("/maps/bd-districts.json").then((r) => (r.ok ? r.json() : null)).catch(() => null));

/** Steps for the legend: five equal bands up to the largest count. */
export function bands(max: number) {
  const top = Math.max(1, max);
  return RAMP.map((_, i) => Math.max(1, Math.ceil((top * (i + 1)) / RAMP.length)));
}

/** Bangladesh, district by district, shaded by a count. Hover or tap a district for its numbers. */
export function BdMap({ value, name, tip, onReady, selected, onPick, marks }: {
  value: (key: string) => number; name: (key: string) => string; tip: (key: string) => string; onReady?: (ok: boolean) => void;
  selected?: string | null; onPick?: (key: string | null) => void; marks?: string[];
}) {
  const [data, setData] = useState<MapData | null | undefined>(undefined);
  const [hover, setHover] = useState<string | null>(null);
  useEffect(() => { let gone = false; void load().then((d) => { if (!gone) { setData(d); onReady?.(!!d); } }); return () => { gone = true; }; }, [onReady]);
  if (data === undefined) return <div className="aspect-[3/4] w-full animate-pulse rounded-2xl bg-canvas" />;
  if (!data) return null;
  const max = Math.max(0, ...data.districts.map((s) => value(s.key)));
  const steps = bands(max);
  const fill = (k: string) => { const v = value(k); if (!v) return EMPTY; const i = steps.findIndex((s) => v <= s); return RAMP[i < 0 ? RAMP.length - 1 : i]; };
  const focus = hover ?? selected ?? null;
  const f = data.districts.find((s) => s.key === focus);
  return (
    <div className="relative">
      <svg viewBox={`0 0 ${data.w} ${data.h}`} className="mx-auto block h-auto w-full max-w-[460px]" role="img" aria-label={data.districts.filter((s) => value(s.key)).map((s) => `${name(s.key)} ${value(s.key)}`).join(", ")}
        onMouseLeave={() => setHover(null)}>
        {data.districts.map((s) => <path key={s.key} d={s.d} fill={fill(s.key)} stroke="#fff" strokeWidth={1.2} strokeLinejoin="round"
          className="cursor-pointer outline-none transition-[filter] hover:brightness-95" tabIndex={0} aria-label={tip(s.key)}
          onMouseEnter={() => setHover(s.key)} onFocus={() => setHover(s.key)} onBlur={() => setHover(null)}
          onClick={() => onPick?.(selected === s.key ? null : s.key)} />)}
        {data.divisions?.map((d) => <path key={d.key} d={d.d} fill="none" stroke="#06251f" strokeOpacity={0.35} strokeWidth={1.4} pointerEvents="none" />)}
        {marks && data.districts.filter((s) => marks.includes(s.key)).map((s) => <g key={s.key} pointerEvents="none">
          <path d={s.d} fill="none" stroke={MARK} strokeWidth={2.2} strokeLinejoin="round" />
          <circle cx={s.x} cy={s.y} r={5.5} fill={MARK} stroke="#fff" strokeWidth={1.6} /></g>)}
        {f && <path d={f.d} fill="none" stroke="#06251f" strokeWidth={2.4} strokeLinejoin="round" pointerEvents="none" />}
      </svg>
      {f && <div role="status" className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-xl bg-night px-3 py-2 text-xs text-white shadow-lg"
        style={{ left: `${Math.min(80, Math.max(20, (f.x / data.w) * 100))}%`, top: `${(f.y / data.h) * 100}%`, marginTop: -8 }}>{tip(f.key)}</div>}
    </div>
  );
}

export function MapLegend({ max, fmt, none }: { max: number; fmt: (n: number) => string; none: string }) {
  const steps = bands(max);
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
      <span className="inline-flex items-center gap-1.5"><i className="size-3 rounded-sm ring-1 ring-line" style={{ background: EMPTY }} />{none}</span>
      <span className="inline-flex items-center gap-1">{RAMP.map((c, i) => <i key={c} className="h-3 w-6 first:rounded-l-sm last:rounded-r-sm" style={{ background: c }} title={`≤ ${fmt(steps[i])}`} />)}</span>
      <span className="tabular-nums">{fmt(1)} – {fmt(Math.max(1, max))}</span>
    </div>
  );
}
