"use client";

import { useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";
import { Bar, BarChart, CartesianGrid, LabelList, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Extracted } from "@/components/chat";
import { useFmt } from "@/components/shell";
import { API, call, type Analytics, type Count, type Review, type Row, type Run } from "@/lib/api";

const TICK = { fill: "#5c6370", fontSize: 13 };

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
  const tiles: [string, string][] = [
    [t("interviews"), n(o.interviews)], [t("completed"), n(o.completed)], [t("open"), n(o.open)], [t("shops"), n(o.shops)],
    [t("products"), n(a.prices.length)], [t("locations"), n(o.locations)], [t("quality"), pct(o.completeness)], [t("review"), n(o.review)],
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-2xl font-bold">{t("title")}</h1>
        <label className="no-print flex items-center gap-2 text-sm"><input type="checkbox" className="size-5 accent-brand" checked={sample} onChange={(e) => setSample(e.target.checked)} />{t("sample")}</label>
        <a className="btn-ghost no-print" href={`${API}/reports/prices.csv${qs}`}>{t("csv")}</a>
        <button className="btn-ghost no-print" onClick={() => window.print()}>{t("print")}</button>
      </div>
      {sample && <div role="note" className="rounded-xl border border-amber-300 bg-amber-50 p-3 font-medium text-amber-900">⚠ {t("sampleBanner")}</div>}
      {error && <div role="alert" className="rounded-xl bg-red-50 p-3 text-red-800">{ta("error")}</div>}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{tiles.map(([k, v]) => <div key={k} className="card !p-4"><div className="text-sm text-muted">{k}</div><div className="text-3xl font-bold">{v}</div></div>)}</div>

      {!o.completed ? <div className="card text-center text-muted">{t("empty")}</div> : <>
        <div className="grid gap-5 lg:grid-cols-2">
          <Counts title={t("popular")} note={t("shopsUnit")} data={a.popular} lab={lab} n={n} />
          <section className="card">
            <h2 className="font-semibold">{t("prices")}</h2><p className="mb-3 text-xs text-muted">{t("pricesNote")}</p>
            <ResponsiveContainer width="100%" height={Math.max(160, prices.length * 52 + 60)}>
              <BarChart data={prices} layout="vertical" barGap={2} margin={{ right: 40 }}>
                <CartesianGrid horizontal={false} stroke="#e9ecf0" />
                <XAxis type="number" tick={TICK} tickFormatter={(v) => n(v)} axisLine={false} tickLine={false} />
                <YAxis type="category" dataKey="name" width={120} tick={TICK} axisLine={false} tickLine={false} interval={0} />
                <Tooltip formatter={(v) => `৳${n(Number(v))}`} cursor={{ fill: "#f3f5f7" }} />
                <Legend formatter={(v) => <span style={{ color: "#191919" }}>{v}</span>} />
                <Bar dataKey="selling" name={t("selling")} fill="var(--series-1)" radius={[0, 4, 4, 0]} barSize={14} isAnimationActive={false}><LabelList dataKey="selling" position="right" formatter={(v) => n(Number(v))} fontSize={12} fill="#191919" /></Bar>
                <Bar dataKey="purchase" name={t("purchase")} fill="var(--series-2)" radius={[0, 4, 4, 0]} barSize={14} isAnimationActive={false}><LabelList dataKey="purchase" position="right" formatter={(v) => n(Number(v))} fontSize={12} fill="#191919" /></Bar>
              </BarChart>
            </ResponsiveContainer>
            <details className="mt-2 text-sm"><summary className="cursor-pointer text-brand">{t("table")}</summary>
              <Table head={[t("product"), t("unit"), t("selling"), t("purchase"), t("n")]} rows={a.prices.map((p) => [lab(p.key), tu(p.unit as "kg"), n(p.selling), n(p.purchase), p.n_selling < 5 ? `${n(p.n_selling)} · ${t("few")}` : n(p.n_selling)])} /></details>
          </section>
          <Counts title={t("payments")} note={t("shopsUnit")} data={a.payments} lab={lab} n={n} />
          <Counts title={t("challenges")} note={t("shopsUnit")} data={a.challenges} lab={lab} n={n} />
          <Counts title={t("rising")} note={t("shopsUnit")} data={a.rising} lab={lab} n={n} />
          <Counts title={t("scarce")} note={t("shopsUnit")} data={a.scarce} lab={lab} n={n} />
          <Counts title={t("districts")} note={t("shopsUnit")} data={a.districts} lab={lab} n={n} />
          {sel && <section className="card"><div className="mb-3 flex items-center gap-2"><h2 className="mr-auto font-semibold">{t("geo")}</h2>
            <select className="rounded-lg border border-line px-2 py-1 text-sm" aria-label={t("product")} value={sel} onChange={(e) => setProduct(e.target.value)}>{geoProducts.map((p) => <option key={p} value={p}>{lab(p)}</option>)}</select></div>
            <Table head={[t("locations"), t("unit"), t("median"), t("range"), t("n")]} rows={a.geo.filter((g) => g.product === sel).map((g) => [lab(g.district), tu(g.unit as "kg"), `৳${n(g.median)}`, `${n(g.min)} – ${n(g.max)}`, g.n < 5 ? `${n(g.n)} · ${t("few")}` : n(g.n)])} /></section>}
        </div>
      </>}

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="card"><div className="mb-3 flex items-center gap-2"><h2 className="mr-auto font-semibold">{t("pipeline")}</h2>
          {run && <span className="text-sm">{run.status === "success" ? "✓" : run.status === "failed" ? "✕" : "…"} {t(run.status)} · {date(run.started_at)}</span>}
          <button className="btn-ghost no-print" disabled={busy} onClick={() => act("/etl/trigger")}>{t("run")}</button></div>
          {run && <Table head={[t("step"), t("rowsIn"), t("rowsOut"), t("flagged")]} rows={run.steps.map((s) => [tsp(s.name as "extract"), n(s.rows_in), n(s.rows_out), n(s.review)])} />}</section>
        <section className="card"><h2 className="mb-3 font-semibold">{t("reviewTitle")}</h2>
          {!rev.length ? <p className="text-sm text-muted">{t("noReview")}</p> : <ul className="max-h-72 space-y-2 overflow-auto">{rev.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-line p-3 text-sm"><div className="mr-auto"><b>{tr(r.rule.split(":")[0] as "extraction")}</b><div className="text-muted">{r.shop_name} · “{r.detail}”</div></div>
              <button className="btn-ghost" disabled={busy} onClick={() => act(`/review-items/${r.id}/decision`, { decision: "accept" })}>{t("accept")}</button>
              <button className="btn-ghost" disabled={busy} onClick={() => act(`/review-items/${r.id}/decision`, { decision: "reject" })}>{t("reject")}</button></li>))}</ul>}</section>
      </div>

      <section className="card no-print"><h2 className="mb-3 font-semibold">{t("list")}</h2>
        <ul className="divide-y divide-line">{rows.slice(0, 15).map((r) => <li key={r.id} className="py-2 text-sm">
          <button className="flex w-full items-center gap-3 text-left" aria-expanded={opened === r.id} onClick={() => setOpened(opened === r.id ? null : r.id)}><b className="mr-auto">{r.shop_name}{r.is_sample && <span className="ml-2 rounded bg-amber-100 px-2 text-xs font-normal">{t("sampleTag")}</span>}</b><span>{lab(r.district)}</span><span>{tst(r.status as "asking")}</span><span className="text-muted">{date(r.started_at)}</span></button>
          {opened === r.id && <div className="mt-3"><Extracted id={r.id} /></div>}</li>)}</ul></section>
    </div>
  );
}

