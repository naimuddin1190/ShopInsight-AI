"use client";

import { ArrowRight, Check, CircleCheck, TriangleAlert, X } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useState } from "react";
import { useSample } from "@/components/admin";
import { useWords } from "@/components/answers";
import { useReason } from "@/components/interview-view";
import { useFmt } from "@/components/shell";
import { Loading, useLoad } from "@/components/ui";
import { call, type Review } from "@/lib/api";

export default function ReviewPage() {
  const t = useTranslations("admin");
  const td = useTranslations("dash");
  const tv = useTranslations("view");
  const ta = useTranslations("app");
  const { slot } = useWords();
  const { n } = useFmt();
  const reason = useReason();
  const { data, error, reload } = useLoad<Review[]>(`/review-items?include_sample=${useSample()}`);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  if (!data) return <Loading error={error} retry={reload} />;

  async function decide(id: string, decision: "accept" | "reject") {
    setBusy(true); setFailed(false);
    try { await call(`/review-items/${id}/decision`, { decision }); reload(); } catch { setFailed(true); }
    setBusy(false);
  }
  return (
    <div className="space-y-4">
      <p className="max-w-3xl text-muted">{t("reviewSub")}</p>
      {failed && <p role="alert" className="rounded-2xl bg-red-50 p-4 text-red-800">{ta("error")}</p>}
      {!data.length ? <div className="card grid place-items-center gap-3 py-14 text-muted"><CircleCheck className="size-10 text-brand" />{td("noReview")}</div>
        : <ul className="grid gap-4 lg:grid-cols-2">{data.map((r) => {
          const gap = r.rule === "purchase_above_selling" ? r.detail.split(" > ").map(Number) : null;
          return (
          <li key={r.id} className="card flex flex-col gap-4">
            <div className="flex items-start gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-amber-100 text-amber-900"><TriangleAlert className="size-5" /></span>
              <div className="min-w-0 flex-1"><b className="block">{reason(r.rule)}</b><span className="text-sm text-muted">{r.shop_name}{r.slot && ` · ${slot(r.slot)}`}{r.is_sample && ` · ${td("sampleTag")}`}</span></div></div>
            <blockquote className="rounded-2xl bg-canvas px-4 py-3">{gap ? t("gap", { buy: n(gap[0]), sell: n(gap[1]) }) : r.rule.startsWith("duplicate") ? t("dup") : <><span className="block text-xs text-muted">{t("said")}</span>“{r.detail}”</>}</blockquote>
            <div className="mt-auto flex flex-wrap items-center gap-2"><button className="btn-ghost" disabled={busy} onClick={() => void decide(r.id, "accept")}><Check className="size-4 text-brand" />{tv("approve")}</button><button className="btn-ghost" disabled={busy} onClick={() => void decide(r.id, "reject")}><X className="size-4 text-red-700" />{tv("reject")}</button>
              <Link href={`/interviews/${r.interview_id}`} className="ml-auto flex items-center gap-1 text-sm font-semibold text-brand">{t("open")}<ArrowRight className="size-4" /></Link></div>
          </li>); })}</ul>}
    </div>
  );
}
