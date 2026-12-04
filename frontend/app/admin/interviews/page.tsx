"use client";

import { ChevronLeft, ChevronRight, Download, FileSpreadsheet, FlaskConical, Keyboard, Layers, Mic, Search, TriangleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useSample } from "@/components/admin";
import { useWords } from "@/components/answers";
import { useSession } from "@/components/session";
import { useFmt } from "@/components/shell";
import { DistrictOptions } from "@/components/districts";
import { Badge, Loading, StatusBadge, useLoad } from "@/components/ui";
import { API, pick, type Row, type TopicFull } from "@/lib/api";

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
  useEffect(() => {
    const id = setTimeout(() => setF((old) => (old.q === typed ? old : { ...old, q: typed, page: 0 })), 300);
    return () => clearTimeout(id);
  }, [typed]);
  const qs = new URLSearchParams({ include_sample: String(sample), q: f.q, status: f.status, district: f.district, topic: f.topic, offset: String(f.page * SIZE), limit: String(SIZE) });
  const { data, error, stale, reload } = useLoad<{ total: number; items: Row[] }>(`/interviews?${qs}`);
  const pages = data ? Math.max(1, Math.ceil(data.total / SIZE)) : 1;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3">
        <label className="relative min-w-0 flex-1 basis-64"><Search className="absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted" /><input className="field !pl-12" type="search" placeholder={t("search")} aria-label={t("search")} value={typed} onChange={(e) => setTyped(e.target.value)} /></label>
        <select className="field !w-auto" aria-label={td("locations")} value={f.district} onChange={(e) => setF({ ...f, district: e.target.value, page: 0 })}><option value="">{t("anyDistrict")}</option><DistrictOptions meta={meta} locale={locale} /></select>
        <select className="field !w-auto" aria-label={t("topics")} value={f.topic} onChange={(e) => setF({ ...f, topic: e.target.value, page: 0 })}><option value="">{t("anyTopic")}</option>{topics?.map((x) => <option key={x.id} value={x.id}>{pick(x, locale, "title_")}</option>)}</select>
        <a className="btn-ghost" href={`${API}/reports/interviews.xlsx?include_sample=${sample}&topic=${f.topic || "shop"}`}><FileSpreadsheet className="size-4 text-[#1d6f42]" />Excel</a><a className="btn-ghost" href={`${API}/reports/interviews.csv?include_sample=${sample}&topic=${f.topic || "shop"}`}><Download className="size-4" />{t("csvAll")}</a>
      </div>
      <div className="flex flex-wrap gap-2">{FILTERS.map(([v, k]) => <button key={k} aria-pressed={f.status === v} onClick={() => setF({ ...f, status: v, page: 0 })} className={`rounded-full border px-4 py-1.5 text-sm font-medium transition ${f.status === v ? "border-brand bg-brand text-white" : "border-line bg-white text-muted hover:border-brand/40"}`}>{t(k)}</button>)}</div>

      {!data ? <Loading error={error} retry={reload} /> : <section className={`card !p-0 transition ${stale ? "opacity-60" : ""}`}>
        <div className="border-b border-line px-5 py-3 text-sm text-muted">{t("found", { n: n(data.total) })}</div>
        {!data.items.length ? <p className="p-10 text-center text-muted">{t("none")}</p> : <ul className="divide-y divide-line">{data.items.map((r) => (
          <li key={r.id}><Link href={`/interviews/${r.id}`} className="grid gap-x-4 gap-y-2 px-5 py-4 transition hover:bg-brand-soft/40 md:grid-cols-[minmax(0,5fr)_minmax(0,4fr)_7rem_9rem] md:items-center">
            <span className="flex min-w-0 items-center gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand">{r.mode === "voice" ? <Mic className="size-5" /> : <Keyboard className="size-5" />}</span>
              <span className="min-w-0"><b className="block truncate">{r.shop_name}</b><span className="text-sm text-muted">{label(r.district)} · {date(r.started_at)}</span>{r.topic && !f.topic && <span className="flex items-center gap-1 truncate text-xs text-brand"><Layers className="size-3 shrink-0" />{pick(r.topic, locale, "title_")}</span>}</span></span>
            <span className="min-w-0 text-sm"><span className="block truncate">{r.person?.name ?? "–"}</span><span className="block truncate text-muted">{r.person?.email}</span></span>
            <span className="text-sm text-muted"><span className="mb-1 block">{n(r.progress.resolved)} / {n(r.progress.total)}</span><span className="block h-1.5 overflow-hidden rounded-full bg-canvas"><span className="block h-full rounded-full bg-brand" style={{ width: `${(r.progress.resolved / Math.max(1, r.progress.total)) * 100}%` }} /></span></span>
            <span className="flex flex-wrap gap-1.5 md:justify-end"><StatusBadge status={r.status} />{!!r.review && <Badge tone="warn"><TriangleAlert className="size-3.5" />{n(r.review)}</Badge>}{(r.excluded || r.is_sample) && <Badge tone="warn"><FlaskConical className="size-3.5" />{r.is_sample ? td("sampleTag") : t("fExcluded")}</Badge>}</span>
          </Link></li>))}</ul>}
        {pages > 1 && <div className="flex items-center justify-between gap-3 border-t border-line p-4 text-sm"><button className="btn-ghost" disabled={!f.page} onClick={() => setF({ ...f, page: f.page - 1 })}><ChevronLeft className="size-4" />{t("prev")}</button><span>{t("page", { i: n(f.page + 1), n: n(pages) })}</span><button className="btn-ghost" disabled={f.page + 1 >= pages} onClick={() => setF({ ...f, page: f.page + 1 })}>{t("next")}<ChevronRight className="size-4" /></button></div>}
      </section>}
    </div>
  );
}
