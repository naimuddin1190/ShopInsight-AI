"use client";

import type { LiveServerMessage, Session } from "@google/genai";
import { useCallback, useEffect, useRef, useState } from "react";
import { call, type Interview } from "@/lib/api";
import type { Phase, Spoken } from "./live";

const IDLE = 90_000; // no speech from anyone: close the microphone
const b64 = (buf: ArrayBuffer) => { let s = ""; for (const x of new Uint8Array(buf)) s += String.fromCharCode(x); return btoa(s); };
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Two-way speech with Gemini Live. The microphone stays open, so the shopkeeper can interrupt.
 * Every answer goes through our own server, which alone decides the next question.
 */
export function useGemini({ iv, enabled, send, onProblem, onFail }: {
  iv: Interview; enabled: boolean;
  send: (a: Spoken & { spoken: string }) => Promise<Interview | null>;
  onProblem: (key: string | null) => void; onFail: () => void;
}) {
  const [phase, setPhase] = useState<Phase>("paused");
  const [caption, setCaption] = useState("");
  const [words, setWords] = useState(""); // what the AI is saying now
  const gen = useRef(0);
  const r = useRef<{ session?: Session; mic?: MediaStream; ctx?: AudioContext; sources: Set<AudioBufferSourceNode>; at: number; idle?: ReturnType<typeof setTimeout> }>({ sources: new Set(), at: 0 });
  const restart = useRef<() => Promise<void>>(async () => {});
  const muted = useRef(false); // the rest of an interrupted sentence
  const now = useRef({ iv, send, onProblem, onFail });
  useEffect(() => { now.current = { iv, send, onProblem, onFail }; });

  const quiet = useCallback(() => {
    r.current.sources.forEach((s) => { try { s.stop(); } catch { /* already ended */ } });
    r.current.sources.clear();
    r.current.at = 0;
  }, []);

  const halt = useCallback(() => {
    gen.current += 1;
    clearTimeout(r.current.idle);
    quiet();
    r.current.session?.close();
    r.current.mic?.getTracks().forEach((t) => t.stop());
    void r.current.ctx?.close().catch(() => {});
    r.current = { sources: new Set(), at: 0 };
    return gen.current;
  }, [quiet]);

  const pause = useCallback((problem?: string) => {
    halt();
    setPhase("paused"); setCaption(""); setWords("");
    if (problem) now.current.onProblem(problem);
  }, [halt]);

  const start = useCallback(async () => {
    const g = halt();
    const stale = () => gen.current !== g;
    const alive = () => { clearTimeout(r.current.idle); r.current.idle = setTimeout(() => { if (!stale()) pause("micQuiet"); }, IDLE); };
    let heard = "", spoken = "", heardAt = 0, closing = false, thinking = false, submitted = false, tail = false;
    muted.current = false;
    setPhase("thinking"); setCaption(""); setWords("");
    now.current.onProblem(null);

    let mic: MediaStream;
    try { mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
    catch { if (!stale()) pause("micDenied"); return; }
    if (stale()) { mic.getTracks().forEach((t) => t.stop()); return; }
    r.current.mic = mic;

    const listening = () => { if (!stale() && !thinking && !closing && !r.current.sources.size) setPhase("listening"); };
    const play = (data: string) => {
      const { ctx } = r.current;
      if (!ctx) return;
      const raw = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
      const pcm = new Int16Array(raw.buffer, 0, raw.length >> 1);
      const buf = ctx.createBuffer(1, pcm.length, 24000);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < pcm.length; i++) ch[i] = pcm[i] / 32768;
      const s = ctx.createBufferSource();
      s.buffer = buf; s.connect(ctx.destination);
      const at = Math.max(ctx.currentTime + 0.03, r.current.at);
      r.current.at = at + buf.duration;
      r.current.sources.add(s);
      s.onended = () => {
        r.current.sources.delete(s);
        if (stale() || r.current.sources.size) return;
        if (closing) setTimeout(() => { if (!stale() && !r.current.sources.size) pause(); }, 1500); else listening();
      };
      s.start(at);
      setPhase("speaking");
    };

    const answer = async (id: string, args: Record<string, unknown>) => {
      const reply = (response: Record<string, unknown>) => r.current.session?.sendToolResponse({ functionResponses: [{ id, name: "submit_answer", response }] });
      const hold = () => { thinking = false; reply({ error: "No new answer was heard. Do not submit again. Ask the current question again briefly, then wait for the shopkeeper." }); };
      if (thinking || (submitted && !spoken.trim())) { reply({ error: "This answer is already saved. Ask the question you were given, then wait." }); return; }
      thinking = true; setPhase("thinking");
      // The transcript can trail the model's decision by a moment.
      for (let i = 0; i < 25 && (!heard.trim() || Date.now() - heardAt < 400); i++) { await wait(100); if (stale()) return; }
      const text = heard.trim().slice(0, 1000); // only words the speech service heard, never the model's own retelling
      if (!text) { hold(); return; }
      const status = String(args.answer_status ?? "answered");
      const asked = spoken.trim();
      heard = "";
      const next = await now.current.send({ text, status: now.current.iv.status === "asking" ? status : "answered", spoken: asked });
      if (stale()) return;
      if (!next) { pause(); return; }
      thinking = false; submitted = true; spoken = ""; tail = true; setCaption(""); setWords("");
      closing = next.status !== "consent" && next.status !== "asking";
      const ask = next.messages.findLast((m) => m.role === "ai")?.text.replace(/^(আচ্ছা।|বুঝলাম।|জি, ধন্যবাদ।|ঠিক আছে।|Okay\.|I see\.|Got it, thank you\.|All right\.) /, "") ?? "";
      reply({ ask, done: closing });
    };

    const onmessage = (m: LiveServerMessage) => {
      if (stale()) return;
      alive();
      const c = m.serverContent;
      if (c?.interrupted || c?.turnComplete) muted.current = false;
      if (c?.interrupted) { quiet(); setPhase("listening"); }
      if (c?.inputTranscription?.text && !tail) { heard += c.inputTranscription.text; heardAt = Date.now(); setCaption(heard.trim()); }
      if (c?.modelTurn || c?.outputTranscription?.text) tail = false; // until the AI speaks, late pieces belong to the saved answer
      if (c?.outputTranscription?.text) { spoken += c.outputTranscription.text; setWords(spoken.trim()); }
      c?.modelTurn?.parts?.forEach((p) => { if (p.inlineData?.data && !muted.current) play(p.inlineData.data); });
      if (c?.turnComplete) listening();
      const f = m.toolCall?.functionCalls?.find((x) => x.name === "submit_answer");
      if (f) void answer(f.id ?? "", f.args ?? {});
      if (m.goAway && !thinking) void restart.current(); // a fresh session continues from the open question
    };

    try {
      const { token, model } = await call<{ token: string; model: string }>(`/interviews/${now.current.iv.id}/live-token`, {});
      const { GoogleGenAI } = await import("@google/genai");
      if (stale()) return;
      const ctx = new AudioContext();
      r.current.ctx = ctx;
      await ctx.resume();
      await ctx.audioWorklet.addModule("/pcm-worklet.js");
      const ai = new GoogleGenAI({ apiKey: token, httpOptions: { apiVersion: "v1beta" } });
      const session = await ai.live.connect({ model, callbacks: {
        onmessage,
        onerror: () => { if (!stale()) { pause(); now.current.onFail(); } },
        onclose: () => { if (!stale()) { if (closing) pause(); else { pause(); now.current.onFail(); } } },
      } });
      if (stale()) { session.close(); return; }
      r.current.session = session;
      const node = new AudioWorkletNode(ctx, "pcm");
      node.port.onmessage = (e) => { if (!stale() && !closing) session.sendRealtimeInput({ audio: { data: b64(e.data), mimeType: "audio/pcm;rate=16000" } }); };
      ctx.createMediaStreamSource(mic).connect(node);
      session.sendRealtimeInput({ text: "Begin now." });
      alive();
    } catch { if (!stale()) { pause(); now.current.onFail(); } }
  }, [halt, pause, quiet]);
  useEffect(() => { restart.current = start; }, [start]);

  useEffect(() => {
    if (!enabled) return;
    const t = setTimeout(() => void start(), 0);
    const hide = () => { if (document.hidden) pause(); };
    document.addEventListener("visibilitychange", hide);
    return () => { clearTimeout(t); document.removeEventListener("visibilitychange", hide); halt(); };
  }, [enabled, start, pause, halt]);

  const tap = () => {
    if (phase === "paused") void start();
    else if (phase === "speaking") { muted.current = true; quiet(); setPhase("listening"); }
    else pause();
  };
  return { phase, caption, words, tap, pause, start };
}
