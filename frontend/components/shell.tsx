"use client";

import { ChartPie, ClipboardCheck, Ellipsis, Layers, LayoutDashboard, ListChecks, LogOut, MessagesSquare, Mic, Settings2, UserRound, Users, X, type LucideIcon } from "lucide-react";
import { NextIntlClientProvider, useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useId, useState, useSyncExternalStore, type ReactNode } from "react";
import { Avatar } from "./avatar";
import { Gate } from "./gate";
import { InstallButton, LogoMark } from "./install";
import { useSession } from "./session";
import { photoUrl } from "@/lib/api";
import bn from "@/locales/bn.json";
import en from "@/locales/en.json";

type Locale = "bn" | "en";
const listeners = new Set<() => void>();
const read = (): Locale => (localStorage.getItem("locale") === "en" ? "en" : "bn");
const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
const setLocale = (l: Locale) => { localStorage.setItem("locale", l); listeners.forEach((f) => f()); };

export function Shell({ children }: { children: ReactNode }) {
  const locale = useSyncExternalStore<Locale>(subscribe, read, () => "bn");
  useEffect(() => { document.documentElement.lang = locale; }, [locale]);
  return (
    <NextIntlClientProvider locale={locale} messages={locale === "en" ? en : bn} timeZone="Asia/Dhaka">
      <Frame>{children}</Frame>
    </NextIntlClientProvider>
  );
}

function Frame({ children }: { children: ReactNode }) {
  const path = usePathname();
  const bare = path === "/privacy"; // readable without signing in
  const params = useSearchParams();
  const live = path === "/interview" && params.has("id"); // the conversation needs the whole screen
  return <Gate>{!bare && <Header />}<main className="mx-auto w-full max-w-7xl flex-1 px-4 py-5 sm:px-6 sm:py-8">{children}</main>{!bare && <Footer roomy={!live} />}{!bare && !live && <BottomNav />}</Gate>;
}

function Footer({ roomy }: { roomy: boolean }) {
  const t = useTranslations("app");
  const ti = useTranslations("install");
  return (
    <footer className={`no-print border-t border-line/80 bg-white/70 ${roomy ? "pb-[calc(4.75rem+env(safe-area-inset-bottom))] lg:pb-0" : ""}`}>
      <div className="mx-auto grid max-w-7xl gap-5 px-4 py-6 sm:px-6 md:grid-cols-[1fr_auto] md:items-center">
        <div className="flex items-center gap-3"><LogoMark className="size-10 shrink-0" /><div className="text-sm leading-snug"><b className="font-display text-base text-ink">Interviewer<span className="text-brand">-Ai</span></b><span className="block text-muted">{t("tagline")}</span></div></div>
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-white p-3 sm:pl-4">
          <span className="mr-auto text-sm"><b className="block font-semibold">{ti("footTitle")}</b><span className="text-xs text-muted">{ti("footSub")}</span></span>
          <InstallButton className="btn !px-4 !py-2.5 text-sm" />
        </div>
        <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted md:col-span-2"><span>© {new Date().getFullYear()} Interviewer-Ai</span><Link href="/privacy" className="hover:text-brand">{t("privacy")}</Link><span>{t("footNote")}</span></div>
      </div>
    </footer>
  );
}

