"use client";

import { Boxes, CircleCheck, ClipboardCheck, Download, FlaskConical, Gauge, Hourglass, MapPin, MessagesSquare, Play, Printer, Store, type LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";
import { Extracted } from "@/components/chat";
import { useFmt } from "@/components/shell";
import { API, call, type Analytics, type Count, type Review, type Row, type Run } from "@/lib/api";

export default function Dashboard() {
  const t = useTranslations("dash");
  const ta = useTranslations("app");
  const tu = useTranslations("unit");
  const tr = useTranslations("rule");
  const tst = useTranslations("status");
  const tsp = useTranslations("steps");
  const { n, pct, date, locale } = useFmt();
  const [sample, setSample] = useState(false);
  const [d, setD] = useState<{ a: Analytics; runs: Run[]; rev: Review[]; rows: Row[] } | null>(null);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [opened, setOpened] = useState<string | null>(null);
  const [product, setProduct] = useState("");
  const qs = `?include_sample=${sample}`;

  const load = useCallback(async () => {
    try {
      const [a, runs, rev, rows] = await Promise.all([call<Analytics>("/analytics" + qs), call<Run[]>("/etl/runs"), call<Review[]>("/review-items" + qs), call<Row[]>("/interviews" + qs)]);
      setD({ a, runs, rev, rows }); setError(false);
    } catch { setError(true); }
  }, [qs]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(); }, [load]);

  async function act(path: string, body: unknown = {}) {
    setBusy(true);
    try { await call(path, body); await load(); } catch { setError(true); }
    setBusy(false);
  }

  if (!d) return <p role="status">{error ? <>{ta("error")} <button className="underline" onClick={load}>{ta("retry")}</button></> : ta("loading")}</p>;
  const { a, runs, rev, rows } = d;
  const lab = (k: string) => a.labels[k]?.[locale] ?? k;
  const o = a.overview;
  const run = runs[0];
  const geoProducts = [...new Set(a.geo.map((g) => g.product))];
  const sel = geoProducts.includes(product) ? product : geoProducts[0];
  const prices = a.prices.map((p) => ({ ...p, name: `${lab(p.key)} (${tu(p.unit as "kg")})` }));
  const maxPrice = Math.max(1, ...a.prices.map((p) => Math.max(p.selling ?? 0, p.purchase ?? 0)));
  const tiles: [string, string, LucideIcon][] = [
    [t("interviews"), n(o.interviews), MessagesSquare], [t("completed"), n(o.completed), CircleCheck], [t("open"), n(o.open), Hourglass], [t("shops"), n(o.shops), Store],
    [t("products"), n(a.prices.length), Boxes], [t("locations"), n(o.locations), MapPin], [t("quality"), pct(o.completeness), Gauge], [t("review"), n(o.review), ClipboardCheck],
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <div className="mr-auto"><h1 className="text-3xl font-bold">{t("title")}</h1><p className="text-muted">{t("sub")}</p></div>
        <label className="btn-ghost no-print"><input type="checkbox" className="size-4 accent-brand" checked={sample} onChange={(e) => setSample(e.target.checked)} />{t("sample")}</label>
        <a className="btn-ghost no-print" href={`${API}/reports/prices.csv${qs}`}><Download className="size-4" />{t("csv")}</a>
        <button className="btn-ghost no-print" onClick={() => window.print()}><Printer className="size-4" />{t("print")}</button>
      </div>
      {sample && <div role="note" className="flex items-center gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 font-medium text-amber-950"><FlaskConical className="size-5 shrink-0" />{t("sampleBanner")}</div>}
      {error && <div role="alert" className="rounded-xl bg-red-50 p-3 text-red-800">{ta("error")}</div>}

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">{tiles.map(([k, v, Icon]) => <div key={k} className="card flex items-center gap-4 !p-4 sm:!p-5"><span className="hidden size-12 shrink-0 place-items-center rounded-2xl bg-brand-soft text-brand sm:grid"><Icon className="size-6" /></span><div><div className="text-sm text-muted">{k}</div><div className="font-display text-3xl font-bold leading-snug">{v}</div></div></div>)}</div>

      {!o.completed ? <div className="card text-center text-muted">{t("empty")}</div> : <>
        <div className="grid gap-5 lg:grid-cols-6">
          <Counts title={t("popular")} note={t("shopsUnit")} span="lg:col-span-2" data={a.popular} lab={lab} n={n} />
          <section className="card min-w-0 lg:col-span-4">
            <h2 className="text-lg font-bold">{t("prices")}</h2><p className="mb-3 text-xs text-muted">{t("pricesNote")}</p>
            <div className="mb-4 flex gap-5 text-sm">{(["selling", "purchase"] as const).map((k, i) => <span key={k} className="flex items-center gap-2"><i className="size-3 rounded-sm" style={{ background: `var(--series-${i + 1})` }} />{t(k)}</span>)}</div>
            <ul className="space-y-3">{prices.map((p) => (
              <li key={p.name} className="grid grid-cols-[6.5rem_1fr] items-center gap-3 text-sm sm:grid-cols-[8rem_1fr]"><span className="text-muted">{p.name}</span>
                <div className="space-y-0.5">{(["selling", "purchase"] as const).map((k, i) => p[k] != null && (
                  <div key={k} title={`${p.name}, ${t(k)}: ৳${n(p[k])}`} className="flex items-center gap-2 transition hover:brightness-110"><div className="h-3.5 rounded-r" style={{ width: `${(p[k] / maxPrice) * 85}%`, background: `var(--series-${i + 1})` }} /><span className="text-xs tabular-nums">{n(p[k])}</span></div>))}</div></li>))}</ul>
            <details className="mt-4 text-sm"><summary className="cursor-pointer text-brand">{t("table")}</summary>
              <Table head={[t("product"), t("unit"), t("selling"), t("purchase"), t("n")]} rows={a.prices.map((p) => [lab(p.key), tu(p.unit as "kg"), n(p.selling), n(p.purchase), p.n_selling < 5 ? `${n(p.n_selling)} · ${t("few")}` : n(p.n_selling)])} /></details>
          </section>
          <Counts title={t("payments")} note={t("shopsUnit")} data={a.payments} lab={lab} n={n} />
          <Counts title={t("challenges")} note={t("shopsUnit")} data={a.challenges} lab={lab} n={n} />
          <Counts title={t("rising")} note={t("shopsUnit")} data={a.rising} lab={lab} n={n} />
          <Counts title={t("scarce")} note={t("shopsUnit")} data={a.scarce} lab={lab} n={n} />
          <Counts title={t("districts")} note={t("shopsUnit")} span="lg:col-span-2" data={a.districts} lab={lab} n={n} />
          {sel && <section className="card min-w-0 lg:col-span-4"><div className="mb-3 flex items-center gap-2"><h2 className="mr-auto text-lg font-bold">{t("geo")}</h2>
            <select className="btn-ghost" aria-label={t("product")} value={sel} onChange={(e) => setProduct(e.target.value)}>{geoProducts.map((p) => <option key={p} value={p}>{lab(p)}</option>)}</select></div>
            <Table head={[t("locations"), t("unit"), t("median"), t("range"), t("n")]} rows={a.geo.filter((g) => g.product === sel).map((g) => [lab(g.district), tu(g.unit as "kg"), `৳${n(g.median)}`, `${n(g.min)} – ${n(g.max)}`, g.n < 5 ? `${n(g.n)} · ${t("few")}` : n(g.n)])} /></section>}
        </div>
      </>}

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="card"><div className="mb-3 flex items-center gap-2"><h2 className="mr-auto text-lg font-bold">{t("pipeline")}</h2>
          {run && <span className="text-sm">{run.status === "success" ? "✓" : run.status === "failed" ? "✕" : "…"} {t(run.status)} · {date(run.started_at)}</span>}
          <button className="btn-ghost no-print" disabled={busy} onClick={() => act("/etl/trigger")}><Play className="size-4" />{t("run")}</button></div>
          {run && <Table head={[t("step"), t("rowsIn"), t("rowsOut"), t("flagged")]} rows={run.steps.map((s) => [tsp(s.name as "extract"), n(s.rows_in), n(s.rows_out), n(s.review)])} />}</section>
        <section className="card"><h2 className="mb-3 text-lg font-bold">{t("reviewTitle")}</h2>
          {!rev.length ? <p className="text-sm text-muted">{t("noReview")}</p> : <ul className="max-h-72 space-y-2 overflow-auto">{rev.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-line p-3 text-sm"><div className="mr-auto"><b>{tr(r.rule.split(":")[0] as "extraction")}</b><div className="text-muted">{r.shop_name} · “{r.detail}”</div></div>
              <button className="btn-ghost" disabled={busy} onClick={() => act(`/review-items/${r.id}/decision`, { decision: "accept" })}>{t("accept")}</button>
              <button className="btn-ghost" disabled={busy} onClick={() => act(`/review-items/${r.id}/decision`, { decision: "reject" })}>{t("reject")}</button></li>))}</ul>}</section>
      </div>

      <section className="card no-print"><h2 className="mb-3 text-lg font-bold">{t("list")}</h2>
        <ul className="divide-y divide-line">{rows.slice(0, 15).map((r) => <li key={r.id} className="py-2 text-sm">
          <button className="flex w-full flex-wrap items-center gap-x-4 gap-y-1 py-1 text-left" aria-expanded={opened === r.id} onClick={() => setOpened(opened === r.id ? null : r.id)}><b className="mr-auto">{r.shop_name}{r.is_sample && <span className="ml-2 rounded-full bg-amber-100 px-2.5 py-0.5 text-amber-900 text-xs font-normal">{t("sampleTag")}</span>}</b><span>{lab(r.district)}</span><span>{tst(r.status as "asking")}</span><span className="text-muted">{date(r.started_at)}</span></button>
          {opened === r.id && <div className="mt-3"><Extracted id={r.id} /></div>}</li>)}</ul></section>
    </div>
  );
}

