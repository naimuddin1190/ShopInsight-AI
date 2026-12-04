"use client";

import { ArrowLeft, ArrowRight, AudioLines, Check, Keyboard, Layers, LoaderCircle, Mic, Pause, Sparkles, Store, UserCheck, Volume2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Chat } from "@/components/chat";
import { useSession } from "@/components/session";
import { useFmt } from "@/components/shell";
import { DistrictOptions } from "@/components/districts";
import { Loading, Notice, useLoad } from "@/components/ui";
import { call, pick, type Interview, type Mode, type Topic, type Voice } from "@/lib/api";

export default function Page() {
  const params = useSearchParams();
  const id = params.get("id");
  return id ? <Resume key={id} id={id} /> : <Topics want={params.get("topic")} />;
}

function Topics({ want }: { want: string | null }) {
  const t = useTranslations("wizard");
  const ta = useTranslations("app");
  const router = useRouter();
  const { data, error, reload } = useLoad<Topic[]>("/my/topics");
  if (!data) return <Loading error={error} retry={reload} />;
  if (!data.length) return <div className="card mx-auto max-w-xl py-12 text-center"><Layers className="mx-auto mb-3 size-10 text-brand" /><p className="mb-5">{t("noTopic")}</p><button className="btn" onClick={() => router.replace("/")}>{ta("home")}</button></div>;
  return <Wizard topics={data} first={data.find((x) => x.id === want)?.id ?? (data.length === 1 ? data[0].id : null)} />;
}

function Resume({ id }: { id: string }) {
  const { meta } = useSession();
  const { data, error, reload } = useLoad<Interview>(`/interviews/${encodeURIComponent(id)}`);
  return data ? <Chat initial={data} voice={data.mode === "voice"} aiConfigured={meta.ai_configured} liveModel={meta.live} /> : <Loading error={error} retry={reload} />;
}

type Lang = "bn" | "en" | "auto";
type Step = "topic" | "mode" | "lang" | "voice" | "shop" | "consent";

