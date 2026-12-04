"use client";

import { ArrowRight, CircleCheck, CircleX, Clock3, Database, DatabaseZap, Eraser, History, LoaderCircle, Play, ShieldCheck, Shuffle, Star, Table2, Timer, Upload, Workflow, type LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useState } from "react";
import { C } from "@/components/charts";
import { useFmt } from "@/components/shell";
import { Badge, Loading, Notice, useLoad } from "@/components/ui";
import { WorkflowMap } from "@/components/workflow";
import { call, type EtlOverview, type Run } from "@/lib/api";

const STEPS: [string, LucideIcon][] = [["extract", DatabaseZap], ["clean", Eraser], ["validate", ShieldCheck], ["transform", Shuffle], ["load", Upload]];
const RAW = ["interviews", "messages", "extractions", "slot_states", "review_items"];
const FACTS = ["fact_interview", "fact_product_price", "fact_market_response", "fact_topic_answer"];
const DIMS = ["dim_date", "dim_shop", "dim_product", "dim_location", "dim_shop_category", "dim_topic"];

export default function System() {
  const t = useTranslations("etl");
  const td = useTranslations("dash");
  const ta = useTranslations("app");
  const ts = useTranslations("steps");
  const tw = useTranslations("wf");
  const { n, time } = useFmt();
  const runs = useLoad<Run[]>("/etl/runs");
  const ov = useLoad<EtlOverview>("/etl/overview");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [table, setTable] = useState<string>("fact_interview");
  if (!runs.data || !ov.data) return <Loading error={runs.error ?? ov.error} retry={() => { runs.reload(); ov.reload(); }} />;
  const run = runs.data[0];
  const o = ov.data;

  async function trigger() {
    setBusy(true); setFailed(false);
    try { await call("/etl/trigger", {}); runs.reload(); ov.reload(); } catch { setFailed(true); }
    setBusy(false);
  }
  const secs = (r: Run) => (r.finished_at ? Math.max(0, (+new Date(r.finished_at) - +new Date(r.started_at)) / 1000) : null);
  const dur = (r: Run) => { const s = secs(r); return s == null ? "–" : s < 1 ? t("ms", { n: n(Math.round(s * 1000)) }) : t("sec", { n: n(Math.round(s * 10) / 10) }); };
  const step = (k: string) => run?.steps.find((s) => s.name === k);
  const loaded = (r: Run) => r.steps.find((s) => s.name === "load")?.rows_out ?? 0;
  const open = o.reviews.filter((r) => r.decision === "open").reduce((a, b) => a + b.n, 0);
  const rules = [...new Set(o.reviews.map((r) => r.rule))].map((rule) => ({ rule, by: (d: string) => o.reviews.filter((r) => r.rule === rule && r.decision === d).reduce((a, b) => a + b.n, 0) }));
  const history = [...runs.data].reverse();
  const maxLoaded = Math.max(1, ...history.map(loaded));
  const fmax = Math.max(1, ...(run?.steps ?? []).map((s) => Math.max(s.rows_in, s.rows_out)));

  return (
    <div className="space-y-5">
      <section className="night overflow-hidden rounded-3xl p-6 text-white sm:p-8">
        <div className="flex flex-wrap items-start gap-4">
          <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-white/10 ring-1 ring-white/15"><Workflow className="size-6 text-emerald-300" /></span>
          <div className="mr-auto min-w-0 flex-1 basis-64"><p className="text-xs font-semibold uppercase tracking-wider text-emerald-300">{t("eyebrow")}</p><h2 className="text-2xl font-bold">{td("pipeline")}</h2><p className="mt-1 max-w-2xl text-sm text-emerald-50/80">{t("lead")}</p></div>
          <button className="btn-night !bg-white !px-5 !py-3 !text-brand hover:!bg-emerald-50" disabled={busy} onClick={() => void trigger()}>{busy ? <LoaderCircle className="size-4 animate-spin" /> : <Play className="size-4" />}{td("run")}</button>
        </div>
        <dl className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {([[t("lastRun"), run ? time(run.started_at) : "–", Clock3], [t("status"), run ? td(run.status) : "–", run?.status === "failed" ? CircleX : CircleCheck], [t("duration"), run ? dur(run) : "–", Timer], [t("loaded"), run ? n(loaded(run)) : "–", Database]] as [string, string, LucideIcon][]).map(([k, v, Icon]) => (
            <div key={k} className="rounded-2xl bg-white/5 px-4 py-3 ring-1 ring-white/10"><dt className="flex items-center gap-1.5 text-xs text-emerald-50/70"><Icon className="size-3.5 text-emerald-300" />{k}</dt><dd className="mt-0.5 font-semibold">{v}</dd></div>))}
        </dl>
        {run?.error && <p className="mt-4 rounded-xl bg-red-500/15 px-4 py-2 text-sm text-red-100 ring-1 ring-red-300/30">{run.error}</p>}
      </section>
      {failed && <Notice tone="error" onClose={() => setFailed(false)}>{ta("error")}</Notice>}

      <section className="card overflow-hidden">
        <Head title={tw("title")} sub={tw("sub")} />
        <WorkflowMap s={{ interviews: o.raw.interviews ?? 0, messages: o.raw.messages ?? 0, extractions: o.raw.extractions ?? 0, raw: Object.values(o.raw).reduce((a, b) => a + b, 0),
          facts: FACTS.reduce((a, f) => a + (o.tables[f] ?? 0), 0), open, run: run ? `${td(run.status)} · ${time(run.started_at)}` : tw("sNever") }} />
        <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1 border-t border-line pt-3 text-xs text-muted">
          <span className="inline-flex items-center gap-1.5"><i className="size-2.5 rounded-full bg-emerald-400" />{tw("legendDot")}</span>
          <span className="inline-flex items-center gap-1.5"><i className="h-0.5 w-4 border-t-2 border-dashed border-amber-600" />{tw("legendReview")}</span>
        </div>
      </section>

      <section className="card">
        <Head title={t("flow")} sub={t("flowSub")} />
        {!run ? <p className="text-sm text-muted">{t("never")}</p> : <ol className="flex flex-col gap-0 lg:flex-row lg:items-stretch">
          {STEPS.map(([k, Icon], i) => { const s = step(k); const lost = s ? Math.max(0, s.rows_in - s.rows_out) : 0; return (
            <li key={k} className="flex flex-col items-center lg:flex-1 lg:flex-row">
              <div className={`${busy ? "wf-node " : ""}w-full rounded-2xl border border-line bg-gradient-to-b from-white to-canvas/60 p-4 shadow-sm lg:min-h-full`} style={busy ? { animationDelay: `${i * 0.3}s`, animationDuration: "1.5s" } : undefined}>
                <div className="flex items-center gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand text-white shadow-sm"><Icon className="size-5" /></span>
                  <div className="min-w-0"><p className="text-[11px] font-semibold uppercase tracking-wide text-muted">{t("stepN", { n: n(i + 1) })}</p><h3 className="font-bold leading-tight">{ts(k as "extract")}</h3></div></div>
                <p className="mt-2 text-xs leading-relaxed text-muted">{t(`d_${k}` as "d_extract")}</p>
                {s && <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs">
                  <span className="rounded-lg bg-white px-2 py-1 tabular-nums ring-1 ring-line">{n(s.rows_in)}</span><ArrowRight className="size-3.5 text-muted" /><b className="rounded-lg bg-brand-soft px-2 py-1 tabular-nums text-brand">{n(s.rows_out)}</b>
                  {s.review > 0 && <Link href="/admin/review" className="rounded-lg bg-amber-100 px-2 py-1 font-semibold text-amber-900 hover:bg-amber-200">{t("flaggedN", { n: n(s.review) })}</Link>}
                  {k === "clean" && lost > 0 && <span className="rounded-lg bg-canvas px-2 py-1 text-muted">{t("merged", { n: n(lost) })}</span>}</div>}
              </div>
              {i < STEPS.length - 1 && <span aria-hidden className="flow-y my-1 h-6 w-0.5 lg:flow-x lg:mx-1 lg:my-0 lg:h-0.5 lg:w-6 lg:self-center" />}
            </li>); })}
        </ol>}
      </section>

      <div className="grid gap-5 lg:grid-cols-5">
        <section className="card min-w-0 lg:col-span-3">
          <Head title={t("funnel")} sub={t("funnelSub")} />
          {run ? <ul className="space-y-3">{run.steps.map((s) => (
            <li key={s.name} className="grid grid-cols-[5.5rem_minmax(0,1fr)] items-center gap-3 text-sm sm:grid-cols-[7rem_minmax(0,1fr)]">
              <span className="font-medium">{ts(s.name as "extract")}</span>
              <div className="min-w-0">
                <div className="relative h-7 overflow-hidden rounded-lg bg-canvas">
                  <div className="absolute inset-y-0 left-0 rounded-lg bg-[#cfe9e1]" style={{ width: `${(s.rows_in / fmax) * 100}%` }} />
                  <div className="absolute inset-y-0 left-0 rounded-lg" style={{ width: `${(s.rows_out / fmax) * 100}%`, background: C.brand }} />
                  <span className="absolute inset-y-0 left-2 flex items-center text-xs font-semibold text-white mix-blend-normal [text-shadow:0_1px_2px_rgb(0_0_0/0.35)]">{n(s.rows_out)}</span>
                </div>
                <p className="mt-0.5 text-[11px] text-muted">{t("inOut", { a: n(s.rows_in), b: n(s.rows_out) })}{s.review > 0 && ` · ${t("flaggedN", { n: n(s.review) })}`}</p>
              </div></li>))}</ul> : <p className="text-sm text-muted">{t("never")}</p>}
          <p className="mt-4 text-xs text-muted">{t("funnelNote")}</p>
        </section>
        <section className="card min-w-0 lg:col-span-2">
          <Head title={t("checks")} sub={t("checksSub")}><Link href="/admin/review" className="btn-ghost !min-h-9 !py-1.5 text-xs">{t("toReview")}<ArrowRight className="size-3.5" /></Link></Head>
          {!rules.length ? <Notice tone="success" compact>{t("noFlags")}</Notice> : <ul className="space-y-3">{rules.map(({ rule, by }) => { const tot = by("open") + by("accept") + by("reject"); return (
            <li key={rule} className="text-sm">
              <div className="mb-1 flex justify-between gap-3"><span className="min-w-0 truncate">{t.has(`r_${rule}` as "r_extraction") ? t(`r_${rule}` as "r_extraction") : rule}</span><b className="tabular-nums">{n(tot)}</b></div>
              <div className="flex h-2 gap-0.5 overflow-hidden rounded-full bg-canvas">{([["open", "#e8702a"], ["accept", C.brand], ["reject", "#b8c4c0"]] as const).map(([d, col]) => by(d) > 0 && <span key={d} style={{ width: `${(by(d) / tot) * 100}%`, background: col }} title={`${t(`dec_${d}`)}: ${n(by(d))}`} />)}</div>
            </li>); })}</ul>}
          <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">{([["open", "#e8702a"], ["accept", C.brand], ["reject", "#b8c4c0"]] as const).map(([d, col]) => <span key={d} className="inline-flex items-center gap-1.5"><i className="size-2.5 rounded-full" style={{ background: col }} />{t(`dec_${d}`)}</span>)}</div>
          {open > 0 && <p className="mt-3 text-sm font-medium text-amber-800">{t("openN", { n: n(open) })}</p>}
        </section>
      </div>

      <section className="card">
        <Head title={t("model")} sub={t("modelSub")} />
        <div className="grid items-center gap-4 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,2.3fr)]">
          <div className="grid gap-3">
            <Layer title={t("lRaw")} sub={t("lRawSub")} tone="bg-slate-50 ring-slate-200">{RAW.map((k) => <Chip key={k} name={k} count={o.raw[k] ?? 0} icon={Database} />)}</Layer>
            <span aria-hidden className="grid place-items-center text-muted"><ArrowRight className="size-5 rotate-90" /></span>
            <Layer title={t("lStage")} sub={t("lStageSub")} tone="bg-amber-50/60 ring-amber-200"><Chip name="stg_extractions" count={o.tables.stg_extractions ?? 0} icon={Table2} active={table === "stg_extractions"} onClick={() => setTable("stg_extractions")} /></Layer>
          </div>
          <Arrow />
          <Layer title={t("lStar")} sub={t("lStarSub")} tone="bg-brand-soft/50 ring-emerald-200">
            <StarSchema counts={o.tables} table={table} pick={setTable} />
          </Layer>
        </div>
        {o.columns[table] && <div className="mt-4 rounded-2xl bg-canvas p-4">
          <p className="mb-2 flex flex-wrap items-center gap-2 text-sm"><Table2 className="size-4 text-brand" /><b className="font-mono">{table}</b><Badge>{t("rows", { n: n(o.tables[table] ?? 0) })}</Badge><span className="text-xs text-muted">{t(table.startsWith("fact") ? "isFact" : table.startsWith("dim") ? "isDim" : "isStage")}</span></p>
          <div className="flex flex-wrap gap-1.5">{o.columns[table].map((c) => <code key={c} className={`rounded-md px-2 py-0.5 text-xs ring-1 ${c.endsWith("_key") || c === "interview_id" ? "bg-white font-semibold text-brand ring-emerald-200" : "bg-white text-ink ring-line"}`}>{c}</code>)}</div>
          <p className="mt-2 text-[11px] text-muted">{t("keysNote")}</p>
        </div>}
      </section>

      <section className="card">
        <Head title={t("history")} sub={t("historySub")}><History className="size-5 text-muted" /></Head>
        {!history.length ? <p className="text-sm text-muted">{t("never")}</p> : <>
          <div className="mb-5 flex h-28 items-end gap-1">{history.map((r) => (
            <div key={r.id} className="group relative flex h-full flex-1 items-end" title={`${time(r.started_at)} · ${n(loaded(r))} · ${dur(r)}`}>
              <div className={`w-full rounded-t transition group-hover:brightness-110 ${r.status === "failed" ? "bg-red-400" : "bg-[#3c9c87]"}`} style={{ height: `${Math.max(4, (loaded(r) / maxLoaded) * 100)}%` }} />
            </div>))}</div>
          <p className="-mt-3 mb-4 text-[11px] text-muted">{t("barsNote")}</p>
          <div className="overflow-x-auto"><table className="w-full min-w-[30rem] text-sm"><thead><tr className="border-b border-line text-left text-xs text-muted"><th className="py-2 pr-3 font-semibold">{t("when")}</th><th className="py-2 pr-3 font-semibold">{t("status")}</th><th className="py-2 pr-3 text-right font-semibold">{t("loaded")}</th><th className="py-2 pr-3 text-right font-semibold">{td("flagged")}</th><th className="py-2 text-right font-semibold">{t("duration")}</th></tr></thead>
            <tbody>{runs.data.slice(0, 8).map((r) => <tr key={r.id} className="border-b border-line last:border-0"><td className="py-2 pr-3 whitespace-nowrap">{time(r.started_at)}</td><td className="py-2 pr-3"><Badge tone={r.status === "success" ? "good" : r.status === "failed" ? "bad" : "warn"}>{td(r.status)}</Badge></td>
              <td className="py-2 pr-3 text-right tabular-nums">{n(loaded(r))}</td><td className="py-2 pr-3 text-right tabular-nums">{n(r.steps.find((s) => s.name === "validate")?.review ?? 0)}</td><td className="py-2 text-right tabular-nums text-muted">{dur(r)}</td></tr>)}</tbody></table></div>
        </>}
      </section>
    </div>
  );
}

