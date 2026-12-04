"use client";

import { Banknote, CalendarDays, Check, CircleAlert, Clock, CreditCard, FlaskConical, Keyboard, Layers, ListOrdered, MapPin, Mic, Package, Pencil, Play, Printer, Store, Trash2, TrendingUp, TriangleAlert, UserRound, Users, X, type LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type ReactNode } from "react";
import { call, pick, type Answer, type Detail } from "@/lib/api";
import { useWords } from "./answers";
import { ExportBar, ReportHead } from "./export";
import { PersonReport } from "./person-report";
import { useSession } from "./session";
import { useFmt } from "./shell";
import { Badge, Loading, Notice, StatusBadge, useConfirm, useLoad } from "./ui";

const SECTIONS: [string, LucideIcon][] = [["shop", Store], ["sales", Users], ["market", TrendingUp], ["payment", CreditCard], ["problems", CircleAlert]];

/** The WhatsApp text for one interview: topic, who, where, and every answer. */
export function useIvSummary() {
  const t = useTranslations("view");
  const { n, date, locale } = useFmt();
  const { label, fact, slot } = useWords();
  return (d: Detail) => {
    const shop = d.topic?.builtin !== false;
    const topicTitle = d.topic ? pick(d.topic, locale, "title_") : "";
    const subject = d.topic && !shop ? pick(d.topic, locale, "subject_") : "";
    return [`*Interviewer-Ai · ${t("waHead")}*`, `*${topicTitle}*`, `${subject ? subject + ": " : ""}${d.shop_name}`,
      `${label(d.district)} · ${date(d.started_at)} · ${t("of", { done: n(d.progress.resolved), total: n(d.progress.total) })}`, "",
      ...d.answers.map((a, i) => `${n(i + 1)}. ${shop ? slot(a.slot) : a.question}\n   ➤ *${a.status === "answered" || a.status === "needs_review" ? fact(a.slot, a.value, a.options) || "–" : t(a.status as "unknown")}*`),
      "", t("waFoot")].join("\n");
  };
}

