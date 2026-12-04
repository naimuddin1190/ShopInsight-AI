"use client";

import { ClipboardCheck, FlaskConical, Layers, LayoutDashboard, MessagesSquare, Settings2, Users, type LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { SampleContext } from "@/components/admin";
import { AdminOnly } from "@/components/ui";

const TABS: [string, "overview" | "topics" | "interviews" | "people" | "review" | "system", LucideIcon][] = [
  ["/admin", "overview", LayoutDashboard], ["/admin/topics", "topics", Layers], ["/admin/interviews", "interviews", MessagesSquare],
  ["/admin/users", "people", Users], ["/admin/review", "review", ClipboardCheck], ["/admin/system", "system", Settings2],
];

export default function AdminLayout({ children }: { children: ReactNode }) {
  const t = useTranslations("admin");
  const td = useTranslations("dash");
  const path = usePathname();
  const [sample, setSample] = useState(false);
  const here = (href: string) => (href === "/admin" ? path === href : path.startsWith(href));
  const current = TABS.find(([href]) => here(href));
  return (
    <AdminOnly>
      <div className="lg:grid lg:grid-cols-[13.5rem_minmax(0,1fr)] lg:gap-8">
        {/* Phones and tablets use the bar at the bottom of the screen instead. */}
        <aside className="no-print hidden lg:block">
          <nav className="sticky top-24 flex flex-col gap-1">
            <p className="eyebrow mb-2 px-3">{t("title")}</p>
            {TABS.map(([href, k, Icon]) => (
              <Link key={href} href={href} aria-current={here(href) ? "page" : undefined}
                className={`flex items-center gap-2.5 whitespace-nowrap rounded-xl px-3 py-2.5 text-sm font-semibold transition ${here(href) ? "bg-white text-brand shadow-sm ring-1 ring-line" : "text-muted hover:bg-white/70 hover:text-ink"}`}>
                <Icon className="size-[1.1rem] shrink-0" />{t(k)}</Link>))}
            <label className="mt-4 flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-muted transition hover:bg-white/70"><input type="checkbox" className="size-4 accent-brand" checked={sample} onChange={(e) => setSample(e.target.checked)} />{td("sample")}</label>
          </nav>
        </aside>
        <div className="min-w-0 space-y-5">
          <div className="flex flex-wrap items-end gap-3">
            <div className="mr-auto"><p className="eyebrow">{t("title")}</p><h1 className="text-2xl font-bold sm:text-3xl">{current ? t(current[1]) : t("title")}</h1></div>
            <label className="btn-ghost no-print lg:hidden"><input type="checkbox" className="size-4 accent-brand" checked={sample} onChange={(e) => setSample(e.target.checked)} />{td("sample")}</label>
          </div>
          {sample && <div role="note" className="flex items-center gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 font-medium text-amber-950"><FlaskConical className="size-5 shrink-0" />{td("sampleBanner")}</div>}
          <SampleContext value={sample}>{children}</SampleContext>
        </div>
      </div>
    </AdminOnly>
  );
}
