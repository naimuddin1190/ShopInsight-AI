"use client";

import { AudioLines, ChartColumn, LoaderCircle, LockKeyhole, ShieldCheck } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState, type ReactNode } from "react";
import { API, call, type Meta } from "@/lib/api";
import { LangSwitch, Logo } from "./shell";

type State = "loading" | "in" | "out" | "down";
const probe = async (): Promise<State> => {
  try { await call<Meta>("/meta"); return "in"; } catch (e) { return (e as Error).message === "401" ? "out" : "down"; }
};

export function Gate({ children }: { children: ReactNode }) {
  const t = useTranslations("login");
  const ta = useTranslations("app");
  const [state, setState] = useState<State>("loading");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void probe().then(setState);
    const out = () => setState("out");
    window.addEventListener("login-required", out);
    return () => window.removeEventListener("login-required", out);
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await fetch(`${API}/auth/login`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ password }) });
      if (r.ok) { setPassword(""); setState(await probe()); }
      else setError(r.status === 401 ? t("wrong") : r.status === 429 ? t("many") : r.status === 503 ? t("notSet") : ta("error"));
    } catch { setError(ta("error")); }
    setBusy(false);
  }

  if (state === "in") return children;
  return (
    <div className="grid min-h-dvh flex-1 lg:grid-cols-2">
      <section className="night flex flex-col justify-between gap-8 p-6 text-white sm:p-10 lg:p-14">
        <div className="flex items-center justify-between gap-4"><Logo light /><LangSwitch className="btn-night" /></div>
        <div className="max-w-lg">
          <h1 className="text-3xl font-bold sm:text-4xl lg:text-5xl">{t("hero")}</h1>
          <ul className="mt-8 hidden space-y-4 text-emerald-50/85 sm:block">
            {([[AudioLines, "p1"], [ShieldCheck, "p2"], [ChartColumn, "p3"]] as const).map(([Icon, k]) => (
              <li key={k} className="flex items-center gap-4"><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white/10"><Icon className="size-5 text-emerald-300" /></span>{t(k)}</li>))}
          </ul>
        </div>
        <div />
      </section>
      <section className="grid place-items-center bg-white p-6 sm:p-10">
        {state === "loading" ? <div role="status" className="max-w-xs text-center text-muted"><LoaderCircle className="mx-auto mb-3 size-8 animate-spin text-brand" />{t("waking")}</div>
          : state === "down" ? <div role="alert" className="max-w-xs text-center"><p className="mb-4">{ta("error")}</p><button className="btn" onClick={() => { setState("loading"); void probe().then(setState); }}>{ta("retry")}</button></div>
          : <form onSubmit={submit} className="w-full max-w-sm space-y-5">
            <div className="grid size-14 place-items-center rounded-2xl bg-brand-soft text-brand"><LockKeyhole className="size-6" /></div>
            <div><h2 className="text-3xl font-bold">{t("title")}</h2><p className="mt-1 text-muted">{t("sub")}</p></div>
            <label className="block"><span className="mb-1.5 block font-medium">{t("password")}</span>
              <input className="field" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></label>
            {error && <p role="alert" className="rounded-xl bg-red-50 px-4 py-2.5 text-sm text-red-800">{error}</p>}
            <button className="btn w-full" disabled={busy || !password}>{busy && <LoaderCircle className="size-5 animate-spin" />}{t("go")}</button>
          </form>}
      </section>
    </div>
  );
}