function Wizard({ topics, first }: { topics: Topic[]; first: string | null }) {
  const t = useTranslations("wizard");
  const ta = useTranslations("app");
  const { meta } = useSession();
  const { locale, n } = useFmt();
  const router = useRouter();
  const [step, setStep] = useState<Step>(first ? "mode" : "topic");
  const [f, setF] = useState({ topic_id: first, mode: null as Mode | null, voice: "female" as Voice, shop_name: "", district: "dhaka", language_mode: null as Lang | null, is_adult: false, allow_voice: false, allow_ai: false });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (x: Partial<typeof f>) => setF((old) => ({ ...old, ...x }));
  const pickable = topics.length > 1;
  const topic = topics.find((x) => x.id === f.topic_id) ?? topics[0];
  const shop = topic.builtin;
  const steps: Step[] = [...(pickable ? ["topic" as const] : []), ...(f.mode === "text" ? ["mode", "lang", "shop", "consent"] as const : ["mode", "lang", "voice", "shop", "consent"] as const)];
  const at = steps.indexOf(step);
  useEffect(() => { window.scrollTo({ top: 0 }); }, [step]);

  async function go() {
    setBusy(true); setError(null);
    try {
      const iv = await call<Interview>("/interviews", { ...f, allow_voice: f.mode === "voice" && f.allow_voice, allow_ai: f.allow_ai && meta.ai_configured });
      router.replace(`/interview?id=${iv.id}`); // a refresh now returns to the same interview
    } catch (e) { setError((e as Error).message === "429" ? t("limit") : ta("error")); setBusy(false); }
  }

  const titles = { topic: [t("topicTitle"), t("topicSub")], lang: [t("langTitle"), t("langSub")], mode: [t("modeTitle"), t("modeSub")], voice: [t("voiceTitle"), t("voicePick")], shop: shop ? [t("shopTitle"), t("shopSub")] : [t("whoTitle"), pick(topic, locale, "title_")], consent: [t("consentTitle"), t("consentSub")] } as const;
  const langs = (["bn", "en", "auto"] as const).filter((l) => (l === "auto" ? topic.languages.length === 2 : topic.languages.includes(l)));
  const ready = step === "voice" || (step === "shop" && !!f.shop_name.trim()) || (step === "consent" && f.is_adult && (f.mode === "text" || f.allow_voice));
  const check = (k: "is_adult" | "allow_voice" | "allow_ai", label: string, sub: string, Icon: typeof Mic, required: boolean, disabled = false) => (
    <label className={`flex items-start gap-3 rounded-2xl border p-4 transition sm:gap-4 sm:p-5 ${disabled ? "border-line opacity-60" : f[k] ? "border-brand bg-brand-soft/60" : "border-line hover:border-brand/40"}`}>
      <span className="hidden size-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand sm:grid"><Icon className="size-5" /></span>
      <span className="min-w-0 flex-1"><span className="flex flex-wrap items-center gap-x-2 gap-y-1"><b>{label}</b><span className={`rounded-full px-2 text-xs ${required ? "bg-amber-100 text-amber-900" : "bg-canvas text-muted"}`}>{required ? t("required") : t("optional")}</span></span>{sub && <span className="mt-1 block text-sm text-muted">{sub}</span>}</span>
      <input type="checkbox" className="mt-1 size-5 shrink-0 accent-brand" checked={f[k] && !disabled} disabled={disabled} onChange={(e) => set({ [k]: e.target.checked })} />
    </label>
  );

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-6 flex items-center gap-4">
        <div className="flex flex-1 gap-2" aria-hidden>{steps.map((s, i) => <span key={s} className={`h-1.5 flex-1 rounded-full transition ${i <= at ? "bg-brand" : "bg-line"}`} />)}</div>
        <span className="text-sm text-muted">{t("step", { i: n(at + 1), n: n(steps.length) })}</span>
      </div>
      <section key={step} className="card animate-rise !p-6 sm:!p-10">
        <h1 className="text-2xl font-bold sm:text-3xl">{titles[step][0]}</h1>
        <p className="mb-6 mt-1 text-muted">{titles[step][1]}</p>

        {step === "topic" && <div role="radiogroup" className="grid gap-3">{topics.map((x) => (
          <button key={x.id} role="radio" aria-checked={f.topic_id === x.id} data-topic={x.id} onClick={() => { set({ topic_id: x.id, language_mode: null }); setStep("mode"); }} className={`group flex items-start gap-4 rounded-3xl border-2 p-5 text-left transition hover:-translate-y-0.5 hover:border-brand hover:shadow-lg ${f.topic_id === x.id ? "border-brand bg-brand-soft/50" : "border-line"}`}>
            <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-brand-soft text-brand transition group-hover:bg-brand group-hover:text-white">{x.builtin ? <Store className="size-7" /> : <Layers className="size-7" />}</span>
            <span className="min-w-0 flex-1"><b className="block text-lg leading-snug">{pick(x, locale, "title_")}</b><span className="mt-0.5 block text-sm text-muted">{pick(x, locale, "intro_")}</span>
              {x.questions != null && <span className="mt-2 inline-block rounded-full bg-canvas px-2.5 py-0.5 text-xs text-muted">{t("qCount", { n: n(x.questions) })}</span>}</span>
            <ArrowRight className="mt-4 size-5 shrink-0 text-muted transition group-hover:translate-x-0.5 group-hover:text-brand" />
          </button>))}</div>}

        {step === "mode" && <div className="grid gap-4 sm:grid-cols-2">{([["voice", AudioLines], ["text", Keyboard]] as const).map(([m, Icon]) => (
          <button key={m} data-mode={m} onClick={() => { set({ mode: m }); setStep("lang"); }} className={`group flex flex-col items-start gap-4 rounded-3xl border-2 p-6 text-left transition hover:-translate-y-0.5 hover:border-brand hover:shadow-lg ${f.mode === m ? "border-brand bg-brand-soft/50" : "border-line"}`}>
            <span className="flex w-full items-start justify-between"><span className="grid size-16 place-items-center rounded-2xl bg-brand-soft text-brand transition group-hover:bg-brand group-hover:text-white"><Icon className="size-8" /></span>{m === "voice" && <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-900">{t("best")}</span>}</span>
            <span><b className="block text-xl">{t(m)}</b><span className="mt-1 block text-sm text-muted">{t(`${m}Sub`)}</span></span>
          </button>))}</div>}

        {step === "lang" && <div className={`grid gap-4 ${langs.length === 3 ? "sm:grid-cols-3" : langs.length === 2 ? "sm:grid-cols-2" : ""}`}>{([["bn", "অ"], ["en", "A"], ["auto", "অA"]] as const).filter(([l]) => langs.includes(l)).map(([l, sign]) => (
          <button key={l} data-lang={l} onClick={() => { set({ language_mode: l }); setStep(f.mode === "voice" ? "voice" : "shop"); }} className={`group flex flex-col items-start gap-4 rounded-3xl border-2 p-6 text-left transition hover:-translate-y-0.5 hover:border-brand hover:shadow-lg ${f.language_mode === l ? "border-brand bg-brand-soft/50" : "border-line"}`}>
            <span aria-hidden className="grid size-16 place-items-center rounded-2xl bg-brand-soft text-2xl font-bold text-brand transition group-hover:bg-brand group-hover:text-white">{sign}</span>
            <span><b className="block text-xl">{t(l)}</b><span className="mt-1 block text-sm text-muted">{t(`${l}Sub`)}</span></span>
          </button>))}</div>}

        {step === "voice" && <VoicePick value={f.voice} onPick={(voice) => set({ voice })} />}

        {step === "shop" && <form id="shop" className="space-y-5" onSubmit={(e) => { e.preventDefault(); if (ready) setStep("consent"); }}>
          <label className="block"><span className="mb-1.5 block font-semibold">{shop ? t("shop") : pick(topic, locale, "subject_") || t("who")}</span>
            <input className="field" autoFocus required maxLength={120} placeholder={shop ? t("shopEg") : t("whoEg")} value={f.shop_name} onChange={(e) => set({ shop_name: e.target.value })} />
            <span className="mt-1 block text-xs text-muted">{shop ? t("shopHint") : t("whoHint")}</span></label>
          <label className="block"><span className="mb-1.5 block font-semibold">{t("district")}</span>
            <select className="field" value={f.district} onChange={(e) => set({ district: e.target.value })}><DistrictOptions meta={meta} locale={locale} /></select></label></form>}

        {step === "consent" && <div className="space-y-3">
          {check("is_adult", t("adult"), "", UserCheck, true)}
          {f.mode === "voice" && check("allow_voice", t("cVoice"), t("cVoiceSub"), Mic, true)}
          {check("allow_ai", t("cAi"), meta.ai_configured ? t("cAiSub") + (f.mode === "voice" ? " " + t("cAiNeed") : "") : t("cAiOff"), Sparkles, false, !meta.ai_configured)}
        </div>}

        {error && <Notice tone="error" className="mt-5">{error}</Notice>}
        {step !== steps[0] && <div className="mt-8 flex gap-3">
          <button className="btn-ghost !px-4 sm:!px-5" onClick={() => setStep(steps[at - 1])}><ArrowLeft className="size-4" />{t("prev")}</button>
          {step === "consent"
            ? <button data-go className="btn flex-1 !py-4 text-lg" disabled={!ready || busy} onClick={() => void go()}>{busy ? <LoaderCircle className="size-5 animate-spin" /> : f.mode === "voice" ? <AudioLines className="size-5" /> : <Check className="size-5" />}{t("go")}</button>
            : step !== "lang" && step !== "topic" && <button data-next className="btn flex-1" disabled={!ready} onClick={() => setStep(steps[at + 1])}>{t("next")}<ArrowRight className="size-4" /></button>}
        </div>}
      </section>
    </div>
  );
}

