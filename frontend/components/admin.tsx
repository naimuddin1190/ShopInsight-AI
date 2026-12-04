"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { Count } from "@/lib/api";
import { useFmt } from "./shell";

/** Whether made-up sample data is mixed into the researcher's view. */
export const SampleContext = createContext(false);
export const useSample = () => useContext(SampleContext);

export function Group({ title, children }: { title: string; children: ReactNode }) {
  return <section className="space-y-4"><h2 data-block data-keep className="pt-2 text-xl font-bold">{title}</h2><div className="grid gap-5 lg:grid-cols-6">{children}</div></section>;
}

export function Counts({ title, note, data, label, span = "lg:col-span-3" }: { title: string; note: string; data: Count[]; label: (k: string) => string; span?: string }) {
  const { n } = useFmt();
  if (!data.length) return null;
  const rows = data.slice(0, 8);
  const max = Math.max(...rows.map((x) => x.shops));
  return (
    <section data-block className={`card min-w-0 ${span}`}><h3 className="text-lg font-bold">{title}</h3><p className="mb-4 text-xs text-muted">{note}</p>
      <ul className="space-y-3">{rows.map((x) => (
        <li key={x.key} title={`${label(x.key)}: ${n(x.shops)}`} className="group">
          <div className="mb-1 flex justify-between gap-3 text-sm"><span>{label(x.key)}</span><b className="tabular-nums">{n(x.shops)}</b></div>
          <div className="h-2.5 rounded-full bg-canvas"><div className="h-full rounded-full bg-[var(--series-1)] transition group-hover:brightness-110" style={{ width: `${(x.shops / max) * 100}%` }} /></div>
        </li>))}</ul></section>
  );
}

export function Table({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  return <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="text-left text-muted">{head.map((h) => <th key={h} className="py-1 pr-3 font-medium">{h}</th>)}</tr></thead>
    <tbody>{rows.map((r, i) => <tr key={i} className="border-t border-line">{r.map((c, j) => <td key={j} className="py-2 pr-3 tabular-nums">{c}</td>)}</tr>)}</tbody></table></div>;
}