/** On phones and tablets the main places sit at the bottom, under the thumb, like an app. */
function BottomNav() {
  const t = useTranslations("app");
  const ta = useTranslations("admin");
  const path = usePathname();
  const { me } = useSession();
  const [more, setMore] = useState(false);
  useEffect(() => setMore(false), [path]); // eslint-disable-line react-hooks/set-state-in-effect -- close the menu after moving
  const admin = me.role === "admin";
  const items: [string, string, LucideIcon][] = admin
    ? [["/admin", ta("overview"), LayoutDashboard], ["/admin/topics", ta("topics"), Layers], ["/admin/interviews", ta("interviews"), MessagesSquare], ["/admin/users", ta("people"), Users]]
    : [["/", t("home"), ListChecks], ["/interview", t("start"), Mic], ["/profile", t("profileShort"), UserRound]];
  const here = (href: string) => (href === "/" ? path === "/" || path.startsWith("/interviews/") : href === "/admin" ? path === "/admin" : path.startsWith(href) || (href === "/admin/interviews" && path.startsWith("/interviews/")));
  const extra: [string, string, LucideIcon][] = [["/admin/analytics", ta("analytics"), ChartPie], ["/admin/review", ta("review"), ClipboardCheck], ["/admin/system", ta("system"), Settings2], ["/interview", t("start"), Mic], ["/profile", t("profile"), UserRound]];
  const cell = "flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-2xl px-1 py-1.5 text-[0.7rem] font-semibold leading-tight transition";
  return (
    <>
      {more && <div className="fixed inset-0 z-40 bg-night/40 backdrop-blur-[2px] lg:hidden" onClick={() => setMore(false)}>
        <div className="absolute inset-x-3 bottom-[calc(5rem+env(safe-area-inset-bottom))] rounded-3xl bg-white p-2 shadow-2xl" onClick={(e) => e.stopPropagation()}>
          {extra.map(([href, label, Icon]) => <Link key={href} href={href} aria-current={path === href ? "page" : undefined} className="flex items-center gap-3 rounded-2xl px-4 py-3.5 font-semibold aria-[current]:bg-brand-soft aria-[current]:text-brand"><Icon className="size-5 text-brand" />{label}</Link>)}
        </div></div>}
      <nav data-bottom-nav aria-label={t("menu")} className="no-print fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white/95 px-2 pb-[calc(0.4rem+env(safe-area-inset-bottom))] pt-1.5 shadow-[0_-8px_30px_-20px_rgb(16_32_29/0.4)] backdrop-blur lg:hidden">
        <div className="mx-auto flex max-w-xl gap-1">
          {items.map(([href, label, Icon]) => {
            const on = here(href);
            const main = !admin && href === "/interview";
            return <Link key={href} href={href} aria-current={on ? "page" : undefined} className={`${cell} ${on ? "text-brand" : "text-muted"}`}>
              <span className={`grid place-items-center rounded-full transition ${main ? "-mt-5 size-12 bg-brand text-white shadow-lg ring-4 ring-white" : `h-8 w-14 ${on ? "bg-brand-soft" : ""}`}`}><Icon className="size-5" /></span><span className="w-full truncate text-center">{label}</span></Link>;
          })}
          {admin && <button aria-expanded={more} onClick={() => setMore((x) => !x)} className={`${cell} ${more || extra.some(([h]) => h === path) ? "text-brand" : "text-muted"}`}><span className={`grid h-8 w-14 place-items-center rounded-full ${more ? "bg-brand-soft" : ""}`}>{more ? <X className="size-5" /> : <Ellipsis className="size-5" />}</span><span>{t("more")}</span></button>}
        </div>
      </nav>
    </>
  );
}

export function Logo({ light = false, compact = false }: { light?: boolean; compact?: boolean }) {
  const t = useTranslations("app");
  return (
    <div className="flex items-center gap-2 sm:gap-3">
      <LogoMark className={`${compact ? "size-10 sm:size-11" : "size-11"} shrink-0`} />
      <div className="leading-tight">
        <div className={`font-display font-bold ${compact ? "text-base sm:text-lg" : "text-lg"} ${light ? "text-white" : ""}`}>Interviewer<span className={light ? "text-emerald-300" : "text-brand"}>-Ai</span></div>
        <div className={`text-xs leading-5 ${light ? "text-emerald-50/70" : "hidden text-muted sm:block"}`}>{t("tagline")}</div>
      </div>
    </div>
  );
}

/** Bangladesh: a red disc, a little toward the hoist, on bottle green. */
function FlagBD() {
  return <svg viewBox="0 0 10 6" className="h-3.5 w-[1.4rem] shrink-0 rounded-[3px] shadow-[0_0_0_1px_rgb(0_0_0/0.08)]" aria-hidden="true"><rect width="10" height="6" fill="#006a4e" /><circle cx="4.5" cy="3" r="2" fill="#f42a41" /></svg>;
}

/** United Kingdom: the Union Flag. */
function FlagUK() {
  const id = useId();
  return (
    <svg viewBox="0 0 60 30" className="h-3.5 w-[1.4rem] shrink-0 overflow-hidden rounded-[3px] shadow-[0_0_0_1px_rgb(0_0_0/0.08)]" aria-hidden="true">
      <clipPath id={id}><path d="M30,15 h30 v15 z v15 h-30 z h-30 v-15 z v-15 h30 z" /></clipPath>
      <path d="M0,0 v30 h60 v-30 z" fill="#012169" />
      <path d="M0,0 L60,30 M60,0 L0,30" stroke="#fff" strokeWidth="6" />
      <path d="M0,0 L60,30 M60,0 L0,30" clipPath={`url(#${id})`} stroke="#C8102E" strokeWidth="4" />
      <path d="M30,0 v30 M0,15 h60" stroke="#fff" strokeWidth="10" />
      <path d="M30,0 v30 M0,15 h60" stroke="#C8102E" strokeWidth="6" />
    </svg>
  );
}

