"use client";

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
      <Header />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6"><Gate>{children}</Gate></main>
    </NextIntlClientProvider>
  );
}

function Header() {
  const t = useTranslations("app");
  const locale = useLocale();
  const path = usePathname();
  const link = (href: string, label: string) => (
    <Link href={href} className={`rounded-lg px-3 py-2 text-sm font-medium ${path === href ? "bg-brand-soft text-brand" : "text-muted hover:bg-slate-100"}`}>{label}</Link>
  );
  return (
    <header className="no-print border-b border-line bg-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
        <div className="mr-auto">
          <div className="text-lg font-bold leading-tight">ShopInsight <span className="text-brand">AI</span></div>
          <div className="text-xs text-muted">{t("tagline")}</div>
        </div>
        <nav className="flex gap-1">{link("/", t("interview"))}{link("/dashboard", t("dashboard"))}</nav>
        <button className="btn-ghost" onClick={() => { void fetch("/api/v1/auth/logout", { method: "POST" }).finally(() => window.dispatchEvent(new Event("login-required"))); }}>{t("logout")}</button>
        <button onClick={() => setLocale(locale === "bn" ? "en" : "bn")} className="btn-ghost">{t("switch")}</button>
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
