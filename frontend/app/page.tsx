"use client";

import { ArrowRight, AudioLines, History, LoaderCircle, Mic, Sparkles, UserCheck } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";
import { Chat } from "@/components/chat";
import { useFmt } from "@/components/shell";
import { call, type Interview, type Meta } from "@/lib/api";

type Session = { iv: Interview; voice: boolean };

export default function Page() {
  const t = useTranslations("start");
  const ta = useTranslations("app");
  const { locale, n } = useFmt();
  const [meta, setMeta] = useState<Meta | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [saved, setSaved] = useState<Session | null>(null);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState({ shop_name: "", district: "dhaka", language_mode: "auto", is_adult: false, allow_voice: false, allow_ai: false });

  const load = useCallback(async () => {
    try {
      setMeta(await call<Meta>("/meta"));
      setError(false);
      const raw = localStorage.getItem("interview");
      if (raw) {
        const { id, voice } = JSON.parse(raw);
        const iv = await call<Interview>(`/interviews/${id}`).catch(() => null);
        if (iv && ["consent", "asking"].includes(iv.status)) setSaved({ iv, voice });
      }
    } catch { setError(true); }
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(); }, [load]);

  async function go(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const iv = await call<Interview>("/interviews", { ...f, allow_ai: f.allow_ai && !!meta?.ai_configured });
      localStorage.setItem("interview", JSON.stringify({ id: iv.id, voice: f.allow_voice }));
      setSession({ iv, voice: f.allow_voice });
      setError(false);
    } catch { setError(true); }
    setBusy(false);
  }

  if (session) return <Chat key={session.iv.id} initial={session.iv} voice={session.voice} aiConfigured={!!meta?.ai_configured} liveModel={!!meta?.live} onNew={() => { localStorage.removeItem("interview"); setSession(null); setSaved(null); }} />;

  const check = (k: "is_adult" | "allow_voice" | "allow_ai", label: string, Icon: typeof Mic, disabled = false) => (
    <label className={`flex items-start gap-3 rounded-2xl border p-4 text-sm transition ${disabled ? "border-line opacity-60" : f[k] ? "border-brand bg-brand-soft/60" : "border-line hover:border-brand/40"}`}>
      <Icon className="mt-0.5 size-5 shrink-0 text-brand" /><span className="flex-1">{label}</span>
      <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-brand" checked={f[k] && !disabled} disabled={disabled} onChange={(e) => setF({ ...f, [k]: e.target.checked })} />
    </label>
  );

  return (
    <div className="grid overflow-hidden rounded-3xl border border-line bg-white shadow-[0_20px_60px_-30px_rgb(6_37_31/0.35)] lg:grid-cols-[5fr_6fr]">
      <section className="night flex flex-col justify-center p-6 text-white sm:p-10 lg:p-12">
        <div className="mb-6 flex h-12 items-center gap-1.5" aria-hidden>{[0.2, 0.5, 0, 0.35, 0.6, 0.1, 0.45].map((d, i) => <span key={i} className="h-full w-1.5 animate-bar rounded-full bg-emerald-300/90" style={{ animationDelay: `${d}s` }} />)}</div>
        <h1 className="text-3xl font-bold sm:text-4xl">{t("title")}</h1>
        <p className="mt-3 max-w-md text-emerald-50/85">{t("intro")}</p>
        <ol className="mt-8 hidden space-y-4 lg:block">{(["s1", "s2", "s3"] as const).map((k, i) => <li key={k} className="flex items-center gap-4"><span className="grid size-9 shrink-0 place-items-center rounded-full bg-white/10 font-bold text-emerald-300">{n(i + 1)}</span>{t(k)}</li>)}</ol>
      </section>
      <div className="p-5 sm:p-10 lg:p-12">
        {error && <div role="alert" className="mb-5 rounded-2xl bg-red-50 p-4 text-red-800">{ta("error")} <button className="underline" onClick={load}>{ta("retry")}</button></div>}
        {saved && <button className="mb-6 flex w-full items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-left text-amber-950 transition hover:bg-amber-100" onClick={() => setSession(saved)}><History className="size-5 shrink-0" /><span className="flex-1"><b>{saved.iv.shop_name}</b><span className="block text-sm">{t("resume")}</span></span><ArrowRight className="size-5" /></button>}
        <form onSubmit={go} className="space-y-5">
          <div className="grid gap-5 sm:grid-cols-2">
            <label className="block sm:col-span-2"><span className="mb-1.5 block font-semibold">{t("shop")}</span>
              <input className="field" required maxLength={120} placeholder={t("shopEg")} value={f.shop_name} onChange={(e) => setF({ ...f, shop_name: e.target.value })} />
              <span className="mt-1 block text-xs text-muted">{t("shopHint")}</span></label>
            <label className="block"><span className="mb-1.5 block font-semibold">{t("district")}</span>
              <select className="field" value={f.district} onChange={(e) => setF({ ...f, district: e.target.value })}>
                {meta?.districts.map((d) => <option key={d.key} value={d.key}>{d[locale]}</option>)}
              </select></label>
            <fieldset><legend className="mb-1.5 font-semibold">{t("language")}</legend>
              <div className="flex gap-1 rounded-2xl bg-canvas p-1">{(["auto", "bn", "en"] as const).map((l) => (
                <button type="button" key={l} aria-pressed={f.language_mode === l} onClick={() => setF({ ...f, language_mode: l })} className={`flex-1 rounded-xl px-2 py-2.5 text-sm transition ${f.language_mode === l ? "bg-white font-semibold text-brand shadow-sm" : "text-muted"}`}>{t(l)}</button>))}</div></fieldset>
          </div>
          <div className="space-y-3"><div className="font-semibold">{t("consents")}</div>
            {check("is_adult", t("adult"), UserCheck)}
            {check("allow_voice", t("voice"), Mic)}
            {check("allow_ai", meta && !meta.ai_configured ? t("aiOff") : t("ai"), Sparkles, !meta?.ai_configured)}</div>
          <button className="btn w-full !py-4 text-lg" disabled={busy || !meta || !f.is_adult || !f.shop_name.trim()}>{busy ? <LoaderCircle className="size-5 animate-spin" /> : f.allow_voice ? <AudioLines className="size-5" /> : <ArrowRight className="size-5" />}{f.allow_voice ? t("goVoice") : t("go")}</button>
        </form>
      </div>
    </div>
  );
}