/** One interview, laid out so that nobody needs to read the conversation to understand it. */
export function InterviewView({ id, embedded = false }: { id: string; embedded?: boolean }) {
  const t = useTranslations("view");
  const tw = useTranslations("wizard");
  const tr = useTranslations("rule");
  const ta = useTranslations("app");
  const ts = useTranslations("dash");
  const tc = useTranslations("chat");
  const { me } = useSession();
  const { n, date, time, locale } = useFmt();
  const { label, fact, slot } = useWords();
  const box = useRef<HTMLElement>(null);
  const router = useRouter();
  const { data: d, error, reload } = useLoad<Detail>(`/interviews/${encodeURIComponent(id)}`);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const { confirm, dialog } = useConfirm();
  const waText = useIvSummary();
  if (!d) return <Loading error={error} retry={reload} />;

  const admin = me.role === "admin";
  async function act(path: string, body: unknown, after: () => void = reload) {
    setBusy(true); setFailed(false);
    try { await call(path, body); after(); } catch { setFailed(true); }
    setBusy(false);
  }
  const decide = (flag: string, decision: "accept" | "reject") => void act(`/review-items/${flag}/decision`, { decision });
  const by = Object.fromEntries(d.answers.map((a) => [a.slot, a]));
  const known = (s: string) => (by[s]?.status === "answered" && by[s].value ? fact(s, by[s].value) : null);
  const products = [...new Set(d.answers.filter((a) => a.slot.includes(".")).map((a) => a.slot.split(".")[0]))];
  const open = d.status === "consent" || d.status === "asking";
  const minutes = d.completed_at ? Math.max(1, Math.round((+new Date(d.completed_at) - +new Date(d.started_at)) / 60_000)) : null;
  const waiting = d.answers.filter((a) => a.status === "needs_review").length;
  const tiles: [string, LucideIcon][] = [["shop_type", Store], ["years_in_business", CalendarDays], ["daily_customers", Users], ["daily_sales", Banknote]];
  async function correct(s: string, text: string) {
    try { await call(`/interviews/${id}/correct`, { slot: s, text }); reload(); return null; } catch (e) { return (e as Error).message === "422" ? t("fixUnclear") : ta("error"); }
  }
  const doubt = { busy, admin, decide, fix: d.status === "completed" && !d.is_sample ? correct : null };
  const shop = d.topic?.builtin !== false;
  const topicTitle = d.topic ? pick(d.topic, locale, "title_") : "";
  const subject = d.topic && !shop ? pick(d.topic, locale, "subject_") : "";
  const summary = () => waText(d);

  return (
    <article ref={box} className="space-y-5">
      {dialog}
      <ReportHead title="" sub={topicTitle} />
      <header data-block className="card">
        <div className="flex flex-wrap items-start gap-4">
          <span className="hidden size-14 shrink-0 place-items-center rounded-2xl bg-brand text-white sm:grid">{shop ? <Store className="size-7" /> : <Layers className="size-7" />}</span>
          <div className="min-w-0 flex-1 basis-60">
            {topicTitle && <p className="eyebrow no-export">{topicTitle}</p>}
            <h1 className="break-words text-2xl font-bold sm:text-3xl">{embedded ? t("thanks") : <>{subject && <span className="mr-2 text-base font-medium text-muted">{subject}:</span>}{d.shop_name}</>}</h1>
            <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted">
              {embedded && <span className="font-medium text-ink">{d.shop_name}</span>}
              <Info Icon={MapPin}>{label(d.district)}</Info><Info Icon={CalendarDays}>{date(d.started_at)}</Info>
              {minutes && <Info Icon={Clock}>{t("minutes", { n: n(minutes) })}</Info>}
              <Info Icon={d.mode === "voice" ? Mic : Keyboard}>{d.mode === "voice" ? `${t("voiceMode")} · ${tw(d.voice)}` : t("textMode")}</Info>
              {admin && <Info Icon={UserRound}>{d.person ? `${d.person.name} (${d.person.email})` : t("admin")}</Info>}
            </div>
            <div className="mt-3 flex flex-wrap gap-2"><StatusBadge status={d.status} /><Badge>{t("of", { done: n(d.progress.resolved), total: n(d.progress.total) })}</Badge>
              {waiting > 0 && <Badge tone="warn"><TriangleAlert className="size-3.5" />{t("needs_review")}: {n(waiting)}</Badge>}
              {d.excluded && <Badge tone="warn"><FlaskConical className="size-3.5" />{t("excluded")}</Badge>}
              {d.is_sample && <Badge tone="warn"><FlaskConical className="size-3.5" />{ts("sampleTag")}</Badge>}</div>
          </div>
          <div className="no-print flex flex-wrap gap-2">
            {open && <Link className="btn !py-2.5" href={`/interview?id=${d.id}`}><Play className="size-4" />{t("continue")}</Link>}
            {admin && !d.is_sample && <button className="btn-ghost" disabled={busy} onClick={() => void act(`/interviews/${d.id}/exclude`, { excluded: !d.excluded })}><FlaskConical className="size-4" />{d.excluded ? t("include") : t("exclude")}</button>}
            {admin && !d.is_sample && <button data-del-iv className="btn-ghost-danger" disabled={busy} onClick={async () => { if (await confirm({ title: t("deleteTitle"), body: t("deleteAsk"), ok: t("delete"), danger: true })) void act(`/interviews/${d.id}/delete`, {}, () => router.replace("/admin/interviews")); }}><Trash2 className="size-4" />{t("delete")}</button>}
            {!embedded && (admin ? <ExportBar target={box} name={`${d.shop_name} - ${topicTitle}`} summary={summary} doc={<PersonReport d={d} />} /> : <button className="btn-ghost" onClick={() => window.print()}><Printer className="size-4" />{t("print")}</button>)}
          </div>
        </div>
        {d.excluded && <Notice tone="warn" compact icon={FlaskConical} className="mt-4">{t("excludedNote")}</Notice>}
        {failed && <Notice tone="error" compact className="mt-4" onClose={() => setFailed(false)}>{ta("error")}</Notice>}
        {d.flags?.filter((f) => f.decision === null).map((f) => <Notice key={f.id} tone="warn" compact className="mt-4" title={t("flag")} action={<Decide busy={busy} on={(x) => decide(f.id, x)} />}>{tr(f.rule as "extraction")}</Notice>)}
      </header>

      {!shop && <section data-block className="card"><Title Icon={ListOrdered}>{t("answers")}</Title><dl className="divide-y divide-line">{d.answers.map((a, i) => <Line key={a.slot} a={a} name={`${n(i + 1)}. ${a.question}`} {...doubt} />)}</dl></section>}

      {shop && <div data-block className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">{tiles.map(([k, Icon]) => <div key={k} className="card !p-4 sm:!p-5"><div className="flex items-center gap-2 text-sm text-muted"><Icon className="size-4 shrink-0 text-brand" />{slot(k)}</div><div className="mt-1 font-display text-lg font-bold leading-snug sm:text-xl">{known(k) ?? "–"}</div></div>)}</div>}

      {shop && products.length > 0 && <section data-block className="card"><Title Icon={Package}>{t("products")}</Title>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">{products.map((p) => <Product key={p} name={label(p)} rows={["variety", "selling", "purchase"].map((k) => by[`${p}.${k}`]).filter(Boolean)} {...doubt} />)}</div>
        <p className="mt-4 text-xs text-muted">{t("marginNote")}</p></section>}

      <div className="grid gap-5 lg:grid-cols-2">{shop && SECTIONS.map(([key, Icon]) => {
        const rows = d.answers.filter((a) => a.section === key);
        return rows.length > 0 && <section data-block key={key} className={`card ${key === "problems" ? "lg:col-span-2" : ""}`}><Title Icon={Icon}>{t(key as "shop")}</Title><dl className="divide-y divide-line">{rows.map((a) => <Line key={a.slot} a={a} name={slot(a.slot)} {...doubt} />)}</dl></section>;
      })}</div>

      <details className="card no-export"><summary className="font-bold">{t("transcript")}</summary>
        <div className="mt-5 space-y-4">{d.messages.map((m) => {
          const said = m.role === "ai" && m.stt_draft && m.stt_draft !== m.text;
          return <div key={m.id} className={`flex flex-col ${m.role === "user" ? "items-end" : "items-start"}`}><div className={`max-w-[85%] rounded-3xl px-4 py-2.5 ${m.role === "user" ? "rounded-tr-md bg-brand text-white" : "rounded-tl-md bg-canvas"}`}>{(said && m.stt_draft) || m.text || tc("noAnswer")}{admin && said && <span className="mt-1 block text-xs text-muted">{t("planned")}: {m.text}</span>}</div></div>;
        })}</div></details>

      {admin && <details className="card no-print"><summary className="font-bold">{t("technical")}</summary>
        <ul className="mt-4 space-y-2 text-sm">{d.consents?.map((c, i) => <li key={i} className="flex flex-wrap items-center gap-3"><span className="min-w-40">{t(`consent_${c.kind}` as "consent_research")}</span><Badge tone={c.granted ? "good" : "plain"}>{c.granted ? t("yes") : t("no")}</Badge><span className="text-muted">{time(c.created_at)}</span></li>)}</ul>
</details>}
    </article>
  );
}

function Info({ Icon, children }: { Icon: LucideIcon; children: ReactNode }) {
  return <span className="inline-flex items-center gap-1.5 break-words"><Icon className="size-4 shrink-0 text-brand" />{children}</span>;
}

function Title({ Icon, children }: { Icon: LucideIcon; children: ReactNode }) {
  return <h2 className="mb-4 flex items-center gap-2.5 text-lg font-bold"><span className="grid size-9 place-items-center rounded-xl bg-brand-soft text-brand"><Icon className="size-5" /></span>{children}</h2>;
}

function Decide({ busy, on }: { busy: boolean; on: (d: "accept" | "reject") => void }) {
  const t = useTranslations("view");
  return <span className="no-print flex gap-2"><button className="btn-ghost !py-1.5" disabled={busy} onClick={() => on("accept")}><Check className="size-4 text-brand" />{t("approve")}</button><button className="btn-ghost !py-1.5" disabled={busy} onClick={() => on("reject")}><X className="size-4 text-red-700" />{t("reject")}</button></span>;
}

/** Why a fact is doubtful, in words. */
export function useReason() {
  const tr = useTranslations("rule");
  return (rule: string) => {
    const [kind, extra = ""] = rule.split(":");
    const known = extra.split(",").filter((x) => x && tr.has(x as "extraction"));
    return known.length ? known.map((x) => tr(x as "extraction")).join(", ") : tr.has(kind as "extraction") ? tr(kind as "extraction") : "";
  };
}

type Act = { busy: boolean; admin: boolean; decide: (id: string, d: "accept" | "reject") => void; fix: ((slot: string, text: string) => Promise<string | null>) | null };

/** Small pencil that lets a misheard answer be given again. */
function Fix({ a, fix, label }: { a: Answer; fix: Act["fix"]; label: string }) {
  const t = useTranslations("view");
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({ busy: false, error: null });
  if (!fix || a.slot === "top_products" || a.status === "pending") return null;
  if (!open) return <button className="no-print -my-1 ml-1 inline-grid size-8 place-items-center rounded-lg align-middle text-muted transition hover:bg-brand-soft hover:text-brand" aria-label={`${t("fix")}: ${label}`} title={t("fix")} onClick={() => setOpen(true)}><Pencil className="size-4" /></button>;
  return (
    <form className="no-print mt-2 w-full basis-full space-y-2 text-left font-normal" onSubmit={async (e) => {
      e.preventDefault();
      setState({ busy: true, error: null });
      const error = await fix(a.slot, text.trim());
      setState({ busy: false, error });
      if (!error) { setOpen(false); setText(""); }
    }}>
      <span className="block text-sm text-muted">{a.question}</span>
      <span className="flex flex-wrap gap-2"><input className="field !w-auto min-w-0 flex-1 basis-40 !py-2" autoFocus maxLength={300} value={text} aria-label={label} placeholder={t("fixHint")} onChange={(e) => setText(e.target.value)} />
        <button className="btn !px-4 !py-2" disabled={state.busy || !text.trim()}>{t("fixSave")}</button><button type="button" className="btn-ghost" onClick={() => setOpen(false)}>{t("fixCancel")}</button></span>
      {state.error && <span role="alert" className="block text-sm text-red-700">{state.error}</span>}
    </form>
  );
}

function Doubt({ a, what, busy, admin, decide }: { a: Answer; what?: string } & Omit<Act, "fix">) {
  const t = useTranslations("view");
  const reason = useReason();
  if (a.status !== "needs_review") return null;
  const open = a.reviews.filter((r) => r.decision === null);
  return <div className="mt-2 space-y-2">{!admin || !open.length ? <Badge tone="warn"><TriangleAlert className="size-3.5" />{t("needs_review")}</Badge>
    : open.map((r) => <Notice key={r.id} tone="warn" compact title={what || undefined} action={<Decide busy={busy} on={(x) => decide(r.id, x)} />}>{reason(r.rule)}</Notice>)}</div>;
}

function Line({ a, name, ...act }: { a: Answer; name: string } & Act) {
  const t = useTranslations("view");
  const { fact } = useWords();
  const text = fact(a.slot, a.value, a.options);
  return (
    <div className="py-3 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1"><dt className="mr-auto text-muted">{name}</dt>
        <dd className="text-right font-semibold">{a.status === "rejected" ? <><s className="mr-2 font-normal text-muted">{text}</s><Badge tone="bad">{t("rejected")}</Badge></> : text || <Badge>{t(a.status as "unknown")}</Badge>}</dd><Fix a={a} fix={act.fix} label={name} /></div>
      {a.quote && a.quote !== text && <p className="mt-1 text-right text-sm text-muted" title={t("quote")}>“{a.quote}”</p>}
      <Doubt a={a} {...act} />
    </div>
  );
}

function Product({ name, rows, ...act }: { name: string; rows: Answer[] } & Act) {
  const t = useTranslations("view");
  const { value, unit } = useWords();
  const { n } = useFmt();
  const [variety, sell, buy] = ["variety", "selling", "purchase"].map((k) => rows.find((r) => r.slot.endsWith("." + k)));
  const mid = (a?: Answer) => (a?.status === "answered" && a.value?.minimum != null && a.value.maximum != null ? (a.value.minimum + a.value.maximum) / 2 : null);
  const [s, b] = [mid(sell), mid(buy)];
  const gap = s != null && b != null && sell?.value?.unit === buy?.value?.unit ? s - b : null;
  const show = (a?: Answer) => (!a ? "–" : (a.status !== "rejected" && value(a.value)) || t(a.status as "unknown"));
  return (
    <div className="rounded-2xl border border-line p-4">
      <div className="mb-3"><b className="text-lg">{name}</b><span className="block text-sm text-muted">{t("type")}: {show(variety)}{variety && <Fix a={variety} fix={act.fix} label={`${name}: ${t("type")}`} />}</span></div>
      <dl className="space-y-2 text-sm">
        {([["sell", sell], ["buy", buy]] as const).map(([k, a]) => <div key={k} className="flex flex-wrap items-baseline gap-x-2"><dt className="mr-auto flex items-center gap-2 text-muted"><i className="size-2.5 rounded-sm" style={{ background: `var(--series-${k === "sell" ? 1 : 2})` }} />{t(k)}</dt><dd className="text-right font-semibold" title={a?.quote ? `“${a.quote}”` : undefined}>{show(a)}</dd>{a && <Fix a={a} fix={act.fix} label={`${name}: ${t(k)}`} />}</div>)}
        {gap != null && <div className="flex items-baseline justify-between gap-3 border-t border-line pt-2"><dt className="text-muted">{t("margin")}</dt><dd className={`font-bold ${gap >= 0 ? "text-brand" : "text-red-700"}`}>৳{n(gap)}{sell?.value?.unit && ` / ${unit(sell.value.unit)}`}</dd></div>}
      </dl>
      {rows.map((a) => <Doubt key={a.slot} a={a} what={t(({ variety: "type", selling: "sell", purchase: "buy" } as const)[a.slot.split(".")[1] as "selling"])} {...act} />)}
    </div>
  );
}
