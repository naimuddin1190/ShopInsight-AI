"use client";

import { ClipboardCheck, FlaskConical, LayoutDashboard, MessagesSquare, Settings2, type LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { SampleContext } from "@/components/admin";
import { AdminOnly } from "@/components/ui";

const TABS: [string, "overview" | "interviews" | "review" | "system", LucideIcon][] = [
  ["/admin", "overview", LayoutDashboard], ["/admin/interviews", "interviews", MessagesSquare], ["/admin/review", "review", ClipboardCheck], ["/admin/system", "system", Settings2],
];

export default function AdminLayout({ children }: { children: ReactNode }) {
  const t = useTranslations("admin");
  const td = useTranslations("dash");
  const path = usePathname();
  const [sample, setSample] = useState(false);
  return (
    <AdminOnly>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="mr-auto text-2xl font-bold sm:text-3xl">{t("title")}</h1>
          <label className="btn-ghost no-print"><input type="checkbox" className="size-4 accent-brand" checked={sample} onChange={(e) => setSample(e.target.checked)} />{td("sample")}</label>
        </div>
        <nav className="no-print -mx-4 flex gap-1 overflow-x-auto border-b border-line px-4 sm:mx-0 sm:px-0">{TABS.map(([href, k, Icon]) => (
          <Link key={href} href={href} aria-current={path === href ? "page" : undefined} className={`-mb-px flex items-center gap-2 whitespace-nowrap border-b-2 px-3 py-3 text-sm font-semibold transition sm:px-4 ${path === href ? "border-brand text-brand" : "border-transparent text-muted hover:text-ink"}`}><Icon className="size-4" />{t(k)}</Link>))}</nav>
        {sample && <div role="note" className="flex items-center gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 font-medium text-amber-950"><FlaskConical className="size-5 shrink-0" />{td("sampleBanner")}</div>}
        <SampleContext value={sample}>{children}</SampleContext>
      </div>
    </AdminOnly>
  );
}
