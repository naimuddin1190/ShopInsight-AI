"use client";

import { ArrowDown, ArrowLeft, ArrowUp, Check, Lock, LoaderCircle, Minus, Plus, Sparkles, Trash2, X } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useFmt } from "@/components/shell";
import { KIND_ICON } from "@/components/topic-report";
import { Loading, Notice } from "@/components/ui";
import { API, type Kind, type Question, type TopicFull } from "@/lib/api";

const KINDS: Kind[] = ["text", "choice", "multi", "yesno", "amount", "taka"];
type Form = { title_bn: string; title_en: string; intro_bn: string; intro_en: string; subject_bn: string; subject_en: string; is_default: boolean; questions: Question[] };
const EMPTY: Form = { title_bn: "", title_en: "", intro_bn: "", intro_en: "", subject_bn: "", subject_en: "", is_default: false, questions: [{ kind: "text", bn: "", en: "", options: [] }] };

/** Sends JSON and keeps the server's reason, which names the question that needs a fix. */
async function send<T>(path: string, body: unknown, wait = 45_000): Promise<{ ok: true; data: T } | { ok: false; status: number; detail: string }> {
  try {
    const r = await fetch(API + path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(wait) });
    const j = await r.json().catch(() => ({}));
    return r.ok ? { ok: true, data: j as T } : { ok: false, status: r.status, detail: typeof j.detail === "string" ? j.detail : "" };
  } catch { return { ok: false, status: 0, detail: "network" }; }
}

export default function Page() {
  const id = useSearchParams().get("id");
  const [loaded, setLoaded] = useState<{ topic: TopicFull | null } | null>(id ? null : { topic: null });
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!id) return;
    fetch(`${API}/topics/${encodeURIComponent(id)}`, { cache: "no-store" }).then(async (r) => { if (!r.ok) throw new Error(String(r.status)); setLoaded({ topic: await r.json() }); }).catch((e: Error) => setError(e.message));
  }, [id]);
  if (!loaded) return <Loading error={error} />;
  return <Editor key={id ?? "new"} topic={loaded.topic} />;
}

