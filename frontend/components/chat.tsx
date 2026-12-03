"use client";

import { AudioLines, ChartColumn, CircleCheck, Keyboard, LoaderCircle, Mic, Pause, Play, Plus, RotateCcw, Send, TriangleAlert, Volume2, VolumeX } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { call, type Analytics, type Extraction, type Interview } from "@/lib/api";
import { useGemini } from "./gemini";
import { useLive, type Phase, type Spoken } from "./live";
import { useFmt } from "./shell";

// The service sometimes transcribes a word in another script; show the planned text then.
const clean = (s?: string | null) => (s && /^[ঀ-৿।॥‌‍ -~“”‘’–—৳]+$/.test(s) ? s : "");
const HINT = { speaking: "hSpeaking", listening: "hListening", thinking: "hThinking", paused: "hPaused" } as const;

export function Chat({ initial, voice, aiConfigured, liveModel, onNew }: { initial: Interview; voice: boolean; aiConfigured: boolean; liveModel: boolean; onNew: () => void }) {
  const t = useTranslations("chat");
  const ta = useTranslations("app");
  const { n } = useFmt();
  const [iv, setIv] = useState(initial);
  const [text, setText] = useState("");
  const [gemini, setGemini] = useState(voice && liveModel && initial.allow_ai);
  const [typing, setTyping] = useState(!voice);
  const [busy, setBusy] = useState(false);
  const [sound, setSound] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [lang, setLang] = useState(initial.reply_language === "en" ? "en-US" : "bn-BD");
  const pending = useRef<{ id: string; key: string } | null>(null);
  const log = useRef<HTMLDivElement>(null);
  const last = iv.messages.findLast((m) => m.role === "ai");
  const open = iv.status === "consent" || iv.status === "asking";

  /** Saves one answer. A resend of the same answer reuses its turn id, so it is never stored twice. */
  async function post({ text: words, status }: Spoken, mode: "voice" | "text" | "live", spoken?: string): Promise<Interview | null> {
    const key = `${last?.id}|${status}|${words}`;
    if (pending.current?.key !== key) pending.current = { id: crypto.randomUUID(), key };
    setBusy(true);
    try {
      const next = await call<Interview>(`/interviews/${iv.id}/turns`, {
        client_turn_id: pending.current.id, text: words, answer_status: status,
        stt_draft: mode === "text" ? null : words, input_mode: mode, spoken: spoken || null,
      });
      pending.current = null;
      setIv(next); setText("");
      setNotice(next.ai_degraded && mode !== "live" ? t("degraded") : null);
      return next;
    } catch {
      setNotice(ta("error"));
      if (status === "answered" && words) { setText(words); setTyping(true); } // nothing is lost
      return null;
    } finally { setBusy(false); }
  }

  const classic = useLive({
    iv, enabled: !gemini, live: voice && !typing, lang, sound,
    send: (a) => post(a, "voice"),
    onProblem: (k) => setNotice(k && t(k as "micDenied")),
  });

  const talk = useGemini({
    iv, enabled: gemini,
    send: (a) => post(a, "live", a.spoken),
    onProblem: (k) => setNotice(k && t(k as "micDenied")),
    onFail: () => { setGemini(false); setNotice(t("liveFail")); }, // the fixed-question mode takes over
  });
  const live = gemini
    ? { phase: talk.phase, caption: talk.caption, tap: talk.tap, pause: talk.pause, listen: () => void talk.start(), speak: async () => { if (!typing) await talk.start(); } }
    : classic;

  async function sendTyped(status = "answered") {
    const words = status === "answered" ? text.trim() : "";
    if (busy || (status === "answered" && !words)) return;
    live.pause();
    const next = await post({ text: words, status }, "text");
    if (next && (!gemini || next.status === "asking" || next.status === "consent")) void live.speak(next);
  }

  useEffect(() => { window.scrollTo({ top: 0 }); }, []);
  useEffect(() => { log.current?.scrollTo({ top: log.current.scrollHeight, behavior: "smooth" }); }, [last?.id]);

  const { resolved, total } = iv.progress;
  const share = total ? (resolved / total) * 100 : 0;

  if (!open) return (
    <div className="mx-auto max-w-4xl space-y-5">
      <section className="night rounded-3xl p-8 text-center text-white sm:p-12">
        <CircleCheck className="mx-auto mb-4 size-14 text-emerald-300" />
        <h1 className="text-3xl font-bold">{iv.status === "completed" ? t("done") : t("declined")}</h1>
        <p className="mx-auto mt-2 max-w-xl text-emerald-50/85">{last?.text}</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3"><button className="btn-night !px-5 !py-3" onClick={onNew}><Plus className="size-5" />{t("again")}</button><Link href="/dashboard" className="btn-night !bg-white !px-5 !py-3 !text-brand"><ChartColumn className="size-5" />{t("seeData")}</Link></div>
      </section>
      {iv.status === "completed" && <section className="card"><Extracted id={iv.id} /></section>}
    </div>
  );

  return (
    <div className="grid gap-5 lg:h-[calc(100dvh-9rem)] lg:min-h-[640px] lg:grid-cols-[7fr_5fr]">
      <section className="night flex min-h-[580px] flex-col rounded-3xl p-5 text-white sm:p-8">
        <div className="flex flex-wrap items-center gap-2">
          <div className="mr-auto min-w-0"><div className="truncate font-display text-lg font-bold leading-snug">{iv.shop_name}</div><div className="text-xs text-emerald-50/70">{gemini ? t("geminiLive") : iv.allow_ai && aiConfigured ? t("ai") : t("rules")}</div></div>
          {voice && !gemini && <select className="btn-night [&>option]:text-ink" aria-label={t("micLang")} value={lang} onChange={(e) => { live.pause(); setLang(e.target.value); }}><option value="bn-BD">বাংলা</option><option value="en-US">English</option></select>}
          <button className="btn-night !px-3" hidden={gemini} aria-pressed={sound} aria-label={sound ? t("mute") : t("unmute")} title={sound ? t("mute") : t("unmute")} onClick={() => { if (sound && live.phase === "speaking") { if (voice && !typing) live.listen(); else live.pause(); } setSound(!sound); }}>{sound ? <Volume2 className="size-5" /> : <VolumeX className="size-5" />}</button>
        </div>

        <div className="flex flex-1 flex-col items-center justify-center gap-6 py-6 text-center">
          <p key={last?.id} className="max-w-xl animate-rise font-display text-xl font-semibold leading-relaxed sm:text-2xl">{(gemini && clean(talk.words)) || last?.text}</p>
          <Orb phase={live.phase} label={t(HINT[live.phase])} onTap={live.tap} disabled={busy || (!voice && live.phase !== "speaking" && live.phase !== "paused")} />
          <div aria-live="polite"><div data-phase={live.phase} className="text-lg font-semibold text-emerald-200">{typing && live.phase === "paused" ? t("type") : t(live.phase)}</div>
            <div className="text-sm text-emerald-50/70">{voice ? (typing && live.phase === "paused" ? "" : t(gemini && live.phase === "listening" ? "hLive" : HINT[live.phase])) : t("noVoice")}</div></div>
          <div className="grid min-h-16 w-full max-w-xl place-items-center">{live.caption && <div className="w-full animate-rise rounded-2xl bg-white/10 px-5 py-3 text-lg">{live.caption}</div>}</div>
        </div>

        {notice && <div role="status" className="mb-4 flex items-start gap-3 rounded-2xl bg-amber-100 px-4 py-3 text-sm text-amber-950"><TriangleAlert className="mt-0.5 size-5 shrink-0" />{notice}</div>}
        {typing && <form className="mb-4 flex gap-2" onSubmit={(e) => { e.preventDefault(); void sendTyped(); }}>
          <input className="field text-ink" autoFocus maxLength={1000} value={text} placeholder={t("placeholder")} aria-label={t("placeholder")} onChange={(e) => setText(e.target.value)} />
          <button className="btn shrink-0 !bg-emerald-400 !text-night" aria-label={t("send")} disabled={busy || !text.trim()}>{busy ? <LoaderCircle className="size-5 animate-spin" /> : <Send className="size-5" />}</button>
        </form>}
        <div className="flex flex-wrap justify-center gap-2">
          {voice && !typing && !gemini && live.phase === "listening" && live.caption && <button className="btn-night" onClick={live.listen}><RotateCcw className="size-4" />{t("redo")}</button>}
          {voice && !typing && live.phase !== "thinking" && <button className="btn-night" onClick={() => (live.phase === "paused" ? live.tap() : live.pause())}>{live.phase === "paused" ? <><Play className="size-4" />{t("resume")}</> : <><Pause className="size-4" />{t("pause")}</>}</button>}
          {voice && <button className="btn-night" disabled={busy} onClick={() => { setTyping(!typing); if (typing) live.listen(); else live.pause(); }}>{typing ? <><AudioLines className="size-4" />{t("closeType")}</> : <><Keyboard className="size-4" />{t("type")}</>}</button>}
          {iv.status === "asking" && <Quick disabled={busy} onPick={(k) => void sendTyped(k)} />}
        </div>
      </section>

      <section className="card flex min-h-0 flex-col !p-0">
        <div className="border-b border-line p-5">
          <div className="mb-2 flex items-baseline justify-between gap-3"><h2 className="font-bold">{t("transcript")}</h2><span className="text-sm text-muted">{t("progress", { done: n(resolved), total: n(total) })}</span></div>
          <div className="h-2 overflow-hidden rounded-full bg-canvas"><div className="h-full rounded-full bg-brand transition-all duration-500" style={{ width: `${share}%` }} /></div>
        </div>
        <div ref={log} data-log className="max-h-[28rem] flex-1 space-y-4 overflow-y-auto p-5 lg:max-h-none">
          {iv.messages.map((m) => (
            <div key={m.id} className={`flex animate-rise flex-col ${m.role === "user" ? "items-end" : "items-start"}`}>
              <span className="mb-1 px-1 text-xs text-muted">{m.role === "user" ? t("you") : "AI"}</span>
              <div className={`max-w-[88%] rounded-3xl px-4 py-2.5 ${m.role === "user" ? "rounded-tr-md bg-brand text-white" : "rounded-tl-md bg-canvas"}`}>{(m.role === "ai" && clean(m.stt_draft)) || m.text || "—"}</div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

function Quick({ disabled, onPick }: { disabled: boolean; onPick: (status: string) => void }) {
  const t = useTranslations("chat");
  return ([["skipped", "skip"], ["unknown", "unknown"], ["not_applicable", "na"], ["refused", "refused"]] as const).map(([s, k]) => <button key={s} className="btn-night !bg-transparent" disabled={disabled} onClick={() => onPick(s)}>{t(k)}</button>);
}

function Orb({ phase, label, onTap, disabled }: { phase: Phase; label: string; onTap: () => void; disabled: boolean }) {
  const active = phase === "speaking" || phase === "listening";
  const ring = phase === "listening" ? "bg-amber-300/40" : "bg-emerald-300/40";
  return (
    <div className="relative grid size-44 place-items-center">
      {active && [0, 0.8, 1.6].map((d) => <span key={d} className={`absolute size-32 animate-ring rounded-full ${ring}`} style={{ animationDelay: `${d}s` }} />)}
      <button data-orb aria-label={label} title={label} onClick={onTap} disabled={disabled} className={`relative grid size-36 place-items-center rounded-full shadow-2xl ring-1 ring-white/30 transition duration-300 hover:scale-105 disabled:hover:scale-100 ${phase === "listening" ? "bg-gradient-to-br from-amber-200 to-orange-500 text-orange-950" : phase === "paused" ? "bg-white/15 text-white" : "bg-gradient-to-br from-emerald-200 to-teal-500 text-teal-950"}`}>
        {phase === "speaking" ? <span className="flex h-14 items-center gap-1.5" aria-hidden>{[0, 0.25, 0.5, 0.15, 0.4].map((d, i) => <i key={i} className="h-full w-2 animate-bar rounded-full bg-current" style={{ animationDelay: `${d}s` }} />)}</span>
          : phase === "thinking" ? <LoaderCircle className="size-14 animate-spin" /> : phase === "listening" ? <Mic className="size-14" /> : <Play className="size-14" />}
      </button>
    </div>
  );
}

export function Extracted({ id }: { id: string }) {
  const t = useTranslations("chat");
  const ts = useTranslations("slot");
  const tu = useTranslations("unit");
  const { n, locale } = useFmt();
  const [rows, setRows] = useState<Extraction[]>([]);
  const [labels, setLabels] = useState<Analytics["labels"]>({});
  useEffect(() => {
    void Promise.all([call<Interview>(`/interviews/${id}`), call<Analytics>("/analytics")])
      .then(([d, a]) => { setRows(d.extractions ?? []); setLabels(a.labels); }).catch(() => {});
  }, [id]);
  const lab = (k: string) => labels[k]?.[locale] ?? k;
  const name = (s: string) => { const [p, k] = s.split("."); return k ? `${lab(p)}: ${ts(k as "selling")}` : ts(s as "shop_type"); };
  const val = ({ value: v }: Extraction) => {
    if (v.minimum != null) {
      const num = v.minimum === v.maximum ? n(v.minimum) : `${n(v.minimum)} – ${n(v.maximum)}`;
      return `${v.is_estimated ? ts("about") + " " : ""}${v.currency ? "৳" : ""}${num}${v.unit ? " / " + tu(v.unit as "kg") : ""}`;
    }
    if (v.items) return v.items.map(lab).join(", ");
    if (v.item) return lab(v.item);
    if (v.answer != null) return ts(v.answer ? "yes" : "no");
    return v.text ?? v.unparsed ?? "";
  };
  return (
    <div className="overflow-x-auto"><h3 className="mb-3 text-lg font-bold">{t("extracted")}</h3>
      <table className="w-full text-sm"><tbody>{rows.map((e, i) => (
        <tr key={i} className="border-t border-line align-top"><td className="py-2 pr-3 text-muted">{name(e.slot)}</td><td className="py-2 pr-3 font-medium">{val(e)}</td><td className="py-2 pr-3 text-muted" title={t("quote")}>“{e.quote}”</td><td className="whitespace-nowrap py-2"><span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${e.status === "accepted" ? "bg-brand-soft text-brand" : "bg-amber-100 text-amber-900"}`}>{e.status === "accepted" ? <><CircleCheck className="size-3.5" />{t("accepted")}</> : <><TriangleAlert className="size-3.5" />{t("needsReview")}</>}</span></td></tr>
      ))}</tbody></table></div>
  );
}
