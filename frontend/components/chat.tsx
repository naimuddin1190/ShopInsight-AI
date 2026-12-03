"use client";

import { useTranslations } from "next-intl";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { API, call, type Analytics, type Extraction, type Interview } from "@/lib/api";
import { useFmt } from "./shell";

type RecEvent = { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> };
type Rec = {
  lang: string; continuous: boolean; interimResults: boolean; start(): void; stop(): void; abort(): void;
  onresult: ((e: RecEvent) => void) | null; onerror: ((e: { error: string }) => void) | null; onend: (() => void) | null;
};
const recCtor = () => {
  const w = window as unknown as Record<string, (new () => Rec) | undefined>;
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
};

export function Chat({ initial, voice, aiConfigured, onNew }: { initial: Interview; voice: boolean; aiConfigured: boolean; onNew: () => void }) {
  const t = useTranslations("chat");
  const ta = useTranslations("app");
  const { n } = useFmt();
  const [iv, setIv] = useState(initial);
  const [text, setText] = useState("");
  const [draft, setDraft] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [sound, setSound] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [micLang, setMicLang] = useState(initial.reply_language === "en" ? "en-US" : "bn-BD");
  const rec = useRef<Rec | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const pending = useRef<{ id: string; key: string } | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const last = iv.messages.findLast((m) => m.role === "ai");
  const open = iv.status === "consent" || iv.status === "asking";

  const play = useCallback(async (mid: string, words: string) => {
    audio.current?.pause();
    window.speechSynthesis?.cancel();
    const a = new Audio(`${API}/interviews/${initial.id}/messages/${mid}/audio`);
    audio.current = a;
    try { await a.play(); } catch (e) {
      if ((e as Error).name === "AbortError") return;
      const want = /[ঀ-৿]/.test(words) ? "bn" : "en";
      const v = window.speechSynthesis?.getVoices().find((x) => x.lang.startsWith(want));
      if (v && audio.current === a) {
        const u = new SpeechSynthesisUtterance(words);
        u.voice = v; u.lang = v.lang;
        window.speechSynthesis.speak(u);
      } else setNotice(t("ttsFail"));
    }
  }, [initial.id, t]);

  const lastId = last?.id, lastText = last?.text;
  useEffect(() => {
    end.current?.scrollIntoView({ behavior: "smooth", block: "end" });
    if (sound && lastId && lastText) void play(lastId, lastText);
    return () => { audio.current?.pause(); window.speechSynthesis?.cancel(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastId]);
  useEffect(() => () => rec.current?.abort(), []);

  function mic() {
    if (listening) { rec.current?.stop(); return; }
    const C = recCtor();
    if (!C) { setNotice(t("micUnsupported")); return; }
    audio.current?.pause();
    window.speechSynthesis?.cancel();
    setNotice(null);
    const r = new C();
    rec.current = r;
    r.lang = micLang; r.continuous = true; r.interimResults = true;
    const base = text.trim();
    let heard = "", failed = false;
    r.onresult = (e) => {
      heard = Array.from(e.results).map((x) => x[0].transcript).join("").trim();
      setText([base, heard].filter(Boolean).join(" "));
    };
    r.onerror = (e) => {
      if (e.error === "aborted") return;
      failed = true;
      setNotice(t(e.error === "not-allowed" || e.error === "service-not-allowed" || e.error === "audio-capture" ? "micDenied" : e.error === "no-speech" ? "micEmpty" : "micNetwork"));
    };
    r.onend = () => {
      clearTimeout(cap);
      setListening(false);
      if (heard) { setDraft((d) => [d, heard].filter(Boolean).join(" ")); setNotice(t("review")); }
      else if (!failed) setNotice(t("micEmpty"));
    };
    const cap = setTimeout(() => r.stop(), 60_000);
    try { r.start(); setListening(true); } catch { clearTimeout(cap); setNotice(t("micNetwork")); }
  }

  async function send(status = "answered") {
    const words = status === "answered" ? text.trim() : "";
    if (busy || listening || (status === "answered" && !words)) return;
    const key = `${lastId}|${status}|${words}`;
    if (pending.current?.key !== key) pending.current = { id: crypto.randomUUID(), key };
    setBusy(true);
    try {
      const next = await call<Interview>(`/interviews/${iv.id}/turns`, {
        client_turn_id: pending.current.id, text: words, answer_status: status,
        stt_draft: status === "answered" ? draft : null, input_mode: status === "answered" && draft ? "voice" : "text",
      });
      pending.current = null;
      setIv(next); setText(""); setDraft(null);
      setNotice(next.ai_degraded ? t("degraded") : null);
    } catch { setNotice(ta("error")); } // text stays in the box; a resend reuses the turn id
    setBusy(false);
  }

  const { resolved, total } = iv.progress;
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      <div className="card !p-4">
        <div className="mb-2 flex flex-wrap items-center gap-2 text-sm">
          <b className="mr-auto">{iv.shop_name}</b>
          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs">{iv.allow_ai && aiConfigured ? t("ai") : t("rules")}</span>
          <button className="btn-ghost" aria-pressed={sound} onClick={() => { if (sound) { audio.current?.pause(); window.speechSynthesis?.cancel(); } setSound(!sound); }}>{sound ? `🔊 ${t("mute")}` : `🔇 ${t("unmute")}`}</button>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-brand transition-all" style={{ width: `${total ? (resolved / total) * 100 : 0}%` }} /></div>
        <div className="mt-1 text-xs text-muted">{t("progress", { done: n(resolved), total: n(total) })}</div>
      </div>

      <div className="space-y-3" aria-live="polite">
        {iv.messages.map((m) => (
          <div key={m.id} className={`flex ${m.role === "user" ? "justify-end" : ""}`}>
            <div className={`max-w-[85%] rounded-2xl px-4 py-3 text-lg ${m.role === "user" ? "bg-brand text-white" : "border border-line bg-white"}`}>
              {m.text || "—"}
              {m.role === "ai" && <button className="ml-2 text-sm text-brand" aria-label={t("play")} title={t("play")} onClick={() => play(m.id, m.text)}>▶</button>}
            </div>
          </div>
        ))}
        <div ref={end} className="scroll-mb-72" />
      </div>

      {notice && <div role="status" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{notice}</div>}

      {open ? (
        <div className="card sticky bottom-2 space-y-3 !p-4 shadow-lg">
          <div className="flex items-center gap-3">
            <button onClick={mic} disabled={!voice || busy} aria-label={listening ? t("stop") : t("mic")} className={`grid size-16 shrink-0 place-items-center rounded-full text-2xl text-white disabled:opacity-40 ${listening ? "animate-pulse bg-red-600" : "bg-brand"}`}>{listening ? "■" : "🎤"}</button>
            <div className="text-sm text-muted">
              <div>{!voice ? t("noVoice") : listening ? t("listening") : t("mic")}</div>
              {voice && <label>{t("micLang")}: <select className="rounded border border-line px-1" value={micLang} disabled={listening} onChange={(e) => setMicLang(e.target.value)}><option value="bn-BD">বাংলা</option><option value="en-US">English</option></select></label>}
            </div>
          </div>
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void send(); }}>
            <input className="field text-lg" maxLength={1000} value={text} placeholder={t("placeholder")} aria-label={t("placeholder")} readOnly={listening} onChange={(e) => setText(e.target.value)} />
            <button className="btn" disabled={busy || listening || !text.trim()}>{busy ? "…" : t("send")}</button>
          </form>
          {iv.status === "asking" && <div className="flex flex-wrap gap-2">
            {([["skipped", "skip"], ["unknown", "unknown"], ["not_applicable", "na"], ["refused", "refused"]] as const).map(([s, k]) => <button key={s} className="btn-ghost" disabled={busy || listening} onClick={() => send(s)}>{t(k)}</button>)}
          </div>}
        </div>
      ) : (
        <div className="card space-y-4">
          <h2 className="text-xl font-bold">{iv.status === "completed" ? t("done") : t("declined")}</h2>
          {iv.status === "completed" && <Extracted id={iv.id} />}
          <div className="flex flex-wrap gap-2"><button className="btn" onClick={onNew}>{t("again")}</button><Link href="/dashboard" className="btn-ghost !px-5 !py-3">{t("seeData")}</Link></div>
        </div>
      )}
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
    <div className="overflow-x-auto"><h3 className="mb-2 font-semibold">{t("extracted")}</h3>
      <table className="w-full text-sm"><tbody>{rows.map((e, i) => (
        <tr key={i} className="border-t border-line align-top"><td className="py-2 pr-3 text-muted">{name(e.slot)}</td><td className="py-2 pr-3 font-medium">{val(e)}</td><td className="py-2 pr-3 text-muted" title={t("quote")}>“{e.quote}”</td><td className="whitespace-nowrap py-2">{e.status === "accepted" ? `✓ ${t("accepted")}` : `⚠ ${t("needsReview")}`}</td></tr>
      ))}</tbody></table></div>
  );
}
