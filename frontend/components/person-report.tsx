"use client";

import { useTranslations } from "next-intl";
import type { Answer, Detail, UserReport } from "@/lib/api";
import { useWords } from "./answers";
import { LogoMark } from "./install";
import { useFmt } from "./shell";

const SHOP_SECTIONS = ["shop", "sales", "products", "market", "payment", "problems"] as const;
const said = (a: Answer) => a.status === "answered" || a.status === "needs_review";

/** The top of every paper report: the mark, what the report is, its number and when it was made. */
function DocBrand({ kind, code }: { kind: string; code: string }) {
  const t = useTranslations("pr");
  const { time } = useFmt();
  return (
    <div className="flex items-center justify-between gap-6 border-b-[3px] border-brand pb-5">
      <div className="flex items-center gap-3"><LogoMark className="size-12" /><div className="leading-tight"><div className="font-display text-xl font-bold">ShopInsight <span className="text-brand">AI</span></div><div className="text-xs text-muted">{t("brandSub")}</div></div></div>
      <div className="text-right text-xs leading-5 text-muted"><div className="text-sm font-bold uppercase tracking-wider text-brand">{kind}</div>{t("code")}: <b className="text-ink">{code}</b><br />{t("made")}: {time(new Date().toISOString())}</div>
    </div>
  );
}

function DocFoot() {
  const t = useTranslations("pr");
  return (
    <footer data-block className="space-y-1 rounded-2xl bg-canvas px-5 py-4 text-xs leading-5 text-muted">
      <p>{t("method")}</p>
      <p className="font-semibold text-ink">{t("private")}</p>
    </footer>
  );
}

const code = (id: string) => `SI-${id.replace(/-/g, "").slice(0, 8).toUpperCase()}`;

/** Questions and answers, numbered; the shop survey grouped the way its questions were asked. */
function AnswerList({ answers, shop, small = false }: { answers: Answer[]; shop: boolean; small?: boolean }) {
  const t = useTranslations("pr");
  const tv = useTranslations("view");
  const tk = useTranslations("kind");
  const { n } = useFmt();
  const { slot, fact } = useWords();
  const groups: [string, Answer[]][] = shop
    ? SHOP_SECTIONS.map((k) => [tv(k), answers.filter((a) => (k === "products" ? a.slot.includes(".") : a.section === k))] as [string, Answer[]]).filter(([, rows]) => rows.length)
    : [[t("answers"), answers]];
  const num = new Map(groups.flatMap(([, rows]) => rows).map((a, i) => [a.slot, i + 1]));
  return groups.map(([name, rows]) => {
    // A heading always goes onto the page with its first answer.
    const head = <h3 className={`mb-2 flex items-center gap-3 font-bold ${small ? "text-base" : "text-lg"}`}><span className="h-5 w-1.5 rounded-full bg-brand" />{name}</h3>;
    return <section key={name}>{rows.map((a, j) => {
      const text = said(a) ? fact(a.slot, a.value, a.options) : "";
      return <div key={a.slot} data-block className={j === 0 ? "pt-3" : ""}>{j === 0 && head}
        <div className={`grid grid-cols-[2.25rem_1fr] gap-x-3 border-t border-line ${small ? "py-2.5" : "py-3.5"}`}>
          <span className="grid size-8 place-items-center rounded-lg bg-canvas text-sm font-bold tabular-nums text-brand">{n(num.get(a.slot) ?? 0)}</span>
          <div className="min-w-0">
            <div className="flex items-baseline justify-between gap-4"><p className="font-medium text-muted">{shop ? slot(a.slot) : a.question}</p>{!shop && tk.has(a.kind as "text") && <span className="shrink-0 text-xs text-muted">{tk(a.kind as "text")}</span>}</div>
            <p className={`mt-0.5 font-bold ${small ? "text-base" : "text-[17px]"} ${said(a) ? "" : "font-medium text-muted"} ${a.status === "rejected" ? "line-through" : ""}`}>{text || (a.status === "rejected" ? fact(a.slot, a.value, a.options) : tv(a.status as "unknown"))}</p>
            {a.quote && a.quote !== text && <p className="mt-0.5 text-sm italic text-muted">{t("quote")}: “{a.quote}”</p>}
            {a.status === "needs_review" && <p className="mt-1.5 inline-block rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-900">{tv("needs_review")}</p>}
          </div>
        </div></div>;
    })}</section>;
  });
}

/**
 * One interview as a document for paper: the same A4 layout from a phone or a computer.
 * Only what was said and checked: no AI writes anything here.
 */
