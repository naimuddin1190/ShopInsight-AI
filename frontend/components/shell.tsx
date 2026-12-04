"use client";

import { Languages, LayoutDashboard, ListChecks, LogOut, Mic, Store, type LucideIcon } from "lucide-react";
import { NextIntlClientProvider, useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useSyncExternalStore, type ReactNode } from "react";
import { Avatar } from "./avatar";
import { Gate } from "./gate";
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
  const bare = usePathname() === "/privacy"; // readable without signing in
  return <Gate>{!bare && <Header />}<main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-8">{children}</main>{!bare && <Footer />}</Gate>;
}

function Footer() {
  const t = useTranslations("app");
  return (
    <footer className="no-print border-t border-line/80 bg-white/60">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-5 text-sm text-muted sm:px-6">
        <span className="mr-auto"><b className="font-semibold text-ink">ShopInsight AI</b> · {t("tagline")}</span>
        <Link href="/privacy" className="hover:text-brand">{t("privacy")}</Link>
        <span>{t("footNote")}</span>
      </div>
    </footer>
  );
}

export function Logo({ light = false, compact = false }: { light?: boolean; compact?: boolean }) {
  const t = useTranslations("app");
  return (
    <div className="flex items-center gap-2 sm:gap-3">
      <div className={`grid ${compact ? "size-9 sm:size-11" : "size-11"} shrink-0 place-items-center rounded-2xl ${light ? "bg-white/10 text-white ring-1 ring-white/20" : "bg-brand text-white"}`}><Store className="size-5" /></div>
      <div className="leading-tight">
        <div className={`font-display font-bold ${compact ? "text-base sm:text-lg" : "text-lg"} ${light ? "text-white" : ""}`}>ShopInsight <span className={light ? "text-emerald-300" : "text-brand"}>AI</span></div>
        <div className={`text-xs leading-5 ${light ? "text-emerald-50/70" : "hidden text-muted sm:block"}`}>{t("tagline")}</div>
      </div>
    </div>
  );
}

export function LangSwitch({ className = "btn-ghost" }: { className?: string }) {
  const t = useTranslations("app");
  const locale = useLocale();
  return <button data-lang-switch onClick={() => setLocale(locale === "bn" ? "en" : "bn")} className={className}><Languages className="size-4" /><span className="max-[400px]:text-xs">{t("switch")}</span></button>;
}

export async function leave() {
  await fetch("/api/v1/auth/logout", { method: "POST" }).catch(() => {});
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
    <header className="no-print sticky top-0 z-30 border-b border-line bg-white/85 backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-2 px-4 py-3 sm:gap-3 sm:px-6">
        <Link href="/" className="mr-auto rounded-2xl"><Logo compact /></Link>
        <nav className="order-last flex w-full gap-1 rounded-2xl bg-canvas p-1 md:order-none md:w-auto">
          {links.map(([href, label, Icon]) => <Link key={href} href={href} aria-current={active(href) ? "page" : undefined} className={`flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-4 py-2 text-sm font-semibold transition md:flex-none ${active(href) ? "bg-white text-brand shadow-sm" : "text-muted hover:text-ink"}`}><Icon className="size-4" />{label}</Link>)}
        </nav>
        <LangSwitch className="btn-ghost max-sm:!px-2.5 max-sm:[&>span]:sr-only" />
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