function Head({ title, sub, children }: { title: string; sub?: string; children?: React.ReactNode }) {
  return <div className="mb-4 flex flex-wrap items-start gap-x-4 gap-y-2"><div className="mr-auto min-w-0"><h3 className="text-lg font-bold leading-snug">{title}</h3>{sub && <p className="text-xs text-muted">{sub}</p>}</div>{children}</div>;
}

function Layer({ title, sub, tone, children }: { title: string; sub: string; tone: string; children: React.ReactNode }) {
  return <div className={`min-w-0 rounded-2xl p-3 ring-1 ${tone}`}><p className="text-sm font-bold">{title}</p><p className="mb-3 text-[11px] text-muted">{sub}</p><div className="space-y-1.5">{children}</div></div>;
}

function Arrow() {
  return <span aria-hidden className="grid place-items-center text-muted lg:self-center"><ArrowRight className="size-5 rotate-90 lg:rotate-0" /></span>;
}

function Chip({ name, count, icon: Icon, active, onClick }: { name: string; count: number; icon: LucideIcon; active?: boolean; onClick?: () => void }) {
  const { n } = useFmt();
  const cls = `flex w-full items-center gap-2 rounded-xl bg-white px-2.5 py-1.5 text-left text-xs ring-1 transition ${active ? "ring-2 ring-brand" : "ring-line"} ${onClick ? "hover:ring-brand/50" : ""}`;
  const body = <><Icon className="size-3.5 shrink-0 text-muted" /><span className="min-w-0 flex-1 truncate font-mono">{name}</span><b className="tabular-nums">{n(count)}</b></>;
  return onClick ? <button type="button" className={cls} onClick={onClick}>{body}</button> : <div className={cls}>{body}</div>;
}

