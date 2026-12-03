"use client";

import { ChartColumn, Languages, LogOut, Mic, Store } from "lucide-react";
import { NextIntlClientProvider, useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useSyncExternalStore, type ReactNode } from "react";
import { Gate } from "./gate";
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
      <Gate><Header /><main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-8">{children}</main></Gate>
    </NextIntlClientProvider>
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

function Header() {
  const t = useTranslations("app");
  const path = usePathname();
  const link = (href: string, label: string, Icon: typeof Mic) => (
    <Link href={href} aria-current={path === href ? "page" : undefined} className={`flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition sm:flex-none ${path === href ? "bg-white text-brand shadow-sm" : "text-muted hover:text-ink"}`}><Icon className="size-4" />{label}</Link>
  );
  return (
    <header className="no-print sticky top-0 z-30 border-b border-line bg-white/85 backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-2 px-4 sm:gap-3 py-3 sm:px-6">
        <div className="mr-auto"><Logo compact /></div>
        <nav className="order-last flex w-full gap-1 rounded-2xl bg-canvas p-1 sm:order-none sm:w-auto">{link("/", t("interview"), Mic)}{link("/dashboard", t("dashboard"), ChartColumn)}</nav>
        <LangSwitch />
        <button className="btn-ghost !px-2 sm:!px-2.5" aria-label={t("logout")} title={t("logout")} onClick={() => { void fetch("/api/v1/auth/logout", { method: "POST" }).finally(() => window.dispatchEvent(new Event("login-required"))); }}><LogOut className="size-5" /></button>
      </div>
    </header>
  );
}

export function useFmt() {
  const locale = useLocale();
  const nf = new Intl.NumberFormat(locale === "bn" ? "bn-BD" : "en-BD", { maximumFractionDigits: 1 });
  const pf = new Intl.NumberFormat(locale === "bn" ? "bn-BD" : "en-BD", { style: "percent", maximumFractionDigits: 0 });
  const df = new Intl.DateTimeFormat(locale === "bn" ? "bn-BD" : "en-GB", { dateStyle: "medium", timeZone: "Asia/Dhaka" });
  return { locale: locale as Locale, n: (x: number | null | undefined) => (x == null ? "–" : nf.format(x)), pct: (x: number | null) => (x == null ? "–" : pf.format(x)), date: (s: string) => df.format(new Date(s)) };
}
