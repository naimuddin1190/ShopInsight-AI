"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { API, type Interview, type Msg } from "@/lib/api";

type RecEvent = { results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> };
type Rec = {
  lang: string; continuous: boolean; interimResults: boolean; start(): void; abort(): void;
  onresult: ((e: RecEvent) => void) | null; onerror: ((e: { error: string }) => void) | null; onend: (() => void) | null;
};
const recCtor = () => {
  const w = window as unknown as Record<string, (new () => Rec) | undefined>;
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
};

export type Phase = "speaking" | "listening" | "thinking" | "paused";
export type Spoken = { text: string; status: string };

const AFTER_FINAL = 1500; // ms of silence that ends an answer
const AFTER_INTERIM = 2300;
const NOTHING_HEARD = 12_000;
const LONGEST = 60_000;

/** Short spoken commands. Only a whole utterance counts, so normal answers are never swallowed. */
export function command(text: string): "repeat" | "pause" | "skipped" | "unknown" | "refused" | null {
  const t = text.normalize("NFC").toLowerCase().replace(/[।.,!?]/g, "").replace(/\s+/g, " ").trim().replace(/^(আমি|ami) /, "");
  if (/^(আবার বলুন|আবার বলেন|আরেকবার বলুন|আরেকবার বলেন|কী বললেন|কি বললেন|abar bolun|abar bolen|say again|repeat|repeat please)$/.test(t)) return "repeat";
  if (/^(থামুন|থামেন|একটু থামুন|একটু থামেন|thamun|pause|stop)$/.test(t)) return "pause";
  if (/^(বাদ দিন|বাদ দেন|এটা বাদ দিন|এটা বাদ দেন|পরের প্রশ্ন|bad din|skip|next question)$/.test(t)) return "skipped";
  if (/^(জানি না|জানিনা|ঠিক জানি না|ঠিক জানিনা|jani na|janina|i don't know|don't know)$/.test(t)) return "unknown";
  if (/^(বলতে চাই না|বলতে চাইনা|bolte chai na|prefer not to say)$/.test(t)) return "refused";
  return null;
}

/**
 * Hands-free turn taking: the AI speaks, the microphone opens by itself, a pause ends the answer,
 * the answer is sent, and the next question is spoken. The microphone is closed while the AI speaks
 * so it cannot hear itself. Every step bumps `gen`, so a late callback from an old step does nothing.
 */
