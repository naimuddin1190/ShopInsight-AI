"use client";

import { useTranslations } from "next-intl";
import type { Answer, Detail } from "@/lib/api";
import { useWords } from "./answers";
import { LogoMark } from "./install";
import { useFmt } from "./shell";

const SHOP_SECTIONS = ["shop", "sales", "products", "market", "payment", "problems"] as const;

/**
 * One person's interview as a document for paper: the same A4 layout from a phone or a computer.
 * Only what was said and checked: no AI writes anything here.
 */
export function PersonReport({ d }: { d: Detail }) {
  const t = useTranslations("pr");
  const tv = useTranslations("view");
  const tk = useTranslations("kind");
  const ts = useTranslations("status");
  const tw = useTranslations("wizard");
  const { n, date, time, pct, locale } = useFmt();
  const { label, slot, fact } = useWords();
  const shop = d.topic?.builtin !== false;
  const title = d.topic ? (locale === "en" ? d.topic.title_en || d.topic.title_bn : d.topic.title_bn || d.topic.title_en) : "";
  const subject = d.topic && !shop ? (locale === "en" ? d.topic.subject_en || d.topic.subject_bn : d.topic.subject_bn || d.topic.subject_en) : t("shop");
  const minutes = d.completed_at ? Math.max(1, Math.round((+new Date(d.completed_at) - +new Date(d.started_at)) / 60_000)) : null;
  const answered = d.answers.filter((a) => a.status === "answered" || a.status === "needs_review").length;
  const waiting = d.answers.filter((a) => a.status === "needs_review").length;
  const share = d.answers.length ? answered / d.answers.length : 0;
  const code = `SI-${d.id.replace(/-/g, "").slice(0, 8).toUpperCase()}`;

  // Researcher topics keep their order; the shop survey is grouped the way its questions were asked.
  const groups: [string, Answer[]][] = shop
    ? SHOP_SECTIONS.map((k) => [tv(k), d.answers.filter((a) => (k === "products" ? a.slot.includes(".") : a.section === k))] as [string, Answer[]]).filter(([, rows]) => rows.length)
    : [[t("answers"), d.answers]];
  const facts: [string, string][] = [
    [t("place"), label(d.district)], [t("date"), date(d.started_at)], [t("time"), minutes ? tv("minutes", { n: n(minutes) }) : "–"],
    [t("mode"), d.mode === "voice" ? `${tv("voiceMode")} · ${tw(d.voice)}` : tv("textMode")],
  ];
  const num = new Map(groups.flatMap(([, rows]) => rows).map((a, i) => [a.slot, i + 1]));

  return (
    <div className="space-y-6 text-[15px] leading-relaxed text-ink">
      <header data-block className="space-y-6">
        <div className="flex items-center justify-between gap-6 border-b-[3px] border-brand pb-5">
          <div className="flex items-center gap-3"><LogoMark className="size-12" /><div className="leading-tight"><div className="font-display text-xl font-bold">ShopInsight <span className="text-brand">AI</span></div><div className="text-xs text-muted">{t("brandSub")}</div></div></div>
          <div className="text-right text-xs leading-5 text-muted"><div className="text-sm font-bold uppercase tracking-wider text-brand">{t("kind")}</div>{t("code")}: <b className="text-ink">{code}</b><br />{t("made")}: {time(new Date().toISOString())}</div>
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-brand">{title}</p>
          <h1 className="mt-1 text-3xl font-bold leading-snug"><span className="mr-2 text-lg font-medium text-muted">{subject}:</span>{d.shop_name}</h1>
        </div>
        <dl className="grid grid-cols-4 overflow-hidden rounded-2xl border border-line">{facts.map(([k, v]) => <div key={k} className="border-r border-line px-4 py-3 last:border-r-0"><dt className="text-xs text-muted">{k}</dt><dd className="font-semibold">{v}</dd></div>)}</dl>
        <div className="grid grid-cols-3 gap-3">
          <div className="rounded-2xl bg-brand-soft px-4 py-3"><div className="text-xs text-brand">{t("answered")}</div><div className="text-2xl font-bold tabular-nums">{n(answered)} <span className="text-base font-medium text-muted">/ {n(d.answers.length)}</span></div><div className="mt-2 h-1.5 rounded-full bg-white"><div className="h-full rounded-full bg-brand" style={{ width: `${share * 100}%` }} /></div></div>
          <div className="rounded-2xl bg-canvas px-4 py-3"><div className="text-xs text-muted">{t("status")}</div><div className="text-xl font-bold">{ts(d.status as "asking")}</div><div className="text-xs text-muted">{t("complete", { p: pct(share) })}</div></div>
          <div className={`rounded-2xl px-4 py-3 ${waiting ? "bg-amber-50" : "bg-canvas"}`}><div className="text-xs text-muted">{t("review")}</div><div className="text-xl font-bold tabular-nums">{n(waiting)}</div><div className="text-xs text-muted">{waiting ? t("reviewSome") : t("reviewNone")}</div></div>
        </div>
        {(d.is_sample || d.excluded) && <p className="rounded-xl bg-amber-50 px-4 py-2.5 text-sm font-medium text-amber-950">{d.is_sample ? t("sample") : tv("excludedNote")}</p>}
      </header>

      {groups.map(([name, rows]) => {
        // A heading always goes onto the page with its first answer.
        const head = <h2 className="mb-3 flex items-center gap-3 text-lg font-bold"><span className="h-5 w-1.5 rounded-full bg-brand" />{name}</h2>;
        return <section key={name}>{rows.map((a, j) => {
          const ok = a.status === "answered" || a.status === "needs_review";
          const text = ok ? fact(a.slot, a.value, a.options) : "";
          const row = (
            <div className="grid grid-cols-[2.25rem_1fr] gap-x-3 border-t border-line py-3.5">
              <span className="grid size-8 place-items-center rounded-lg bg-canvas text-sm font-bold tabular-nums text-brand">{n(num.get(a.slot) ?? 0)}</span>
              <div className="min-w-0">
                <div className="flex items-baseline justify-between gap-4"><p className="font-medium text-muted">{shop ? slot(a.slot) : a.question}</p>{!shop && tk.has(a.kind as "text") && <span className="shrink-0 text-xs text-muted">{tk(a.kind as "text")}</span>}</div>
                <p className={`mt-1 text-[17px] font-bold ${ok ? "" : "font-medium text-muted"} ${a.status === "rejected" ? "line-through" : ""}`}>{text || (a.status === "rejected" ? fact(a.slot, a.value, a.options) : tv(a.status as "unknown"))}</p>
                {a.quote && a.quote !== text && <p className="mt-1 text-sm italic text-muted">{t("quote")}: “{a.quote}”</p>}
                {a.status === "needs_review" && <p className="mt-1.5 inline-block rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-900">{tv("needs_review")}</p>}
              </div>
            </div>);
          return <div key={a.slot} data-block>{j === 0 && head}{row}</div>;
        })}</section>;
      })}

      <footer data-block className="space-y-1 rounded-2xl bg-canvas px-5 py-4 text-xs leading-5 text-muted">
        <p>{t("method")}</p>
        <p className="font-semibold text-ink">{t("private")}</p>
      </footer>
    </div>
  );
}
