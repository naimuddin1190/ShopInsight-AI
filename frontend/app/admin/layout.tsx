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
        <aside className="no-print">
          <nav className="-mx-4 mb-5 flex gap-1 overflow-x-auto border-b border-line px-4 lg:sticky lg:top-24 lg:mx-0 lg:mb-0 lg:flex-col lg:border-0 lg:px-0">
            <p className="eyebrow mb-2 hidden px-3 lg:block">{t("title")}</p>
            {TABS.map(([href, k, Icon]) => (
              <Link key={href} href={href} aria-current={here(href) ? "page" : undefined}
                className={`flex items-center gap-2.5 whitespace-nowrap border-b-2 px-3 py-3 text-sm font-semibold transition lg:rounded-xl lg:border-0 lg:py-2.5 ${here(href) ? "border-brand text-brand lg:bg-white lg:shadow-sm lg:ring-1 lg:ring-line" : "border-transparent text-muted hover:text-ink lg:hover:bg-white/70"}`}>
                <Icon className="size-[1.1rem] shrink-0" />{t(k)}</Link>))}
            <label className="mt-4 hidden items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-muted transition hover:bg-white/70 lg:flex"><input type="checkbox" className="size-4 accent-brand" checked={sample} onChange={(e) => setSample(e.target.checked)} />{td("sample")}</label>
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