function Counts({ title, note, data, lab, n, span = "lg:col-span-3" }: { title: string; note: string; data: Count[]; lab: (k: string) => string; n: (x: number) => string; span?: string }) {
  if (!data.length) return null;
  const rows = data.slice(0, 8);
  const max = Math.max(...rows.map((x) => x.shops));
  return (
    <section className={`card min-w-0 ${span}`}><h2 className="text-lg font-bold">{title}</h2><p className="mb-4 text-xs text-muted">{note}</p>
      <ul className="space-y-3">{rows.map((x) => (
        <li key={x.key} title={`${lab(x.key)}: ${n(x.shops)}`} className="group">
          <div className="mb-1 flex justify-between gap-3 text-sm"><span>{lab(x.key)}</span><b className="tabular-nums">{n(x.shops)}</b></div>
          <div className="h-2.5 rounded-full bg-canvas"><div className="h-full rounded-full bg-[var(--series-1)] transition group-hover:brightness-110" style={{ width: `${(x.shops / max) * 100}%` }} /></div>
        </li>))}</ul></section>
  );
}

function Table({ head, rows }: { head: string[]; rows: string[][] }) {
  return <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="text-left text-muted">{head.map((h) => <th key={h} className="py-1 pr-3 font-medium">{h}</th>)}</tr></thead>
    <tbody>{rows.map((r, i) => <tr key={i} className="border-t border-line">{r.map((c, j) => <td key={j} className="py-2 pr-3 tabular-nums">{c}</td>)}</tr>)}</tbody></table></div>;
}
