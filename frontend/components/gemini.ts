"use client";

import type { LiveServerMessage, Session } from "@google/genai";
import { useCallback, useEffect, useRef, useState } from "react";
import { call, type Interview } from "@/lib/api";
import { command, type Phase, type Spoken } from "./live";

const SILENT = 6_000; // the AI owes words this long: remind it, then reconnect
const CONNECT = 20_000;
const TAIL = 1_500; // late pieces of a saved answer arrive within this
const IDLE = 90_000; // no speech from anyone: close the microphone
const b64 = (buf: ArrayBuffer) => { let s = ""; for (const x of new Uint8Array(buf)) s += String.fromCharCode(x); return btoa(s); };
const same = (s: string) => s.normalize("NFC").toLowerCase().replace(/[\s।.,!?]/g, "");
const stems = (s: string) => new Set((s.normalize("NFC").toLowerCase().match(/[a-z]+|[ঀ-৿]+/g) ?? []).filter((w) => w.length > 2).map((w) => w.slice(0, 4)));
/** Did it ask the planned question? The server uses the same measure. */
const onScript = (planned: string, said: string) => { const p = stems(planned), s = stems(said); return !p.size || [...p].filter((w) => s.has(w)).length / p.size >= 0.4; };
const STATUS = ["answered", "unknown", "skipped", "refused", "not_applicable"];
const bare = (s = "") => s.replace(/^(আচ্ছা।|বুঝলাম।|জি, ধন্যবাদ।|ঠিক আছে।|Okay\.|I see\.|Got it, thank you\.|All right\.) /, "");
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
  const r = useRef<{ session?: Session; mic?: MediaStream; ctx?: AudioContext; sources: Set<AudioBufferSourceNode>; at: number; idle?: ReturnType<typeof setTimeout>; watch?: ReturnType<typeof setInterval> }>({ sources: new Set(), at: 0 });
  const restart = useRef<() => Promise<void>>(async () => {});
  const again = useRef<number[]>([]); // when we had to reconnect by ourselves
  const latest = useRef<Interview | null>(null); // a saved answer can be newer than the last render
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
    clearInterval(r.current.watch);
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
    const iv0 = latest.current && latest.current.id === now.current.iv.id && latest.current.messages.length > now.current.iv.messages.length ? latest.current : now.current.iv;
    let heard = "", spoken = "", heardAt = 0, closing = false, thinking = false, leaving = false;
    let guide: Interview["guide"] = iv0.guide ?? null; // the kind and choices of the question being asked, for the voice
    let savedAt = 0, saved = "", ask = bare(iv0.messages.findLast((m) => m.role === "ai")?.text), spokeSince = true; // the last saved answer, and whether the AI has talked after it
    let owed = 0, reminded = false, opened = 0, spokeAt = 0, asleep = 0; // since when the AI owes us words
    let repeats = 0, before = "", after = ""; // what the AI said before and after the words it heard
    muted.current = false;
    setPhase("thinking"); setCaption(""); setWords("");
    now.current.onProblem(null);

    /** A fresh connection continues from the open question. Too many in a row: the fixed-question mode takes over. */
    const reconnect = () => {
      if (stale()) return;
      again.current = [...again.current.filter((t) => Date.now() - t < 120_000), Date.now()];
      if (again.current.length > 5) { again.current = []; pause(); now.current.onFail(); } else void restart.current();
    };
    const owe = () => { owed = Date.now(); reminded = false; };
    const watch = () => {
      if (stale()) return;
      const { ctx, session, sources } = r.current;
      if (ctx && ctx.state !== "running") { // the browser or a phone call holds the sound: a tap continues
        asleep ||= Date.now();
        if (Date.now() - asleep > 10_000) pause(); else void ctx.resume().catch(() => {});
        return;
      }
      asleep = 0;
      if (!opened) { if (Date.now() - owed > CONNECT) { pause(); now.current.onFail(); } return; }
      if (closing && owed && Date.now() - owed > 10_000) { pause(); return; } // no goodbye came: close the microphone
      if (thinking || closing || sources.size) return;
      const since = owed || (heard.trim() && heardAt > spokeAt ? heardAt : 0); // owed an answer to the tool, or a reaction to what was heard
      if (!since || Date.now() - since < SILENT) return;
      if (reminded) { reconnect(); return; }
      const unheard = !owed;
      reminded = true;
      owed = Date.now();
      try { session?.sendRealtimeInput({ text: unheard ? "If the shopkeeper has answered, call submit_answer now. If not, ask the current question again." : `Say the current question to the shopkeeper now${ask ? `: ${ask}` : "."}` }); } catch { reconnect(); }
    };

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

    /** Saves what was heard. Returns the open interview, or null when there is nothing to continue. */
    const save = async (text: string, status: string) => {
      const asked = (before || spoken).trim();
      heard = "";
      const next = await now.current.send({ text, status: now.current.iv.status === "asking" && STATUS.includes(status) ? status : "answered", spoken: asked });
      if (stale()) return null;
      if (!next) { pause(); return null; }
      latest.current = next;
      closing = next.status !== "consent" && next.status !== "asking";
      ask = bare(next.messages.findLast((m) => m.role === "ai")?.text);
      guide = next.guide ?? null;
      return next;
    };

    /** The AI talked on to something else without saving the answer. Our own transcript is saved, and a fresh connection asks the right question. */
    const rescue = async () => {
      const text = heard.trim().slice(0, 1000);
      thinking = true; quiet(); setPhase("thinking");
      if (!(await save(text, "answered"))) return;
      if (closing) pause(); else reconnect();
    };

    const answer = async (id: string, args: Record<string, unknown>) => {
      const reply = (response: Record<string, unknown>) => r.current.session?.sendToolResponse({ functionResponses: [{ id, name: "submit_answer", response }] });
      const hold = () => { thinking = false; listening(); reply({ error: "Nothing new was heard. If you have already asked the current question, say nothing and wait. If not, ask it now." }); };
      if (thinking) { reply({ error: "This answer is being saved. Say nothing and wait." }); return; }
      const repeated = savedAt && !spokeSince && (!heard.trim() || same(heard) === saved);
      if (repeated) { heard = ""; repeats += 1; if (repeats > 3) reconnect(); else reply({ error: `Duplicate call ignored, that answer is saved. Speak now: ${ask}` }); return; }
      owed = 0;
      thinking = true; setPhase("thinking");
      // The transcript can trail the model's decision by a moment.
      for (let i = 0; i < 25 && (!heard.trim() || Date.now() - heardAt < 400); i++) { await wait(100); if (stale()) return; }
      const text = heard.trim().slice(0, 1000); // only words the speech service heard, never the model's own retelling
      if (!text) { hold(); return; }
      const status = String(args.answer_status ?? "answered");
      if (!(await save(text, status))) return;
      thinking = false; savedAt = Date.now(); saved = same(text); heard = ""; spokeSince = false; spoken = ""; before = ""; after = ""; repeats = 0; setCaption(""); setWords("");
      if (leaving) { if (closing) pause(); else void restart.current(); return; }
      owe();
      reply({ ask, done: closing, ...(guide ?? {}) });
    };

    const onmessage = (m: LiveServerMessage) => {
      if (stale()) return;
      alive();
      const c = m.serverContent;
      if (c?.interrupted || c?.turnComplete) muted.current = false;
      if (c?.interrupted) { quiet(); setPhase("listening"); }
      if (c?.modelTurn || c?.outputTranscription?.text) { spokeSince = true; owed = 0; reminded = false; spokeAt = Date.now(); }
      // until the AI speaks, late pieces belong to the saved answer, but only for a moment: the next answer must never be lost
      if (c?.inputTranscription?.text && (spokeSince || Date.now() - savedAt > TAIL)) { heard += c.inputTranscription.text; heardAt = Date.now(); after = ""; if (!before) before = spoken; setCaption(heard.trim()); }
      if (c?.outputTranscription?.text) { spoken += c.outputTranscription.text; after += c.outputTranscription.text; setWords(spoken.trim()); }
      c?.modelTurn?.parts?.forEach((p) => { if (p.inlineData?.data && !muted.current) play(p.inlineData.data); });
      const f = m.toolCall?.functionCalls?.find((x) => x.name === "submit_answer");
      if (f) void answer(f.id ?? "", f.args ?? {});
      else if (c?.turnComplete && !c.interrupted && !thinking && !closing && heard.trim() && after.trim() && ask) {
        if (command(heard) === "repeat" || onScript(ask, after)) { heard = ""; before = ""; } // it only asked again
        else { void rescue(); return; }
      }
      if (c?.turnComplete) listening();
      if (m.goAway) { if (thinking) leaving = true; else void restart.current(); }
    };

    owed = Date.now();
    r.current.watch = setInterval(watch, 1000);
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
        onclose: () => { if (!stale()) { if (closing) pause(); else if (thinking) leaving = true; else if (Date.now() - opened > 20_000) reconnect(); else { pause(); now.current.onFail(); } } },
      } });
      if (stale()) { session.close(); return; }
      r.current.session = session;
      const node = new AudioWorkletNode(ctx, "pcm");
      node.port.onmessage = (e) => { if (!stale() && !closing) session.sendRealtimeInput({ audio: { data: b64(e.data), mimeType: "audio/pcm;rate=16000" } }); };
      ctx.createMediaStreamSource(mic).connect(node);
      opened = Date.now();
      owe();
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