function Counts({ title, note, data, lab, n }: { title: string; note: string; data: Count[]; lab: (k: string) => string; n: (x: number) => string }) {
  if (!data.length) return null;
  const rows = data.slice(0, 8).map((x) => ({ ...x, name: lab(x.key) }));
  return (
    <section className="card"><h2 className="font-semibold">{title}</h2><p className="mb-3 text-xs text-muted">{note}</p>
      <ResponsiveContainer width="100%" height={rows.length * 34 + 10}>
        <BarChart data={rows} layout="vertical" margin={{ right: 36 }}>
          <XAxis type="number" hide allowDecimals={false} domain={[0, "dataMax"]} />
          <YAxis type="category" dataKey="name" width={120} tick={TICK} axisLine={false} tickLine={false} interval={0} />
          <Tooltip formatter={(v) => [n(Number(v)), note]} cursor={{ fill: "#f3f5f7" }} />
          <Bar dataKey="shops" fill="var(--series-1)" radius={[0, 4, 4, 0]} barSize={18} isAnimationActive={false}><LabelList dataKey="shops" position="right" formatter={(v) => n(Number(v))} fontSize={12} fill="#191919" /></Bar>
        </BarChart>
      </ResponsiveContainer></section>
  );
}

function Table({ head, rows }: { head: string[]; rows: string[][] }) {
  return <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="text-left text-muted">{head.map((h) => <th key={h} className="py-1 pr-3 font-medium">{h}</th>)}</tr></thead>
    <tbody>{rows.map((r, i) => <tr key={i} className="border-t border-line">{r.map((c, j) => <td key={j} className="py-2 pr-3 tabular-nums">{c}</td>)}</tr>)}</tbody></table></div>;
}
