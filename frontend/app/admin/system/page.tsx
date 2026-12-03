"use client";

import { Play, UserRound, Users, Workflow } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Table } from "@/components/admin";
import { useFmt } from "@/components/shell";
import { Badge, Loading, useLoad } from "@/components/ui";
import { call, type Account, type Run } from "@/lib/api";

export default function System() {
  const t = useTranslations("admin");
  const td = useTranslations("dash");
  const ta = useTranslations("app");
  const ts = useTranslations("steps");
  const { n, date, time } = useFmt();
  const users = useLoad<Account[]>("/users");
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
    <div className="grid items-start gap-5 lg:grid-cols-2">
      <section className="card"><h2 className="mb-4 flex items-center gap-2.5 text-lg font-bold"><Users className="size-5 text-brand" />{t("users")}</h2>
        {!users.data ? <Loading error={users.error} retry={users.reload} /> : !users.data.length ? <p className="text-muted">{t("noUsers")}</p>
          : <ul className="divide-y divide-line">{users.data.map((u) => <li key={u.id} className="flex items-center gap-3 py-3"><span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-soft text-brand"><UserRound className="size-5" /></span>
            <span className="min-w-0 flex-1"><b className="block truncate">{u.name}</b><span className="block truncate text-sm text-muted">{u.email}</span><span className="text-xs text-muted">{t("uLast", { d: date(u.last_login_at ?? u.created_at) })}</span></span><Badge tone={u.interviews ? "good" : "plain"}>{t("uCount", { n: n(u.interviews) })}</Badge></li>)}</ul>}</section>
      <section className="card"><div className="mb-1 flex items-center gap-2"><h2 className="mr-auto flex items-center gap-2.5 text-lg font-bold"><Workflow className="size-5 text-brand" />{td("pipeline")}</h2>
        <button className="btn-ghost" disabled={busy} onClick={() => void trigger()}><Play className="size-4" />{td("run")}</button></div>
        <p className="mb-4 text-sm text-muted">{t("pipeSub")}</p>
        {failed && <p role="alert" className="mb-3 rounded-2xl bg-red-50 p-3 text-sm text-red-800">{ta("error")}</p>}
        {run && <><p className="mb-3 flex items-center gap-2 text-sm"><Badge tone={run.status === "success" ? "good" : run.status === "failed" ? "bad" : "warn"}>{td(run.status)}</Badge>{time(run.started_at)}</p>
          <Table head={[td("step"), td("rowsIn"), td("rowsOut"), td("flagged")]} rows={run.steps.map((s) => [ts(s.name as "extract"), n(s.rows_in), n(s.rows_out), n(s.review)])} /></>}</section>
    </div>
  );
}