export function PersonReport({ d }: { d: Detail }) {
  const t = useTranslations("pr");
  const tv = useTranslations("view");
  const ts = useTranslations("status");
  const tw = useTranslations("wizard");
  const { n, date, pct, locale } = useFmt();
  const { label } = useWords();
  const shop = d.topic?.builtin !== false;
  const title = d.topic ? (locale === "en" ? d.topic.title_en || d.topic.title_bn : d.topic.title_bn || d.topic.title_en) : "";
  const subject = d.topic && !shop ? (locale === "en" ? d.topic.subject_en || d.topic.subject_bn : d.topic.subject_bn || d.topic.subject_en) : t("shop");
  const minutes = d.completed_at ? Math.max(1, Math.round((+new Date(d.completed_at) - +new Date(d.started_at)) / 60_000)) : null;
  const answered = d.answers.filter(said).length;
  const waiting = d.answers.filter((a) => a.status === "needs_review").length;
  const share = d.answers.length ? answered / d.answers.length : 0;
  const facts: [string, string][] = [
    [t("place"), label(d.district)], [t("date"), date(d.started_at)], [t("time"), minutes ? tv("minutes", { n: n(minutes) }) : "–"],
    [t("mode"), d.mode === "voice" ? `${tv("voiceMode")} · ${tw(d.voice)}` : tv("textMode")],
  ];

  return (
    <div className="space-y-6 text-[15px] leading-relaxed text-ink">
      <header data-block className="space-y-6">
        <DocBrand kind={t("kind")} code={code(d.id)} />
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
      <AnswerList answers={d.answers} shop={shop} />
      <DocFoot />
    </div>
  );
}

/** Everything one account has given, for paper: who they are, a list of their interviews, then each one's answers. */
export function UserDoc({ r }: { r: UserReport }) {
  const t = useTranslations("pr");
  const tu = useTranslations("ureport");
  const ts = useTranslations("status");
  const tv = useTranslations("view");
  const { n, date, locale } = useFmt();
  const { label } = useWords();
  const u = r.account;
  const pick = (o: { title_bn: string; title_en: string }) => (locale === "en" ? o.title_en || o.title_bn : o.title_bn || o.title_en);
  const done = r.interviews.filter((i) => i.status === "completed");
  const facts: [string, string][] = [[tu("joined"), date(u.created_at)], [tu("lastLogin"), u.last_login_at ? date(u.last_login_at) : "–"],
    [tu("interviews"), `${n(u.completed)} / ${n(u.interviews)}`], [tu("topics"), n(Object.keys(u.topics).length)]];
  return (
    <div className="space-y-6 text-[15px] leading-relaxed text-ink">
      <header data-block className="space-y-6">
        <DocBrand kind={tu("kind")} code={code(u.id)} />
        <div><p className="text-xs font-semibold uppercase tracking-wider text-brand">{tu("person")}</p><h1 className="mt-1 text-3xl font-bold leading-snug">{u.name}</h1><p className="text-muted">{u.email}</p></div>
        <dl className="grid grid-cols-4 overflow-hidden rounded-2xl border border-line">{facts.map(([k, v]) => <div key={k} className="border-r border-line px-4 py-3 last:border-r-0"><dt className="text-xs text-muted">{k}</dt><dd className="font-semibold tabular-nums">{v}</dd></div>)}</dl>
      </header>
      <section data-block>
        <h2 className="mb-3 flex items-center gap-3 text-lg font-bold"><span className="h-5 w-1.5 rounded-full bg-brand" />{tu("list")}</h2>
        {!r.interviews.length ? <p className="text-muted">{tu("none")}</p> : <table className="w-full text-left text-sm">
          <thead><tr className="bg-brand text-white"><th className="rounded-l-lg px-3 py-2 font-semibold">#</th><th className="px-3 py-2 font-semibold">{tu("topic")}</th><th className="px-3 py-2 font-semibold">{tu("who")}</th><th className="px-3 py-2 font-semibold">{t("date")}</th><th className="px-3 py-2 font-semibold">{t("status")}</th><th className="rounded-r-lg px-3 py-2 text-right font-semibold">{t("answered")}</th></tr></thead>
          <tbody>{r.interviews.map((i, k) => <tr key={i.id} className="border-b border-line"><td className="px-3 py-2 tabular-nums text-muted">{n(k + 1)}</td><td className="px-3 py-2">{pick(i.topic)}</td><td className="px-3 py-2 font-semibold">{i.shop_name}<span className="block text-xs font-normal text-muted">{label(i.district)}</span></td><td className="px-3 py-2">{date(i.started_at)}</td><td className="px-3 py-2">{ts(i.status as "asking")}</td><td className="px-3 py-2 text-right tabular-nums">{n(i.progress.resolved)} / {n(i.progress.total)}</td></tr>)}</tbody>
        </table>}
      </section>
      {done.map((i, k) => (
        <section key={i.id} className="space-y-1">
          <div data-block className="mt-2 rounded-2xl bg-brand-soft px-5 py-3"><p className="text-xs font-semibold text-brand">{tu("number", { n: n(k + 1), all: n(done.length) })} · {pick(i.topic)}</p><h2 className="text-xl font-bold">{i.shop_name}</h2><p className="text-sm text-muted">{label(i.district)} · {date(i.started_at)} · {i.mode === "voice" ? tv("voiceMode") : tv("textMode")}</p></div>
          <AnswerList answers={i.answers} shop={i.topic.builtin} small />
        </section>))}
      <DocFoot />
    </div>
  );
}
