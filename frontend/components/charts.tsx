"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/** The width a chart has to draw in, so text stays the same size on a phone and on a desk. */
export function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

/** Round axis steps: 1, 2, 5, 10, 20, 50 … */
function niceMax(v: number, ticks = 4) {
  if (v <= ticks) return Math.max(1, Math.ceil(v));
  const raw = v / ticks;
  const p = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((m) => m * p).find((s) => s >= raw) ?? 10 * p;
  return step * ticks;
}

export const C = { light: "#a8dccf", brand: "#0b6b5c", accent: "#e8702a", grid: "#e2e9e6", muted: "#5a6b67" };

export function Legend({ items }: { items: [string, string, "bar" | "line" | "dot"][] }) {
  return <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">{items.map(([label, color, kind]) => (
    <span key={label} className="inline-flex items-center gap-1.5">{kind === "line" ? <i className="h-0.5 w-4 rounded-full" style={{ background: color }} /> : <i className={`size-2.5 ${kind === "dot" ? "rounded-full" : "rounded-sm"}`} style={{ background: color }} />}{label}</span>))}</div>;
}

function Tip({ x, y, w, children }: { x: number; y: number; w: number; children: ReactNode }) {
  const left = Math.min(Math.max(x, 70), w - 70);
  return <div role="tooltip" className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-xl bg-night px-3 py-2 text-xs text-white shadow-lg" style={{ left, top: y - 8 }}>{children}</div>;
}