function Editor({ topic }: { topic: TopicFull | null }) {
  const t = useTranslations("editor");
  const tk = useTranslations("kind");
  const { n } = useFmt();
  const router = useRouter();
  const [f, setF] = useState<Form>(() => (topic ? { title_bn: topic.title_bn, title_en: topic.title_en, intro_bn: topic.intro_bn, intro_en: topic.intro_en, subject_bn: topic.subject_bn, subject_en: topic.subject_en, is_default: topic.is_default, questions: topic.items } : EMPTY));
  const [busy, setBusy] = useState<"save" | "draft" | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [ai, setAi] = useState({ open: !topic, title: topic?.title_bn || topic?.title_en || "", about: "", count: 8, note: null as string | null, ok: false, why: "" });
  const used = (topic?.interviews ?? 0) > 0;
  const lockedQ = new Set(used ? topic!.items.map((q) => q.key) : []);
  const lockedO = new Set(used ? topic!.items.flatMap((q) => q.options.map((o) => o.key)) : []);
  const set = (x: Partial<Form>) => setF((o) => ({ ...o, ...x }));
  const setQ = (i: number, x: Partial<Question>) => set({ questions: f.questions.map((q, j) => (j === i ? { ...q, ...x } : q)) });
  const move = (i: number, d: number) => { const qs = [...f.questions]; [qs[i], qs[i + d]] = [qs[i + d], qs[i]]; set({ questions: qs }); };

  function reason(status: number, detail: string) {
    const [code, at] = detail.split(":");
    const known = ["title_required", "intro_required", "question_empty", "options_needed", "options_repeat", "question_in_use", "kind_in_use", "option_in_use"];
    if (known.includes(code)) return t(`e_${code}` as "e_title_required", { n: at ? n(Number(at)) : "" });
    return status === 503 ? t("aiOff") : status === 0 ? t("network") : t("failed");
  }
  async function save() {
    setBusy("save"); setProblem(null);
    const body = { ...f, questions: f.questions.map((q) => ({ ...q, options: q.kind === "choice" || q.kind === "multi" ? q.options : [] })) };
    const r = topic ? await send<TopicFull>(`/topics/${topic.id}`, body) : await send<TopicFull>("/topics", body);
    setBusy(null);
    if (r.ok) router.push(`/admin?topic=${r.data.id}`);
    else setProblem(reason(r.status, r.detail));
  }
  // Questions the admin already wrote stay; the AI only adds new ones after them.
  const written = f.questions.filter((q) => q.bn.trim() || q.en.trim());
  const room = Math.max(0, 40 - written.length);
  const count = Math.min(ai.count, room);
  const [countText, setCountText] = useState("8"); // the box may be empty while the admin types a new number
  const setCount = (x: number) => { const c = Math.max(1, Math.min(20, Math.round(x) || 1)); setAi((a) => ({ ...a, count: c })); setCountText(String(c)); };
  async function draft() {
    setBusy("draft"); setAi((a) => ({ ...a, note: null, ok: false, why: "" }));
    const have = written.flatMap((q) => [q.bn, q.en]).map((x) => x.trim()).filter(Boolean).slice(0, 80);
    const r = await send<Omit<Form, "is_default"> & { dropped: number }>("/topic-draft", { title: ai.title, about: ai.about, count, have }, 150_000);
    setBusy(null);
    if (!r.ok) {
      const [, why = "", ...rest] = r.detail.startsWith("ai_unavailable:") ? r.detail.split(":") : [];
      const msg = { key: "aiKey", quota: "aiQuota", quota_day: "aiQuotaDay", checks: "aiChecks" }[why] as "aiKey" | undefined;
      const note = msg ? t(msg) : r.status === 503 || r.status === 0 ? t("aiBusy") : reason(r.status, r.detail);
      setAi((a) => ({ ...a, note, why: rest.join(":") })); return;
    }
    const d = r.data;
    setF((o) => ({ ...o, title_bn: o.title_bn || d.title_bn, title_en: o.title_en || d.title_en, intro_bn: o.intro_bn || d.intro_bn, intro_en: o.intro_en || d.intro_en,
      subject_bn: o.subject_bn || d.subject_bn, subject_en: o.subject_en || d.subject_en, questions: [...o.questions.filter((q) => q.bn.trim() || q.en.trim()), ...d.questions].slice(0, 40) }));
    const note = written.length ? t("added", { n: n(d.questions.length) }) : t("drafted");
    setAi((a) => ({ ...a, open: false, ok: true, note: d.questions.length < count ? `${note} ${t("fewer", { n: n(d.questions.length) })}` : note }));
  }
  const pair = (k: "title" | "intro" | "subject", long = false) => (
    <fieldset className="grid gap-3 md:grid-cols-2"><legend className="mb-1.5 font-semibold">{t(k)}<span className="ml-2 text-xs font-normal text-muted">{t(`${k}Hint`)}</span></legend>
      {(["bn", "en"] as const).map((l) => { const key = `${k}_${l}` as keyof Form; const Tag = long ? "textarea" : "input"; return (
        <label key={l} className="block"><span className="mb-1 block text-xs font-medium text-muted">{l === "bn" ? "বাংলা" : "English"}</span>
          <Tag className={`field ${long ? "min-h-20 resize-y" : ""}`} maxLength={k === "title" ? 120 : k === "intro" ? 300 : 60} value={f[key] as string} placeholder={t(`${k}Eg_${l}`)} onChange={(e) => set({ [key]: e.target.value } as Partial<Form>)} /></label>); })}
    </fieldset>);

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <Link href="/admin/topics" className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-brand"><ArrowLeft className="size-4" />{t("back")}</Link>

      <section className="night rounded-3xl p-5 text-white sm:p-7">
        <button className="flex w-full items-center gap-3 text-left" onClick={() => setAi((a) => ({ ...a, open: !a.open }))} aria-expanded={ai.open}>
          <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-white/10 ring-1 ring-white/20"><Sparkles className="size-5 text-amber-300" /></span>
          <span className="flex-1"><b className="block text-lg">{t("aiTitle")}</b><span className="text-sm text-emerald-50/80">{written.length ? t("aiSubMore") : t("aiSub")}</span></span></button>
        {ai.open && <form className="mt-5 grid gap-3" onSubmit={(e) => { e.preventDefault(); void draft(); }}>
          <input className="field !border-white/20 !bg-white/10 !text-white placeholder:!text-white/50" required minLength={3} maxLength={120} value={ai.title} placeholder={t("aiTopic")} onChange={(e) => setAi({ ...ai, title: e.target.value })} />
          <textarea className="field min-h-20 !border-white/20 !bg-white/10 !text-white placeholder:!text-white/50" maxLength={600} value={ai.about} placeholder={t("aiAbout")} onChange={(e) => setAi({ ...ai, about: e.target.value })} />
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 text-sm"><label htmlFor="ai-count">{t("aiCount")}</label>
              <span className="inline-flex items-center rounded-xl border border-white/20 bg-white/10">
                <button type="button" className="grid size-10 place-items-center rounded-l-xl hover:bg-white/10 disabled:opacity-40" aria-label={t("fewerQ")} disabled={ai.count <= 1} onClick={() => setCount(ai.count - 1)}><Minus className="size-4" /></button>
                <input id="ai-count" type="number" inputMode="numeric" min={1} max={20} className="w-14 bg-transparent py-2 text-center font-bold text-white [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none" value={countText} onChange={(e) => { const v = e.target.value.replace(/\D/g, "").slice(0, 2); setCountText(v); if (v) setAi((a) => ({ ...a, count: Math.max(1, Math.min(20, Number(v))) })); }} onFocus={(e) => e.target.select()} onBlur={() => setCount(Number(countText))} />
                <button type="button" className="grid size-10 place-items-center rounded-r-xl hover:bg-white/10 disabled:opacity-40" aria-label={t("moreQ")} disabled={ai.count >= 20} onClick={() => setCount(ai.count + 1)}><Plus className="size-4" /></button>
              </span><span className="text-xs text-emerald-50/70">{t("aiMax")}</span></div>
            <button className="btn !bg-none !bg-emerald-300 !text-night hover:!bg-emerald-200" disabled={busy !== null || ai.title.trim().length < 3 || room === 0}>{busy === "draft" ? <LoaderCircle className="size-4 animate-spin" /> : <Sparkles className="size-4" />}{busy === "draft" ? t("aiWorking") : written.length ? t("aiAdd", { n: n(count) }) : t("aiGo")}</button></div>
          {room === 0 && <p className="text-sm text-amber-200">{t("aiFull")}</p>}
          {room > 0 && ai.count > room && <p className="text-sm text-amber-200">{t("aiRoom", { n: n(room) })}</p>}
          <p className="text-xs text-emerald-50/70">{t("aiNote")}</p>
        </form>}
        {ai.note && <p role="status" className={`mt-3 text-sm ${ai.ok ? "text-emerald-200" : "text-amber-200"}`}>{ai.note}</p>}
        {ai.why && <p className="mt-1 text-xs text-white/50">{t("aiWhy")} {ai.why}</p>}
      </section>

      <section className="card space-y-5">
        <h2 className="text-lg font-bold">{t("about")}</h2>
        {pair("title")}{pair("intro", true)}{pair("subject")}
        <label className="flex items-start gap-3 rounded-2xl border border-line p-4"><input type="checkbox" className="mt-1 size-5 accent-brand" checked={f.is_default} onChange={(e) => set({ is_default: e.target.checked })} /><span><b className="block">{t("isDefault")}</b><span className="text-sm text-muted">{t("isDefaultSub")}</span></span></label>
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-end gap-2"><h2 className="mr-auto text-lg font-bold">{t("questions", { n: n(f.questions.length) })}</h2>{used && <p className="flex items-center gap-1.5 text-sm text-muted"><Lock className="size-4" />{t("lockedNote")}</p>}</div>
        {f.questions.map((q, i) => {
          const locked = lockedQ.has(q.key);
          const Icon = KIND_ICON[q.kind];
          return (
            <div key={q.key ?? `new-${i}`} className="card !p-4 sm:!p-5">
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <span className="grid size-8 place-items-center rounded-lg bg-brand-soft text-sm font-bold text-brand">{n(i + 1)}</span>
                <label className="flex items-center gap-2 rounded-xl border border-line px-3 py-1.5 text-sm"><Icon className="size-4 text-brand" /><span className="sr-only">{t("kind")}</span>
                  <select className="bg-transparent font-medium outline-none" value={q.kind} disabled={locked} onChange={(e) => { const kind = e.target.value as Kind; setQ(i, { kind, options: (kind === "choice" || kind === "multi") && q.options.length < 2 ? [{ bn: "", en: "" }, { bn: "", en: "" }] : q.options }); }}>{KINDS.map((k) => <option key={k} value={k}>{tk(k)}</option>)}</select></label>
                {locked && <Lock className="size-4 text-muted" aria-label={t("locked")} />}
                <span className="ml-auto flex gap-1">
                  <button className="btn-ghost !p-2" aria-label={t("up")} disabled={!i} onClick={() => move(i, -1)}><ArrowUp className="size-4" /></button>
                  <button className="btn-ghost !p-2" aria-label={t("down")} disabled={i === f.questions.length - 1} onClick={() => move(i, 1)}><ArrowDown className="size-4" /></button>
                  <button className="btn-ghost-danger !p-2" aria-label={t("remove")} disabled={locked || f.questions.length === 1} onClick={() => set({ questions: f.questions.filter((_, j) => j !== i) })}><Trash2 className="size-4" /></button></span>
              </div>
              <div className="grid gap-3 md:grid-cols-2">{(["bn", "en"] as const).map((l) => (
                <label key={l} className="block"><span className="mb-1 block text-xs font-medium text-muted">{l === "bn" ? "বাংলা" : "English"}</span>
                  <textarea className="field min-h-16 resize-y !py-2.5" rows={2} maxLength={300} value={q[l]} placeholder={t(`qEg_${l}`)} onChange={(e) => setQ(i, { [l]: e.target.value })} /></label>))}</div>
              {(q.kind === "choice" || q.kind === "multi") && <div className="mt-3 rounded-2xl bg-canvas p-3">
                <p className="mb-2 text-xs font-medium text-muted">{q.kind === "choice" ? t("optsOne") : t("optsMany")}</p>
                <ul className="space-y-2">{q.options.map((o, j) => (
                  <li key={o.key ?? `o-${j}`} className="flex items-center gap-2">
                    <span className="w-5 shrink-0 text-center text-xs text-muted tabular-nums">{n(j + 1)}</span>
                    {(["bn", "en"] as const).map((l) => <input key={l} className="field !py-2" maxLength={80} aria-label={`${t("option")} ${j + 1} ${l}`} placeholder={l === "bn" ? "বাংলা" : "English"} value={o[l]} onChange={(e) => setQ(i, { options: q.options.map((x, k) => (k === j ? { ...x, [l]: e.target.value } : x)) })} />)}
                    <button className="btn-ghost !p-2" aria-label={t("removeOption")} disabled={lockedO.has(o.key) || q.options.length <= 2} onClick={() => setQ(i, { options: q.options.filter((_, k) => k !== j) })}><X className="size-4" /></button>
                  </li>))}</ul>
                {q.options.length < 12 && <button className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-brand" onClick={() => setQ(i, { options: [...q.options, { bn: "", en: "" }] })}><Plus className="size-4" />{t("addOption")}</button>}
              </div>}
            </div>);
        })}
        {f.questions.length < 40 && <button className="flex w-full items-center justify-center gap-2 rounded-3xl border-2 border-dashed border-line py-4 font-semibold text-muted transition hover:border-brand hover:text-brand" onClick={() => set({ questions: [...f.questions, { kind: "text", bn: "", en: "", options: [] }] })}><Plus className="size-5" />{t("add")}</button>}
      </section>

      <div className="sticky bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-10 flex lg:bottom-3 flex-wrap items-center gap-3 rounded-3xl border border-line bg-white/95 p-3 shadow-lg backdrop-blur sm:p-4">
        {problem ? <Notice tone="error" compact className="mr-auto">{problem}</Notice> : <p className="mr-auto text-sm text-muted">{t("saveNote")}</p>}
        <Link className="btn-ghost" href="/admin/topics">{t("cancel")}</Link>
        <button className="btn" data-save disabled={busy !== null} onClick={() => void save()}>{busy === "save" ? <LoaderCircle className="size-4 animate-spin" /> : <Check className="size-4" />}{t("save")}</button>
      </div>
    </div>
  );
}
