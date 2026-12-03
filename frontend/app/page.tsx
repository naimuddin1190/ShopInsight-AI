"use client";

import { useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";
import { Chat } from "@/components/chat";
import { useFmt } from "@/components/shell";
import { call, type Interview, type Meta } from "@/lib/api";

type Session = { iv: Interview; voice: boolean };

export default function Page() {
  const t = useTranslations("start");
  const ta = useTranslations("app");
  const { locale } = useFmt();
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

  if (session) return <Chat key={session.iv.id} initial={session.iv} voice={session.voice} aiConfigured={!!meta?.ai_configured} onNew={() => { localStorage.removeItem("interview"); setSession(null); setSaved(null); }} />;

  const check = (k: "is_adult" | "allow_voice" | "allow_ai", label: string, disabled = false) => (
    <label className={`flex gap-3 rounded-xl border border-line p-3 text-sm ${disabled ? "opacity-60" : ""}`}>
      <input type="checkbox" className="mt-1 size-5 shrink-0 accent-brand" checked={f[k] && !disabled} disabled={disabled} onChange={(e) => setF({ ...f, [k]: e.target.checked })} />
      <span>{label}</span>
    </label>
  );

  return (
    <div className="mx-auto max-w-xl">
      <h1 className="text-2xl font-bold">{t("title")}</h1>
      <p className="mb-5 text-muted">{t("intro")}</p>
      {error && <div role="alert" className="mb-4 rounded-xl bg-red-50 p-4 text-red-800">{ta("error")} <button className="underline" onClick={load}>{ta("retry")}</button></div>}
      {saved && <button className="btn-ghost mb-4 w-full" onClick={() => setSession(saved)}>{t("resume")}: {saved.iv.shop_name}</button>}
      <form onSubmit={go} className="card space-y-4">
        <label className="block"><span className="mb-1 block font-medium">{t("shop")}</span>
          <input className="field" required maxLength={120} value={f.shop_name} onChange={(e) => setF({ ...f, shop_name: e.target.value })} />
          <span className="text-xs text-muted">{t("shopHint")}</span></label>
        <label className="block"><span className="mb-1 block font-medium">{t("district")}</span>
          <select className="field" value={f.district} onChange={(e) => setF({ ...f, district: e.target.value })}>
            {meta?.districts.map((d) => <option key={d.key} value={d.key}>{d[locale]}</option>)}
          </select></label>
        <fieldset><legend className="mb-1 font-medium">{t("language")}</legend>
          <div className="grid grid-cols-3 gap-2">{(["auto", "bn", "en"] as const).map((l) => (
            <button type="button" key={l} aria-pressed={f.language_mode === l} onClick={() => setF({ ...f, language_mode: l })} className={`rounded-xl border px-2 py-3 text-sm ${f.language_mode === l ? "border-brand bg-brand-soft font-semibold text-brand" : "border-line"}`}>{t(l)}</button>))}</div></fieldset>
        {check("is_adult", t("adult"))}
        {check("allow_voice", t("voice"))}
        {check("allow_ai", meta && !meta.ai_configured ? t("aiOff") : t("ai"), !meta?.ai_configured)}
        <button className="btn w-full" disabled={busy || !meta || !f.is_adult || !f.shop_name.trim()}>{t("go")}</button>
      </form>
    </div>
  );
}