function VoicePick({ value, onPick }: { value: Voice; onPick: (v: Voice) => void }) {
  const t = useTranslations("wizard");
  const [playing, setPlaying] = useState<Voice | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  useEffect(() => () => audio.current?.pause(), []);
  function play(v: Voice) {
    audio.current?.pause();
    if (playing === v) { setPlaying(null); return; }
    const a = new Audio(`/voice/${v}.wav`);
    audio.current = a;
    a.onended = a.onerror = () => setPlaying((p) => (p === v ? null : p));
    setPlaying(v);
    a.play().catch(() => setPlaying((p) => (p === v ? null : p)));
  }
  return (
    <div role="radiogroup" className="grid gap-4 sm:grid-cols-2">{(["female", "male"] as const).map((v) => (
      <div key={v} className={`rounded-3xl border-2 p-5 transition ${value === v ? "border-brand bg-brand-soft/50" : "border-line hover:border-brand/40"}`}>
        <button role="radio" aria-checked={value === v} data-voice={v} onClick={() => onPick(v)} className="flex w-full items-center gap-4 text-left">
          <span className={`grid size-14 shrink-0 place-items-center rounded-full text-white ${v === "female" ? "bg-gradient-to-br from-amber-300 to-orange-500" : "bg-gradient-to-br from-emerald-400 to-teal-700"}`}><AudioLines className="size-6" /></span>
          <span className="flex-1"><b className="block text-lg leading-snug">{t(v)}</b><span className="text-sm text-muted">{t(`${v}Sub`)}</span></span>
          <span className={`grid size-7 shrink-0 place-items-center rounded-full border-2 ${value === v ? "border-brand bg-brand text-white" : "border-line text-transparent"}`}><Check className="size-4" /></span>
        </button>
        <button className="btn-ghost mt-4 w-full" onClick={() => play(v)}>{playing === v ? <><Pause className="size-4" />{t("stop")}</> : <><Volume2 className="size-4" />{t("listen")}</>}</button>
      </div>))}</div>
  );
}