/** Facts in the middle, dimensions around them, a line for every key they share. */
function StarSchema({ counts, table, pick }: { counts: Record<string, number>; table: string; pick: (t: string) => void }) {
  const { n } = useFmt();
  const W = 560, H = 300;
  const fx = (i: number) => ({ x: W / 2, y: 62 + i * 58 });
  const dpos = DIMS.map((_, i) => ({ x: i % 2 ? W - 92 : 92, y: 50 + Math.floor(i / 2) * 100 }));
  const links: [number, number][] = [[0, 0], [0, 1], [0, 3], [0, 4], [1, 0], [1, 1], [1, 2], [1, 3], [1, 4], [2, 0], [2, 1], [2, 3], [2, 4], [3, 0], [3, 3], [3, 5]];
  const near = (f: number, d: number) => table === FACTS[f] || table === DIMS[d];
  const box = (name: string, x: number, y: number, w: number, fact: boolean) => (
    <g key={name} className="cursor-pointer" onClick={() => pick(name)} role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter") pick(name); }}>
      <rect x={x - w / 2} y={y - 19} width={w} height={38} rx={10} fill={fact ? (table === name ? "#0b6b5c" : "#13806d") : "#fff"} stroke={table === name ? "#06251f" : fact ? "#0b6b5c" : "#cfe0da"} strokeWidth={table === name ? 2.5 : 1.2} />
      <text x={x} y={y - 2} textAnchor="middle" fontSize="11.5" fontFamily="ui-monospace, monospace" fontWeight="600" fill={fact ? "#fff" : "#10201d"}>{name}</text>
      <text x={x} y={y + 12} textAnchor="middle" fontSize="10" fill={fact ? "#d3ede6" : "#5a6b67"}>{n(counts[name] ?? 0)}</text>
    </g>);
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="star schema">
        {links.map(([f, d]) => <line key={`${f}-${d}`} x1={fx(f).x} y1={fx(f).y} x2={dpos[d].x} y2={dpos[d].y} stroke={near(f, d) ? "#0b6b5c" : "#c9dcd6"} strokeWidth={near(f, d) ? 1.8 : 1} />)}
        {DIMS.map((d, i) => box(d, dpos[i].x, dpos[i].y, 150, false))}
        {FACTS.map((f, i) => box(f, fx(i).x, fx(i).y, 176, true))}
      </svg>
      <p className="mt-1 flex items-center gap-1.5 text-[11px] text-muted"><Star className="size-3" />{/* legend */}<span className="inline-block size-2.5 rounded-sm bg-[#13806d]" />fact · <span className="inline-block size-2.5 rounded-sm ring-1 ring-[#cfe0da]" />dim</p>
    </div>
  );
}
