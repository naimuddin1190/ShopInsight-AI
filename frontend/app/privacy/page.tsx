"use client";

import { ArrowLeft } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { LangSwitch, Logo } from "@/components/shell";

export default function Privacy() {
  const t = useTranslations("privacy");
  const ta = useTranslations("app");
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex items-center justify-between gap-4"><Logo /><LangSwitch /></div>
      <article className="card space-y-5 sm:!p-10"><h1 className="text-3xl font-bold">{t("title")}</h1>
        {(["1", "2", "3", "4", "5"] as const).map((i) => <section key={i}><h2 className="mb-1 text-lg font-bold">{t(`h${i}`)}</h2><p className="text-muted">{t(`p${i}`)}</p></section>)}</article>
      <Link href="/" className="inline-flex items-center gap-2 font-medium text-brand"><ArrowLeft className="size-4" />{ta("back")}</Link>
    </div>
  );
}
