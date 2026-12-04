"use client";

import { ChevronLeft, ChevronRight, Download, Eye, FileSpreadsheet, FlaskConical, Keyboard, Layers, LoaderCircle, Mic, Search, Trash2, TriangleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useSample } from "@/components/admin";
import { useWords } from "@/components/answers";
import { useSession } from "@/components/session";
import { useFmt } from "@/components/shell";
import { DistrictOptions } from "@/components/districts";
import { QuickShare } from "@/components/quick-share";
import { Badge, Loading, Notice, StatusBadge, topicColor, useConfirm, useLoad } from "@/components/ui";
import { API, call, pick, type Row, type TopicFull } from "@/lib/api";

const SIZE = 20;
const FILTERS = [["", "fAll"], ["completed", "fCompleted"], ["open", "fOpen"], ["review", "fReview"], ["declined", "fDeclined"], ["excluded", "fExcluded"]] as const;

export default function Interviews() {
  const t = useTranslations("admin");
  const td = useTranslations("dash");
  const { meta } = useSession();
  const { n, date, locale } = useFmt();
  const { label } = useWords();
  const sample = useSample();
  const [typed, setTyped] = useState("");
  const sp = useSearchParams();
  const [f, setF] = useState({ q: "", status: sp.get("status") ?? "", district: sp.get("district") ?? "", topic: sp.get("topic") ?? "", page: 0 });
  const { data: topics } = useLoad<TopicFull[]>("/topics");
  const tv = useTranslations("view");
  const ta = useTranslations("app");
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const { confirm, dialog } = useConfirm();
  useEffect(() => {
    const id = setTimeout(() => setF((old) => (old.q === typed ? old : { ...old, q: typed, page: 0 })), 300);
    return () => clearTimeout(id);
  }, [typed]);
  const qs = new URLSearchParams({ include_sample: String(sample), q: f.q, status: f.status, district: f.district, topic: f.topic, offset: String(f.page * SIZE), limit: String(SIZE) });
  const { data, error, stale, reload } = useLoad<{ total: number; items: Row[] }>(`/interviews?${qs}`);
  const pages = data ? Math.max(1, Math.ceil(data.total / SIZE)) : 1;
  const order = ["shop", ...(topics ?? []).map((x) => x.id).filter((x) => x !== "shop")];
  async function drop(id: string) {
    setBusy(id); setFailed(false);
    try { await call(`/interviews/${id}/delete`, {}); reload(); } catch { setFailed(true); }
    setBusy(null);
  }

  return (
    <div className="space-y-4">
      {dialog}
      <div className="flex flex-wrap gap-3">
        <label className="relative min-w-0 flex-1 basis-64"><Search className="absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted" /><input className="field !pl-12" type="search" placeholder={t("search")} aria-label={t("search")} value={typed} onChange={(e) => setTyped(e.target.value)} /></label>
        <select className="field !w-auto" aria-label={td("locations")} value={f.district} onChange={(e) => setF({ ...f, district: e.target.value, page: 0 })}><option value="">{t("anyDistrict")}</option><DistrictOptions meta={meta} locale={locale} /></select>
        <select className="field !w-auto" aria-label={t("topics")} value={f.topic} onChange={(e) => setF({ ...f, topic: e.target.value, page: 0 })}><option value="">{t("anyTopic")}</option>{topics?.map((x) => <option key={x.id} value={x.id}>{pick(x, locale, "title_")}</option>)}</select>
        <a className="btn-ghost" href={`${API}/reports/interviews.xlsx?include_sample=${sample}&topic=${f.topic || "shop"}`}><FileSpreadsheet className="size-4 text-[#1d6f42]" />Excel</a><a className="btn-ghost" href={`${API}/reports/interviews.csv?include_sample=${sample}&topic=${f.topic || "shop"}`}><Download className="size-4" />{t("csvAll")}</a>
      </div>
      <div className="flex flex-wrap gap-2">{FILTERS.map(([v, k]) => <button key={k} aria-pressed={f.status === v} onClick={() => setF({ ...f, status: v, page: 0 })} className={`rounded-full border px-4 py-1.5 text-sm font-medium transition ${f.status === v ? "border-brand bg-brand text-white" : "border-line bg-white text-muted hover:border-brand/40"}`}>{t(k)}</button>)}</div>

      {topics && topics.length > 1 && <div className="no-print flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted">{order.map((id) => { const x = topics.find((y) => y.id === id); return x && !x.archived ? <button key={id} type="button" onClick={() => setF({ ...f, topic: f.topic === id ? "" : id, page: 0 })} className={`inline-flex items-center gap-1.5 rounded-full px-1.5 py-0.5 transition hover:text-ink ${f.topic === id ? "bg-white font-semibold text-ink ring-1 ring-line" : ""}`}><i className="size-2.5 rounded-full" style={{ background: topicColor(id, order) }} />{pick(x, locale, "title_")}</button> : null; })}</div>}
      {!data ? <Loading error={error} retry={reload} /> : <section className={`card !p-0 transition ${stale ? "opacity-60" : ""}`}>
        <div className="border-b border-line px-5 py-3 text-sm text-muted">{t("found", { n: n(data.total) })}</div>
        {!data.items.length ? <p className="p-10 text-center text-muted">{t("none")}</p> : <ul className="divide-y divide-line">{data.items.map((r) => {
          const color = topicColor(r.topic?.id, order);
          const share = r.progress.resolved / Math.max(1, r.progress.total);
          return (
          <li key={r.id} className="group relative grid gap-x-4 gap-y-3 py-4 pl-6 pr-4 transition hover:bg-canvas/70 sm:pr-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,3.5fr)_6.5rem_minmax(0,auto)] lg:items-center" style={{ "--tc": color } as React.CSSProperties}>
            <span aria-hidden className="absolute inset-y-2 left-0 w-1.5 rounded-r-full bg-[var(--tc)]" />
            <Link href={`/interviews/${r.id}`} className="flex min-w-0 items-center gap-3">
              <span className="grid size-11 shrink-0 place-items-center rounded-2xl text-white shadow-sm" style={{ background: color }}>{r.mode === "voice" ? <Mic className="size-5" /> : <Keyboard className="size-5" />}</span>
              <span className="min-w-0"><b className="block truncate group-hover:text-brand">{r.shop_name}</b><span className="block truncate text-sm text-muted">{label(r.district)} · {date(r.started_at)}</span>
                {r.topic && <span className="mt-0.5 inline-flex max-w-full items-center gap-1 truncate rounded-full px-2 py-px text-xs font-semibold" style={{ background: `${color}1a`, color }}><Layers className="size-3 shrink-0" /><span className="truncate">{pick(r.topic, locale, "title_")}</span></span>}</span></Link>
            <span className="min-w-0 text-sm max-lg:pl-14"><span className="block truncate font-medium">{r.person?.name ?? "–"}</span><span className="block truncate text-muted">{r.person?.email}</span></span>
            <span className="text-sm text-muted max-lg:pl-14"><span className="mb-1 block tabular-nums">{n(r.progress.resolved)} / {n(r.progress.total)}</span><span className="block h-1.5 overflow-hidden rounded-full bg-canvas"><span className="block h-full rounded-full" style={{ width: `${share * 100}%`, background: color }} /></span></span>
            <span className="flex flex-wrap items-center gap-1.5 max-lg:pl-14 lg:justify-end">
              <StatusBadge status={r.status} />{!!r.review && <Badge tone="warn"><TriangleAlert className="size-3.5" />{n(r.review)}</Badge>}{(r.excluded || r.is_sample) && <Badge tone="warn"><FlaskConical className="size-3.5" />{r.is_sample ? td("sampleTag") : t("fExcluded")}</Badge>}
              <span className="ml-auto flex gap-1.5 lg:ml-2">
                <Link href={`/interviews/${r.id}`} className="act act-view" title={tv("open")} aria-label={`${tv("open")}: ${r.shop_name}`}><Eye className="size-4" /><span className="max-sm:sr-only">{tv("open")}</span></Link>
                <QuickShare id={r.id} compact />
                {!r.is_sample && <button type="button" data-row-del className="act act-del" disabled={busy === r.id} title={tv("delete")} aria-label={`${tv("delete")}: ${r.shop_name}`}
                  onClick={async () => { if (await confirm({ title: tv("deleteTitle"), body: tv("deleteAsk"), ok: tv("delete"), danger: true })) void drop(r.id); }}>{busy === r.id ? <LoaderCircle className="size-4 animate-spin" /> : <Trash2 className="size-4" />}</button>}
              </span>
            </span>
          </li>); })}</ul>}
        {failed && <div className="p-4 pt-0"><Notice tone="error" compact onClose={() => setFailed(false)}>{ta("error")}</Notice></div>}
        {pages > 1 && <div className="flex items-center justify-between gap-3 border-t border-line p-4 text-sm"><button className="btn-ghost" disabled={!f.page} onClick={() => setF({ ...f, page: f.page - 1 })}><ChevronLeft className="size-4" />{t("prev")}</button><span>{t("page", { i: n(f.page + 1), n: n(pages) })}</span><button className="btn-ghost" disabled={f.page + 1 >= pages} onClick={() => setF({ ...f, page: f.page + 1 })}>{t("next")}<ChevronRight className="size-4" /></button></div>}
      </section>}
    </div>
  );
}

