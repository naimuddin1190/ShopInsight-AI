"use client";

import { ArrowLeft, AudioLines, ChartColumn, ChevronRight, LoaderCircle, LogIn, LockKeyhole, MapPinned, MessagesSquare, ShieldCheck } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { API, call, type Me, type Meta } from "@/lib/api";
import { ChatBanner } from "./chat-banner";
import { CountryMap } from "./country-map";
import { GoogleButton } from "./google";
import { InstallButton, LogoMark } from "./install";
import { PasswordField } from "./password";
import { SessionContext } from "./session";
import { Notice } from "./ui";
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

/** Was this browser signed in last time? Then, while the server answers, show "opening" instead of a login form. */
const HINT = "ia-signed-in";
const noop = () => () => {};
const remember = (on: boolean) => { try { if (on) localStorage.setItem(HINT, "1"); else localStorage.removeItem(HINT); } catch { /* private mode */ } };
const wasIn = () => { try { return localStorage.getItem(HINT) === "1"; } catch { return false; } };

export function Gate({ children }: { children: ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const [state, setState] = useState<State>({ kind: "loading" });
  const refresh = useCallback(() => probe().then((s) => { if (s.kind !== "down") remember(s.kind === "in"); setState(s); }), []);
  const returning = useSyncExternalStore(noop, wasIn, () => false);

  useEffect(() => {
    void refresh();
    const out = () => { remember(false); setState({ kind: "out" }); };
    window.addEventListener("login-required", out);
    return () => window.removeEventListener("login-required", out);
  }, [refresh]);

  if (path === "/privacy") return <>{children}</>;
  if (state.kind === "in" && path !== "/login") return <SessionContext value={{ me: state.me, meta: state.meta, google: state.google, refresh }}>{children}</SessionContext>;
  // A new visitor gets the login form at once; the server wakes up behind it while they type.
  const shown = state.kind === "in" ? "out" : state.kind === "loading" && !returning ? "out" : state.kind;
  return <Welcome state={shown} onRetry={() => { setState({ kind: "loading" }); void refresh(); }}
    onIn={async (to) => { if (to || path === "/login") router.replace(to ?? "/"); await refresh(); }} />;
}

function Welcome({ state, onRetry, onIn }: { state: "loading" | "out" | "down"; onRetry: () => void; onIn: (to?: string) => Promise<void> }) {
  const t = useTranslations("login");
  const tw = useTranslations("welcome");
  const ta = useTranslations("app");
  const locale = useLocale() === "en" ? "en" : "bn";
  return (
    <div className="flex min-h-dvh flex-1 flex-col bg-canvas">
      {/* Phones: the way in stays at the top while the picture and the map scroll by. */}
      <header className="sticky top-0 z-30 flex items-center gap-2 border-b border-white/10 bg-[#06251f]/95 px-4 py-2.5 text-white backdrop-blur lg:hidden">
        <span className="flex min-w-0 items-center gap-2"><LogoMark className="size-8 shrink-0" /><b className="truncate whitespace-nowrap font-display text-base">Interviewer<span className="text-emerald-300">-Ai</span></b></span>
        <span className="ml-auto"><LangSwitch dark compact /></span>
        <a href="#login" data-nav-login className="shrink-0 rounded-xl bg-emerald-400 px-3.5 py-2 text-sm font-bold text-night shadow-sm transition hover:bg-emerald-300">{t("navLogin")}</a>
      </header>
      <div className="grid lg:min-h-[44rem] lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <section className="night relative flex flex-col gap-8 overflow-hidden p-6 text-white sm:p-10 lg:p-14">
          <div className="hidden items-center justify-between gap-4 lg:flex"><Logo light /><LangSwitch dark /></div>
          <div className="max-w-xl">
            <h1 className="text-3xl font-bold sm:text-4xl lg:text-5xl">{t("hero")}</h1>
            <ul className="mt-6 flex flex-wrap gap-2 text-sm text-emerald-50/90">
              {([[AudioLines, "p1"], [ShieldCheck, "p2"], [ChartColumn, "p3"]] as const).map(([Icon, k]) => (
                <li key={k} className="flex items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 ring-1 ring-white/10"><Icon className="size-4 shrink-0 text-emerald-300" />{t(k)}</li>))}
            </ul>
            <div className="mt-6 lg:hidden">
              <a href="#login" className="flex w-full items-center justify-center gap-2 rounded-2xl bg-white px-5 py-3.5 font-bold text-brand shadow-lg shadow-black/20 transition hover:bg-emerald-50"><LogIn className="size-5" />{t("cta")}</a>
              <p className="mt-2 text-center text-xs text-emerald-50/75">{t("ctaNote")}</p>
            </div>
          </div>
          <ChatBanner className="max-w-xl" />
          <div className="mt-auto hidden flex-wrap items-center gap-4 lg:flex"><InstallButton className="btn-night" /><Link href="/privacy" className="text-sm text-emerald-50/70 underline-offset-4 hover:underline">{ta("privacy")}</Link></div>
        </section>
        <section id="login" className="grid scroll-mt-[57px] place-items-center bg-white p-6 sm:p-10">
          <div className="w-full max-w-sm">
            {state === "loading" ? <div role="status" className="text-center text-muted"><LoaderCircle className="mx-auto mb-3 size-8 animate-spin text-brand" />{t("opening")}</div>
              : state === "down" ? <Notice tone="error" title={ta("errorTitle")} action={<button className="btn !py-2 text-sm" onClick={onRetry}>{ta("retry")}</button>}>{ta("error")}</Notice>
              : <Login onIn={onIn} />}
          </div>
        </section>
      </div>
      <section className="night p-6 sm:p-10 lg:hidden">
        <div className="flex flex-wrap items-center gap-4"><InstallButton className="btn-night" /><Link href="/privacy" className="text-sm text-emerald-50/70 underline-offset-4 hover:underline">{ta("privacy")}</Link></div>
      </section>
      <section className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-8 sm:py-14">
        <div className="card p-6 sm:p-8">
          <div className="mb-6 flex items-start gap-4">
            <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-brand-soft text-brand"><MapPinned className="size-6" /></span>
            <div><h2 className="text-2xl font-bold">{tw("mapTitle")}</h2><p className="mt-1 text-sm text-muted">{tw("mapSub")}</p></div>
          </div>
          <CountryMap locale={locale} />
        </div>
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
  const [slow, setSlow] = useState(false);
  useEffect(() => { call<Config>("/auth/config").then(setCfg).catch(() => setCfg({ google_client_id: "", demo: false })); }, []);

  async function send(path: string, body: unknown, messages: Record<number, string>, to?: string) {
    setBusy(true); setError(null);
    const timer = setTimeout(() => setSlow(true), 4000);
    try {
      const r = await fetch(`${API}/auth/${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      if (r.ok) { setPassword(""); await onIn(to); } else setError(messages[r.status] ?? ta("error"));
    } catch { setError(ta("error")); }
    clearTimeout(timer); setSlow(false); setBusy(false);
  }

  const go = (v: typeof view) => { setView(v); setError(null); setPassword(""); };
  const Icon = admin ? LockKeyhole : MessagesSquare;
  return (
    <div className="w-full space-y-6">
      <div className="grid size-14 place-items-center rounded-2xl bg-brand-soft text-brand"><Icon className="size-6" /></div>
      <div><h2 className="text-3xl font-bold">{admin ? t("adminTitle") : view === "forgot" ? t("forgotTitle") : t("title")}</h2><p className="mt-1 text-muted">{admin ? t("adminSub") : view === "forgot" ? t("forgotSub") : t("sub")}</p></div>
      {error && <Notice tone="error" compact>{error}</Notice>}
      {admin ? (
        <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); void send("login", { password }, { 401: t("wrong"), 429: t("many"), 503: t("notSet") }); }}>
          <PasswordField label={t("password")} value={password} autoComplete="current-password" onChange={setPassword} />
          <button className="btn w-full" disabled={busy || !password}>{busy && <LoaderCircle className="size-5 animate-spin" />}{t("go")}</button>
          {busy && slow && <p role="status" className="text-sm text-muted">{t("slow")}</p>}
        </form>
      ) : busy ? <div role="status" className="flex items-center gap-3 text-sm text-muted"><LoaderCircle className="size-6 shrink-0 animate-spin text-brand" />{slow && t("slow")}</div>
        : !cfg ? <div aria-hidden className="h-11 max-w-xs animate-pulse rounded-full bg-canvas ring-1 ring-line" />
        : cfg.google_client_id ? <div className="space-y-4">
          <GoogleButton clientId={cfg.google_client_id} onBlocked={() => setError(t("googleBlocked"))} onToken={(credential) => void send("google", { credential }, { 401: t("googleFail"), 403: t("googleFail") }, view === "forgot" ? "/profile#password" : undefined)} />
          <p className="text-sm text-muted">{t("agree")} <Link href="/privacy" className="text-brand underline underline-offset-4">{ta("privacy")}</Link></p></div>
          : <Notice tone="info" compact>{t("googleOff")}</Notice>}
      {view === "start" && !busy && <>
        <div className="flex items-center gap-3 text-sm text-muted"><span className="h-px flex-1 bg-line" />{t("or")}<span className="h-px flex-1 bg-line" /></div>
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void send("password", { email, password }, { 401: t("wrongPair"), 403: t("adminGoogle"), 422: t("wrongPair"), 429: t("tooMany") }); }}>
          <label className="block"><span className="mb-1.5 block font-medium">{t("email")}</span><input className="field" type="email" autoComplete="username" required maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} /></label>
          <PasswordField label={t("pw")} value={password} autoComplete="current-password" onChange={setPassword} />
          <div className="flex items-center gap-4"><button className="btn flex-1" disabled={!email || !password}>{t("go")}</button><button type="button" className="text-sm text-brand underline-offset-4 hover:underline" onClick={() => go("forgot")}>{t("forgot")}</button></div>
        </form></>}
      {cfg?.demo && view === "start" && !busy && <div className="rounded-2xl border border-dashed border-line p-4"><p className="mb-3 text-xs text-muted">{t("demoNote")}</p><div className="flex gap-2">{(["user", "admin"] as const).map((role) => <button key={role} data-demo={role} className="btn-ghost flex-1" onClick={() => void send("demo", { role }, {}, "/")}>{t(`demo_${role}`)}</button>)}</div></div>}
      <button type="button" data-toggle={view === "start" ? "admin" : "user"} onClick={() => go(view === "start" ? "admin" : "start")}
        className="group flex w-full items-center gap-3 rounded-2xl border border-line bg-canvas px-4 py-3 text-left transition hover:-translate-y-0.5 hover:border-brand/40 hover:bg-brand-soft hover:shadow-md focus-visible:outline-2 focus-visible:outline-brand">
        <span className={`grid size-10 shrink-0 place-items-center rounded-xl ${view === "start" ? "bg-night text-emerald-300" : "bg-brand-soft text-brand"}`}>{view === "start" ? <LockKeyhole className="size-5" /> : <ArrowLeft className="size-5" />}</span>
        <span className="min-w-0 flex-1 leading-tight"><b className="block font-semibold">{view === "start" ? t("adminLink") : t("backUser")}</b><span className="text-xs text-muted">{view === "start" ? t("adminHint") : t("backHint")}</span></span>
        {view === "start" && <ChevronRight className="size-5 shrink-0 text-muted transition group-hover:translate-x-0.5 group-hover:text-brand" />}
      </button>
    </div>
  );
}
