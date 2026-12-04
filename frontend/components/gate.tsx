"use client";

import { AudioLines, ChartColumn, LoaderCircle, LockKeyhole, ShieldCheck, Store } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { API, call, type Me, type Meta } from "@/lib/api";
import { GoogleButton } from "./google";
import { InstallButton } from "./install";
import { PasswordField } from "./password";
import { SessionContext } from "./session";
import { LangSwitch, Logo } from "./shell";

type State = { kind: "loading" | "out" | "down" } | { kind: "in"; me: Me; meta: Meta; google: string };
type Config = { google_client_id: string; demo: boolean };

const probe = async (): Promise<State> => {
  try {
    const me = await call<Me>("/auth/me");
    const [meta, cfg] = await Promise.all([call<Meta>("/meta"), call<Config>("/auth/config")]);
    return { kind: "in", me, meta, google: cfg.google_client_id };
  } catch (e) { return { kind: (e as Error).message === "401" ? "out" : "down" }; }
};

export function Gate({ children }: { children: ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const [state, setState] = useState<State>({ kind: "loading" });
  const refresh = useCallback(() => probe().then(setState), []);

  useEffect(() => {
    void refresh();
    const out = () => setState({ kind: "out" });
    window.addEventListener("login-required", out);
    return () => window.removeEventListener("login-required", out);
  }, [refresh]);

  if (path === "/privacy") return <>{children}</>;
  if (state.kind === "in" && path !== "/login") return <SessionContext value={{ me: state.me, meta: state.meta, google: state.google, refresh }}>{children}</SessionContext>;
  return <Welcome state={state.kind === "in" ? "out" : state.kind} onRetry={() => { setState({ kind: "loading" }); void refresh(); }}
    onIn={async (to) => { if (to || path === "/login") router.replace(to ?? "/"); await refresh(); }} />;
}

function Welcome({ state, onRetry, onIn }: { state: "loading" | "out" | "down"; onRetry: () => void; onIn: (to?: string) => Promise<void> }) {
  const t = useTranslations("login");
  const ta = useTranslations("app");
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
        <div className="flex flex-wrap items-center gap-4"><InstallButton className="btn-night" /><Link href="/privacy" className="text-sm text-emerald-50/70 underline-offset-4 hover:underline">{ta("privacy")}</Link></div>
      </section>
      <section className="grid place-items-center bg-white p-6 sm:p-10">
        {state === "loading" ? <div role="status" className="max-w-xs text-center text-muted"><LoaderCircle className="mx-auto mb-3 size-8 animate-spin text-brand" />{t("waking")}</div>
          : state === "down" ? <div role="alert" className="max-w-xs text-center"><p className="mb-4">{ta("error")}</p><button className="btn" onClick={onRetry}>{ta("retry")}</button></div>
          : <Login onIn={onIn} />}
      </section>
    </div>
  );
}

function Login({ onIn }: { onIn: (to?: string) => Promise<void> }) {
  const t = useTranslations("login");
  const ta = useTranslations("app");
  const [cfg, setCfg] = useState<Config | null>(null);
  const [view, setView] = useState<"start" | "admin" | "forgot">("start");
  const admin = view === "admin";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { call<Config>("/auth/config").then(setCfg).catch(() => setCfg({ google_client_id: "", demo: false })); }, []);

  async function send(path: string, body: unknown, messages: Record<number, string>, to?: string) {
    setBusy(true); setError(null);
    try {
      const r = await fetch(`${API}/auth/${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      if (r.ok) { setPassword(""); await onIn(to); } else setError(messages[r.status] ?? ta("error"));
    } catch { setError(ta("error")); }
    setBusy(false);
  }

  const go = (v: typeof view) => { setView(v); setError(null); setPassword(""); };
  const Icon = admin ? LockKeyhole : Store;
  return (
    <div className="w-full max-w-sm space-y-6">
      <div className="grid size-14 place-items-center rounded-2xl bg-brand-soft text-brand"><Icon className="size-6" /></div>
      <div><h2 className="text-3xl font-bold">{admin ? t("adminTitle") : view === "forgot" ? t("forgotTitle") : t("title")}</h2><p className="mt-1 text-muted">{admin ? t("adminSub") : view === "forgot" ? t("forgotSub") : t("sub")}</p></div>
      {error && <p role="alert" className="rounded-xl bg-red-50 px-4 py-2.5 text-sm text-red-800">{error}</p>}
      {admin ? (
        <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); void send("login", { password }, { 401: t("wrong"), 429: t("many"), 503: t("notSet") }); }}>
          <PasswordField label={t("password")} value={password} autoComplete="current-password" onChange={setPassword} />
          <button className="btn w-full" disabled={busy || !password}>{busy && <LoaderCircle className="size-5 animate-spin" />}{t("go")}</button>
        </form>
      ) : !cfg || busy ? <LoaderCircle className="size-6 animate-spin text-brand" />
        : cfg.google_client_id ? <div className="space-y-4">
          <GoogleButton clientId={cfg.google_client_id} onBlocked={() => setError(t("googleBlocked"))} onToken={(credential) => void send("google", { credential }, { 401: t("googleFail"), 403: t("googleFail") }, view === "forgot" ? "/profile#password" : undefined)} />
          <p className="text-sm text-muted">{t("agree")} <Link href="/privacy" className="text-brand underline underline-offset-4">{ta("privacy")}</Link></p></div>
          : <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-950">{t("googleOff")}</p>}
      {view === "start" && cfg && !busy && <>
        <div className="flex items-center gap-3 text-sm text-muted"><span className="h-px flex-1 bg-line" />{t("or")}<span className="h-px flex-1 bg-line" /></div>
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void send("password", { email, password }, { 401: t("wrongPair"), 403: t("adminGoogle"), 422: t("wrongPair"), 429: t("tooMany") }); }}>
          <label className="block"><span className="mb-1.5 block font-medium">{t("email")}</span><input className="field" type="email" autoComplete="username" required maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} /></label>
          <PasswordField label={t("pw")} value={password} autoComplete="current-password" onChange={setPassword} />
          <div className="flex items-center gap-4"><button className="btn flex-1" disabled={!email || !password}>{t("go")}</button><button type="button" className="text-sm text-brand underline-offset-4 hover:underline" onClick={() => go("forgot")}>{t("forgot")}</button></div>
        </form></>}
      {cfg?.demo && view === "start" && !busy && <div className="rounded-2xl border border-dashed border-line p-4"><p className="mb-3 text-xs text-muted">{t("demoNote")}</p><div className="flex gap-2">{(["user", "admin"] as const).map((role) => <button key={role} data-demo={role} className="btn-ghost flex-1" onClick={() => void send("demo", { role }, {}, "/")}>{t(`demo_${role}`)}</button>)}</div></div>}
      <button className="text-sm text-muted underline-offset-4 hover:underline" onClick={() => go(view === "start" ? "admin" : "start")}>{view === "start" ? t("adminLink") : t("userLink")}</button>
    </div>
  );
}
