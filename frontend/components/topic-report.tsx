"use client";

import { AlignLeft, FileSpreadsheet, ArrowRight, Banknote, CircleCheck, CircleDot, ClipboardCheck, Hash, ListChecks, MapPin, Mic, ToggleLeft, TriangleAlert, Users, type LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useRef } from "react";
import { AssignPeople } from "./assign-people";
import { ExportBar, ReportHead } from "./export";
import { useFmt } from "./shell";
import { Loading, useLoad } from "./ui";
import { API, pick, type Kind, type TopicReport } from "@/lib/api";

export const KIND_ICON: Record<Kind, LucideIcon> = { text: AlignLeft, amount: Hash, taka: Banknote, yesno: ToggleLeft, choice: CircleDot, multi: ListChecks };

/** A researcher-written topic, question by question. Counts are people; nothing here is written by an AI. */
export function TopicReportView({ id, sample }: { id: string; sample: boolean }) {
  const t = useTranslations("report");
  const tk = useTranslations("kind");
  const { n, pct, locale } = useFmt();
  const qs = `?include_sample=${sample}`;
  const { data: r, error, reload } = useLoad<TopicReport>(`/topics/${id}/report${qs}`);
  const box = useRef<HTMLDivElement>(null);
  if (!r) return <Loading error={error} retry={reload} />;

  const o = r.overview;
  const title = pick(r.topic, locale, "title_");
  const label = (k: string) => r.labels[k]?.[locale] ?? k;
  const yesno = (k: string) => t(k === "yes" ? "yes" : "no");
  const money = (x: number) => `৳${n(x)}`;
  const tiles: [string, string, string, LucideIcon][] = [
    [t("completed"), n(o.completed), t("ofAll", { n: n(o.interviews) }), CircleCheck],
    [t("open"), n(o.open), t("declined", { n: n(o.declined) }), Users],
    [t("voice"), n(o.voice), o.completed ? pct(o.voice / o.completed) : "–", Mic],
    [t("review"), n(o.review), o.review ? t("reviewSub") : t("noReview"), ClipboardCheck],
  ];

  function summary() {
    const lines = [`*${title}*`, t("waLine", { done: n(o.completed), all: n(o.interviews) }), ""];
    r!.questions.forEach((q, i) => {
      lines.push(`${n(i + 1)}. ${pick(q, locale)}`);
      if (q.options) q.options.filter((x) => x.people).sort((a, b) => b.people - a.people).slice(0, 5).forEach((x) => lines.push(`   • ${q.kind === "yesno" ? yesno(x.key) : pick(x, locale)}: ${n(x.people)}`));
      else if (q.stats) lines.push(`   • ${t("median")}: ${q.kind === "taka" ? money(q.stats.median) : n(q.stats.median)} (${n(q.stats.min)} – ${n(q.stats.max)})`);
      else if (q.texts?.length) q.texts.slice(0, 3).forEach((x) => lines.push(`   • “${x.text}”`));
      if (!q.people) lines.push(`   • ${t("noAnswers")}`);
    });
    lines.push("", t("waFoot"));
    return lines.join("\n");
  }

  return (
    <div ref={box} className="space-y-5">
      <ReportHead title={title} sub={pick(r.topic, locale, "intro_")} />
      <section data-block className="card">
        <div className="no-export flex flex-wrap items-start gap-3">
          <div className="no-export mr-auto min-w-0"><p className="eyebrow">{t("eyebrow")}</p><h2 className="text-xl font-bold sm:text-2xl">{title}</h2><p className="mt-1 max-w-3xl text-sm text-muted">{pick(r.topic, locale, "intro_")}</p><div className="no-print mt-3"><AssignPeople topic={id} title={title} /></div></div>
          <ExportBar target={box} name={`${title} - ${t("file")}`} summary={summary}>
            <a className="btn-ghost max-sm:!px-2" href={`${API}/reports/interviews.xlsx${qs}&topic=${id}`}><FileSpreadsheet className="size-4 text-[#1d6f42]" />Excel</a>
          </ExportBar>
        </div>
        <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4 [.exporting_&]:mt-0">{tiles.map(([k, v, sub, Icon]) => (
          <div key={k} className="rounded-2xl bg-canvas p-4"><div className="flex items-center gap-2 text-sm text-muted"><Icon className="size-4 text-brand" />{k}</div><div className="mt-1 text-3xl font-bold tabular-nums leading-tight">{v}</div><div className="text-xs text-muted">{sub}</div></div>))}</div>
        {o.completed > 0 && o.completed < 30 && <p className="mt-4 flex items-start gap-2 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-950"><TriangleAlert className="mt-0.5 size-4 shrink-0" />{t("small", { n: n(o.completed) })}</p>}
      </section>

      {!o.completed ? <div className="card py-12 text-center text-muted">{t("empty")}</div> : <>
        <div className="grid gap-5 lg:grid-cols-2">{r.questions.map((q, i) => {
          const Icon = KIND_ICON[q.kind];
          const skipped = Object.entries(q.statuses).filter(([s]) => s !== "answered" && s !== "needs_review").reduce((a, [, v]) => a + v, 0);
          const max = Math.max(1, ...(q.options ?? []).map((x) => x.people));
          return (
            <section key={q.key} data-block className={`card min-w-0 ${q.kind === "text" ? "lg:col-span-2" : ""}`}>
              <div className="mb-4 flex items-start gap-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-brand-soft font-bold text-brand tabular-nums">{n(i + 1)}</span>
                <div className="min-w-0 flex-1"><h3 className="font-bold leading-snug">{pick(q, locale)}</h3>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-3 text-xs text-muted"><span className="inline-flex items-center gap-1"><Icon className="size-3.5" />{tk(q.kind)}</span><span>{t("answeredBy", { n: n(q.people), all: n(o.completed) })}</span>{skipped > 0 && <span>{t("skipped", { n: n(skipped) })}</span>}</p></div>
              </div>
              {!q.people ? <p className="text-sm text-muted">{t("noAnswers")}</p>
                : q.options ? <ul className="space-y-3">{q.options.map((x) => (
                  <li key={x.key} title={`${q.kind === "yesno" ? yesno(x.key) : pick(x, locale)}: ${n(x.people)}`}>
                    <div className="mb-1 flex justify-between gap-3 text-sm"><span>{q.kind === "yesno" ? yesno(x.key) : pick(x, locale)}</span><span className="tabular-nums"><b>{n(x.people)}</b><span className="ml-1.5 text-muted">{pct(x.people / Math.max(1, q.people))}</span></span></div>
                    <div className="h-2.5 rounded-full bg-canvas"><div className="h-full rounded-full bg-[var(--series-1)] transition-[width]" style={{ width: `${(x.people / max) * 100}%` }} /></div>
                  </li>))}{q.kind === "multi" && <li className="text-xs text-muted">{t("multiNote")}</li>}</ul>
                : q.stats ? <dl className="grid grid-cols-3 gap-3 text-center">{([["median", q.stats.median], ["min", q.stats.min], ["max", q.stats.max]] as const).map(([k, v]) => (
                  <div key={k} className="rounded-2xl bg-canvas px-2 py-3"><dt className="text-xs text-muted">{t(k)}</dt><dd className="text-xl font-bold tabular-nums">{q.kind === "taka" ? money(v) : n(v)}</dd></div>))}
                  {q.stats.estimated > 0 && <p className="col-span-3 text-left text-xs text-muted">{t("estimated", { n: n(q.stats.estimated) })}</p>}</dl>
                : <ul className="grid gap-2 md:grid-cols-2">{q.texts?.slice(0, 20).map((x, j) => (
                  <li key={j} className="flex items-start justify-between gap-3 rounded-2xl bg-canvas px-4 py-2.5 text-sm"><span>“{x.text}”</span><Link href={`/interviews/${x.interview_id}`} className="no-print shrink-0 text-brand" aria-label={t("openIv")}><ArrowRight className="size-4" /></Link></li>))}
                  {(q.texts?.length ?? 0) > 20 && <li className="text-xs text-muted">{t("more", { n: n((q.texts?.length ?? 0) - 20) })}</li>}</ul>}
            </section>);
        })}</div>
        {r.districts.length > 0 && <section data-block className="card"><h3 className="mb-4 flex items-center gap-2 font-bold"><MapPin className="size-5 text-brand" />{t("districts")}</h3>
          <div className="flex flex-wrap gap-2">{r.districts.map((d) => <span key={d.key} className="rounded-full bg-canvas px-3 py-1 text-sm">{label(d.key)} <b className="ml-1 tabular-nums">{n(d.people)}</b></span>)}</div></section>}
        <p data-block className="text-xs text-muted">{t("foot")}</p>
      </>}
    </div>
  );
}
