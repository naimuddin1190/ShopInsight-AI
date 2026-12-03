"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState, type ReactNode } from "react";
import { API, call, type Meta } from "@/lib/api";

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

  if (state === "loading") return <p role="status" className="text-center text-muted">{t("waking")}</p>;
  if (state === "down") return <p role="alert" className="text-center">{ta("error")} <button className="underline" onClick={() => { setState("loading"); void probe().then(setState); }}>{ta("retry")}</button></p>;
  if (state === "in") return children;
  return (
    <form onSubmit={submit} className="card mx-auto max-w-sm space-y-4">
      <h1 className="text-xl font-bold">{t("title")}</h1>
      <label className="block"><span className="mb-1 block font-medium">{t("password")}</span>
        <input className="field" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></label>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <button className="btn w-full" disabled={busy || !password}>{t("go")}</button>
    </form>
  );
}