/** Bangla or English, each with its flag; the chosen one is lifted. */
export function LangSwitch({ dark = false, compact = false }: { dark?: boolean; compact?: boolean }) {
  const t = useTranslations("app");
  const locale = useLocale();
  const opts: ["bn" | "en", ReactNode, string][] = [["bn", <FlagBD key="bd" />, "বাংলা"], ["en", <FlagUK key="uk" />, "English"]];
  return (
    <div role="group" aria-label={t("language")} data-lang-switch className={`flex shrink-0 gap-0.5 rounded-xl p-1 ${dark ? "bg-white/10 ring-1 ring-white/15" : "bg-canvas ring-1 ring-line"}`}>
      {opts.map(([k, flag, name]) => {
        const on = locale === k;
        return <button key={k} data-ui-lang={k} aria-pressed={on} title={name} onClick={() => setLocale(k)}
          className={`flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-semibold transition ${on ? (dark ? "bg-white text-ink shadow-sm" : "bg-white text-ink shadow-sm") : dark ? "text-white/70 hover:text-white" : "text-muted hover:text-ink"}`}>
          {flag}<span className={compact ? "max-sm:sr-only" : ""}>{k === "bn" ? "বাং" : "EN"}</span></button>;
      })}
    </div>
  );
}

export async function leave() {
  await fetch("/api/v1/auth/logout", { method: "POST" }).catch(() => {});
  try { localStorage.removeItem("ia-signed-in"); } catch { /* private mode */ }
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  location.assign("/"); // a full load, so nothing of the previous person stays in memory
}

function Header() {
  const t = useTranslations("app");
  const path = usePathname();
  const { me } = useSession();
  const links: [string, string, LucideIcon][] = [me.role === "admin" ? ["/admin", t("admin"), LayoutDashboard] : ["/", t("home"), ListChecks], ["/interview", t("start"), Mic]];
  const active = (href: string) => (href === "/" ? path === "/" || path.startsWith("/interviews/") : href === "/admin" ? path.startsWith("/admin") || path.startsWith("/interviews/") : path === href);
  return (
    <header className="no-print sticky top-0 z-30 border-b border-line bg-white/85 pt-[env(safe-area-inset-top)] backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center gap-2 px-4 py-2.5 sm:gap-3 sm:px-6 sm:py-3">
        <Link href="/" className="mr-auto rounded-2xl"><Logo compact /></Link>
        <nav className="hidden gap-1 rounded-2xl bg-canvas p-1 lg:flex">
          {links.map(([href, label, Icon]) => <Link key={href} href={href} aria-current={active(href) ? "page" : undefined} className={`flex items-center justify-center gap-2 whitespace-nowrap rounded-xl px-4 py-2 text-sm font-semibold transition ${active(href) ? "bg-white text-brand shadow-sm" : "text-muted hover:text-ink"}`}><Icon className="size-4" />{label}</Link>)}
        </nav>
        <LangSwitch compact />
        {me.email && <Link href="/profile" aria-label={t("profile")} title={`${me.name} · ${me.email}`} aria-current={path === "/profile" ? "page" : undefined} className="rounded-full ring-2 ring-transparent transition hover:ring-brand aria-[current]:ring-brand"><Avatar src={photoUrl(me.photo)} name={me.name} /></Link>}
        <button data-logout className="btn-ghost max-sm:!px-2.5" aria-label={t("logout")} title={t("logout")} onClick={() => void leave()}><LogOut className="size-5" /><span className="hidden sm:inline">{t("logout")}</span></button>
      </div>
    </header>
  );
}

export function useFmt() {
  const locale = useLocale();
  const nf = new Intl.NumberFormat(locale === "bn" ? "bn-BD" : "en-BD", { maximumFractionDigits: 1 });
  const pf = new Intl.NumberFormat(locale === "bn" ? "bn-BD" : "en-BD", { style: "percent", maximumFractionDigits: 0 });
  const df = new Intl.DateTimeFormat(locale === "bn" ? "bn-BD" : "en-GB", { dateStyle: "medium", timeZone: "Asia/Dhaka" });
  const tf = new Intl.DateTimeFormat(locale === "bn" ? "bn-BD" : "en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Dhaka" });
  return { locale: locale as Locale, n: (x: number | null | undefined) => (x == null ? "–" : nf.format(x)), pct: (x: number | null) => (x == null ? "–" : pf.format(x)), date: (s: string) => df.format(new Date(s)), time: (s: string) => tf.format(new Date(s)) };
}