/** Bars for one count and a line for a second count on the same scale, with a hover readout. */
export function ComboChart({ rows, label, bar, line, fmt, height = 220 }: {
  rows: { key: string; bar: number; line: number }[]; label: (k: string, short: boolean) => string; bar: string; line: string; fmt: (n: number) => string; height?: number;
}) {
  const [ref, w] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const pad = { l: 32, r: 8, t: 10, b: 26 };
  const iw = Math.max(0, w - pad.l - pad.r), ih = height - pad.t - pad.b;
  const max = niceMax(Math.max(1, ...rows.map((r) => Math.max(r.bar, r.line))));
  const step = rows.length ? iw / rows.length : 0;
  const bw = Math.max(2, Math.min(28, step - (step > 10 ? 4 : 1)));
  const y = (v: number) => pad.t + ih - (v / max) * ih;
  const x = (i: number) => pad.l + i * step + step / 2;
  const every = Math.max(1, Math.ceil(rows.length / Math.max(1, Math.floor(iw / 56))));
  const path = rows.map((r, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(r.line).toFixed(1)}`).join("");
  const h = hover != null ? rows[hover] : null;
  return (
    <div ref={ref} className="relative w-full" onMouseLeave={() => setHover(null)}>
      {w > 0 && <svg width={w} height={height} role="img" aria-label={`${bar}, ${line}`}>
        {[0, 0.25, 0.5, 0.75, 1].map((f) => <g key={f}><line x1={pad.l} x2={w - pad.r} y1={y(max * f)} y2={y(max * f)} stroke={C.grid} strokeDasharray={f ? "3 4" : undefined} />
          <text x={pad.l - 6} y={y(max * f) + 4} textAnchor="end" fontSize="11" fill={C.muted}>{fmt(max * f)}</text></g>)}
        {rows.map((r, i) => r.bar > 0 && <path key={r.key} d={bar3(x(i) - bw / 2, y(r.bar), bw, pad.t + ih - y(r.bar))} fill={C.light} opacity={hover == null || hover === i ? 1 : 0.55} />)}
        <path d={path} fill="none" stroke={C.brand} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        {rows.map((r, i) => (rows.length <= 31 || hover === i) && <circle key={r.key} cx={x(i)} cy={y(r.line)} r={hover === i ? 4.5 : 3} fill={C.brand} stroke="#fff" strokeWidth="2" />)}
        {rows.map((r, i) => i % every === 0 && <text key={r.key} x={x(i)} y={height - 8} textAnchor="middle" fontSize="11" fill={C.muted}>{label(r.key, true)}</text>)}
        {hover != null && <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={pad.t + ih} stroke={C.muted} strokeDasharray="2 3" />}
        {rows.map((r, i) => <rect key={r.key} x={pad.l + i * step} y={pad.t} width={step} height={ih} fill="transparent" onMouseEnter={() => setHover(i)} onTouchStart={() => setHover(i)} />)}
      </svg>}
      {h && hover != null && <Tip x={x(hover)} y={Math.min(y(h.bar), y(h.line))} w={w}><b className="block">{label(h.key, false)}</b>{bar}: {fmt(h.bar)}<br />{line}: {fmt(h.line)}</Tip>}
    </div>
  );
}

/** A bar with rounded top corners only, anchored to the baseline. */
function bar3(x: number, y: number, w: number, h: number) {
  const r = Math.min(4, w / 2, h);
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}

/** Parts of one whole. Slices are separated by a thin gap; the middle shows the total. */
export function Donut({ items, total, caption, size = 150 }: { items: { key: string; label: string; value: number; color: string }[]; total: string; caption: string; size?: number }) {
  const [hover, setHover] = useState<string | null>(null);
  const sum = items.reduce((a, b) => a + b.value, 0) || 1;
  const r = size / 2 - 10, sw = 18;
  const circ = 2 * Math.PI * r;
  const shown = items.filter((i) => i.value > 0);
  const starts = shown.map((_, k) => shown.slice(0, k).reduce((a, b) => a + (b.value / sum) * circ, 0));
  const h = items.find((i) => i.key === hover);
  return (
    <div className="flex flex-wrap items-center gap-5">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={caption} className="shrink-0">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={C.grid} strokeWidth={sw} />
        {shown.map((i, k) => {
          const len = (i.value / sum) * circ;
          const gap = shown.length > 1 ? Math.min(3, len / 3) : 0;
          return <circle key={i.key} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={i.color} strokeWidth={hover === i.key ? sw + 4 : sw}
            strokeDasharray={`${Math.max(0, len - gap)} ${circ}`} strokeDashoffset={-starts[k]} transform={`rotate(-90 ${size / 2} ${size / 2})`}
            onMouseEnter={() => setHover(i.key)} onMouseLeave={() => setHover(null)} style={{ transition: "stroke-width .15s" }} />;
        })}
        <text x="50%" y="48%" textAnchor="middle" fontSize="22" fontWeight="700" fill="#10201d">{h ? `${Math.round((h.value / sum) * 100)}%` : total}</text>
        <text x="50%" y="62%" textAnchor="middle" fontSize="11" fill={C.muted}>{h ? h.label : caption}</text>
      </svg>
      <ul className="min-w-0 flex-1 basis-32 space-y-2 text-sm">{items.map((i) => (
        <li key={i.key} className={`flex items-center gap-2 rounded-lg px-1.5 py-0.5 transition ${hover === i.key ? "bg-canvas" : ""}`} onMouseEnter={() => setHover(i.key)} onMouseLeave={() => setHover(null)}>
          <i className="size-2.5 shrink-0 rounded-full" style={{ background: i.color }} /><span className="mr-auto min-w-0 truncate">{i.label}</span>
          <b className="tabular-nums">{Math.round((i.value / sum) * 100)}%</b></li>))}</ul>
    </div>
  );
}

/** Ranked horizontal bars, each with its own number. */
export function Bars({ rows, fmt, color = C.brand, max: fixed }: { rows: { key: string; label: ReactNode; value: number; sub?: ReactNode }[]; fmt: (n: number) => string; color?: string; max?: number }) {
  const max = fixed ?? Math.max(1, ...rows.map((r) => r.value));
  return <ul className="space-y-3">{rows.map((r) => (
    <li key={r.key} className="group">
      <div className="mb-1 flex items-baseline justify-between gap-3 text-sm"><span className="min-w-0 truncate">{r.label}</span><span className="shrink-0 tabular-nums"><b>{fmt(r.value)}</b>{r.sub && <span className="ml-1.5 text-xs text-muted">{r.sub}</span>}</span></div>
      <div className="h-2 rounded-full bg-canvas"><div className="h-full rounded-full transition-all group-hover:brightness-110" style={{ width: `${Math.max(r.value ? 2 : 0, (r.value / max) * 100)}%`, background: color }} /></div>
    </li>))}</ul>;
}

/** 24 small columns, one per hour of the day. */
export function Hours({ data, fmt, label }: { data: number[]; fmt: (n: number) => string; label: (h: number) => string }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...data);
  return (
    <div>
      <div className="relative flex h-28 items-end gap-[3px]" onMouseLeave={() => setHover(null)}>
        {data.map((v, h) => <div key={h} className="relative flex h-full flex-1 items-end" onMouseEnter={() => setHover(h)} onTouchStart={() => setHover(h)}>
          <div className="w-full rounded-t-[3px] transition" style={{ height: `${v ? Math.max(4, (v / max) * 100) : 2}%`, background: v ? (hover === h ? C.brand : "#3c9c87") : C.grid }} />
          {hover === h && <span className="absolute bottom-full left-1/2 z-10 mb-1 -translate-x-1/2 whitespace-nowrap rounded-lg bg-night px-2 py-1 text-xs text-white">{label(h)}: {fmt(v)}</span>}
        </div>)}
      </div>
      <div className="mt-1.5 flex justify-between text-[11px] text-muted">{[0, 6, 12, 18, 23].map((h) => <span key={h}>{label(h)}</span>)}</div>
    </div>
  );
}
