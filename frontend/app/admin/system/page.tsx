"use client";

import { Play, Workflow } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Table } from "@/components/admin";
import { useFmt } from "@/components/shell";
import { Badge, Notice, useLoad } from "@/components/ui";
import { call, type Run } from "@/lib/api";

export default function System() {
  const t = useTranslations("admin");
  const td = useTranslations("dash");
  const ta = useTranslations("app");
  const ts = useTranslations("steps");
  const { n, time } = useFmt();
  const runs = useLoad<Run[]>("/etl/runs");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const run = runs.data?.[0];

  async function trigger() {
    setBusy(true); setFailed(false);
    try { await call("/etl/trigger", {}); runs.reload(); } catch { setFailed(true); }
    setBusy(false);
  }
  return (
    <div className="grid items-start gap-5">
      <section className="card"><div className="mb-1 flex items-center gap-2"><h2 className="mr-auto flex items-center gap-2.5 text-lg font-bold"><Workflow className="size-5 text-brand" />{td("pipeline")}</h2>
        <button className="btn-ghost" disabled={busy} onClick={() => void trigger()}><Play className="size-4" />{td("run")}</button></div>
        <p className="mb-4 text-sm text-muted">{t("pipeSub")}</p>
        {failed && <Notice tone="error" compact className="mb-3">{ta("error")}</Notice>}
        {run && <><p className="mb-3 flex items-center gap-2 text-sm"><Badge tone={run.status === "success" ? "good" : run.status === "failed" ? "bad" : "warn"}>{td(run.status)}</Badge>{time(run.started_at)}</p>
          <Table head={[td("step"), td("rowsIn"), td("rowsOut"), td("flagged")]} rows={run.steps.map((s) => [ts(s.name as "extract"), n(s.rows_in), n(s.rows_out), n(s.review)])} /></>}</section>
    </div>
  );
}