export function useLive({ iv, enabled, live, lang, sound, send, onProblem }: {
  iv: Interview; enabled: boolean; live: boolean; lang: string; sound: boolean;
  send: (a: Spoken) => Promise<Interview | null>; onProblem: (key: string | null) => void;
}) {
  const [phase, setPhase] = useState<Phase>("paused");
  const [caption, setCaption] = useState("");
  const gen = useRef(0);
  const rec = useRef<Rec | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const quiet = useRef(0);
  const finish = useRef<(() => void) | null>(null);
  const now = useRef({ iv, live, lang, sound, send, onProblem });
  useEffect(() => { now.current = { iv, live, lang, sound, send, onProblem }; });

  const halt = useCallback(() => {
    gen.current += 1;
    Object.values(timers.current).forEach(clearTimeout);
    timers.current = {};
    finish.current = null;
    audio.current?.pause();
    window.speechSynthesis?.cancel();
    rec.current?.abort();
    rec.current = null;
    return gen.current;
  }, []);

  const pause = useCallback((problem?: string) => {
    halt();
    setCaption("");
    setPhase("paused");
    if (problem) now.current.onProblem(problem);
  }, [halt]);

  const lastAi = (x: Interview) => x.messages.findLast((m) => m.role === "ai");
  const isOpen = (x: Interview) => x.status === "consent" || x.status === "asking";

  /** Resolves when the words have been spoken, or cannot be. */
  const say = useCallback((m: Msg, g: number) => new Promise<"ok" | "blocked" | "fail">((resolve) => {
    const a = new Audio(`${API}/interviews/${now.current.iv.id}/messages/${m.id}/audio`);
    audio.current = a;
    const fallback = () => {
      if (gen.current !== g) return;
      clearTimeout(timers.current.load);
      a.pause();
      const want = /[ঀ-৿]/.test(m.text) ? "bn" : "en";
      const v = window.speechSynthesis?.getVoices().find((x) => x.lang.startsWith(want));
      if (!v) { resolve("fail"); return; }
      const u = new SpeechSynthesisUtterance(m.text);
      u.voice = v; u.lang = v.lang;
      u.onend = () => resolve("ok");
      u.onerror = () => resolve("fail");
      window.speechSynthesis.speak(u);
    };
    a.onplaying = () => clearTimeout(timers.current.load);
    a.onended = () => resolve("ok");
    a.onerror = fallback;
    timers.current.load = setTimeout(fallback, 20_000);
    a.play().catch((e: Error) => { if (e.name === "NotAllowedError") resolve("blocked"); else if (e.name !== "AbortError") fallback(); });
  }), []);

  const listenRef = useRef<() => void>(() => {});

  const speak = useCallback(async (x: Interview, only?: Msg) => {
    const g = halt();
    const m = only ?? lastAi(x);
    setCaption("");
    if (m && (now.current.sound || only)) {
      setPhase("speaking");
      const r = await say(m, g);
      if (gen.current !== g) return;
      if (r === "blocked") { pause(); return; }
      if (r === "fail") now.current.onProblem("ttsFail");
    }
    if (now.current.live && isOpen(x)) listenRef.current(); else setPhase("paused");
  }, [halt, pause, say]);

  const submit = useCallback(async (words: string) => {
    const g = halt();
    const text = words.slice(0, 1000);
    quiet.current = 0;
    setCaption(text);
    const c = command(text);
    if (c === "repeat") { void speak(now.current.iv); return; }
    if (c === "pause") { pause(); return; }
    setPhase("thinking");
    const next = await now.current.send({ text, status: c && now.current.iv.status === "asking" ? c : "answered" });
    if (gen.current !== g) return;
    if (next) void speak(next); else pause();
  }, [halt, pause, speak]);

  const listen = useCallback(() => {
    const C = recCtor();
    if (!C) { pause("micUnsupported"); return; }
    const g = halt();
    let base = "", current = "", fast = 0;
    const words = () => [base, current].filter(Boolean).join(" ").trim();
    const android = /android/i.test(navigator.userAgent); // continuous mode repeats words there
    const done = () => { if (gen.current === g && words()) void submit(words()); };
    finish.current = done;
    timers.current.quiet = setTimeout(() => {
      if (gen.current !== g) return;
      quiet.current += 1;
      if (quiet.current > 1) { quiet.current = 0; pause("micQuiet"); } else void speak(now.current.iv); // ask once more
    }, NOTHING_HEARD);
    timers.current.cap = setTimeout(done, LONGEST);

    const open = () => {
      if (gen.current !== g) return;
      const r = new C();
      const at = Date.now();
      rec.current = r;
      r.lang = now.current.lang; r.continuous = !android; r.interimResults = true;
      r.onresult = (e) => {
        if (gen.current !== g) return;
        const all = Array.from(e.results);
        current = all.map((x) => x[0].transcript).join("").trim();
        if (!words()) return;
        setCaption(words());
        clearTimeout(timers.current.quiet);
        clearTimeout(timers.current.silence);
        timers.current.silence = setTimeout(done, all[all.length - 1]?.isFinal ? AFTER_FINAL : AFTER_INTERIM);
      };
      r.onerror = (e) => {
        if (gen.current !== g) return;
        if (["not-allowed", "service-not-allowed", "audio-capture"].includes(e.error)) pause("micDenied");
        else if (["network", "language-not-supported"].includes(e.error)) pause("micNetwork");
      };
      r.onend = () => { // the browser closes the mic on its own; keep it open until the answer is complete
        if (gen.current !== g) return;
        base = words(); current = "";
        fast = Date.now() - at < 500 ? fast + 1 : 0;
        if (fast > 3) { pause("micNetwork"); return; }
        timers.current.reopen = setTimeout(open, 120);
      };
      try { r.start(); } catch { pause("micNetwork"); }
    };
    now.current.onProblem(null);
    setCaption("");
    setPhase("listening");
    open();
  }, [halt, pause, speak, submit]);
  useEffect(() => { listenRef.current = listen; }, [listen]);

  // First question; leaving the page or hiding the tab always closes the microphone.
  useEffect(() => {
    if (!enabled) return;
    const start = setTimeout(() => void speak(now.current.iv), 0);
    const hide = () => { if (document.hidden) pause(); };
    document.addEventListener("visibilitychange", hide);
    return () => { clearTimeout(start); document.removeEventListener("visibilitychange", hide); halt(); };
  }, [enabled, speak, pause, halt]);

  /** The big circle: interrupt, finish the answer now, or resume. */
  const tap = () => {
    if (phase === "speaking") { if (live) listen(); else pause(); }
    else if (phase === "listening") { if (finish.current && caption) finish.current(); else pause(); }
    else if (phase === "paused") { quiet.current = 0; void speak(iv); }
  };
  return { phase, caption, tap, pause, speak, listen, halt };
}
