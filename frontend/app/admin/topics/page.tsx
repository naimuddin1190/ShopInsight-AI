"use client";

import { Archive, ArchiveRestore, BarChart3, Layers, Pencil, Plus, Star, Store, Trash2, Users } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useState } from "react";
import { AssignPeople } from "@/components/assign-people";
import { useFmt } from "@/components/shell";
import { Badge, Loading, Notice, useConfirm, useLoad } from "@/components/ui";
import { call, pick, type TopicFull } from "@/lib/api";

export default function Topics() {
  const t = useTranslations("topics");
  const ta = useTranslations("app");
  const { n, date, locale } = useFmt();
  const { data, error, reload } = useLoad<TopicFull[]>("/topics");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const { confirm, dialog } = useConfirm();
  if (!data) return <Loading error={error} retry={reload} />;

  async function act(path: string, body: unknown) {
    setBusy(true); setFailed(null);
    try { await call(path, body); reload(); } catch (e) { setFailed((e as Error).message === "409" ? t("inUse") : ta("error")); }
    setBusy(false);
  }
  return (
    <div className="space-y-5">
      {dialog}
      <div className="card flex flex-wrap items-center gap-4 !py-5">
        <span className="hidden size-12 shrink-0 place-items-center rounded-2xl bg-brand-soft text-brand sm:grid"><Layers className="size-6" /></span>
        <p className="mr-auto min-w-0 flex-1 basis-72 text-sm text-muted">{t("lead")}</p>
        <Link href="/admin/topics/edit" className="btn"><Plus className="size-4" />{t("new")}</Link>
      </div>
      {failed && <Notice tone="error" onClose={() => setFailed(null)}>{failed}</Notice>}
      <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{data.map((x) => (
        <li key={x.id} className={`card flex flex-col gap-4 ${x.archived ? "opacity-70" : ""}`}>
          <div className="flex items-start gap-3">
            <span className={`grid size-11 shrink-0 place-items-center rounded-2xl ${x.builtin ? "bg-amber-100 text-amber-800" : "bg-brand-soft text-brand"}`}>{x.builtin ? <Store className="size-5" /> : <Layers className="size-5" />}</span>
            <div className="min-w-0 flex-1"><h2 className="font-bold leading-snug">{pick(x, locale, "title_")}</h2><p className="line-clamp-2 text-sm text-muted">{pick(x, locale, "intro_")}</p></div>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {x.builtin && <Badge tone="warn">{t("builtin")}</Badge>}
            {x.is_default && <Badge tone="good"><Star className="size-3.5" />{t("default")}</Badge>}
            {x.archived && <Badge>{t("archived")}</Badge>}
            <Badge>{x.builtin ? t("bank") : t("qCount", { n: n(x.items.length) })}</Badge>
            <Badge>{x.languages.map((l) => (l === "bn" ? "বাংলা" : "English")).join(" · ")}</Badge>
          </div>
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-2xl bg-canvas px-3 py-2"><dt className="text-muted">{t("interviews")}</dt><dd className="text-lg font-bold tabular-nums">{n(x.interviews)}</dd></div>
            <div className="rounded-2xl bg-canvas px-3 py-2"><dt className="flex items-center gap-1 text-muted"><Users className="size-3.5" />{t("people")}</dt><dd className="text-lg font-bold tabular-nums">{x.is_default && !x.people ? t("everyone") : n(x.people ?? 0)}</dd></div>
          </dl>
          <p className="text-xs text-muted">{t("updated", { d: date(x.updated_at) })}</p>
          <div className="mt-auto flex flex-wrap gap-2 border-t border-line pt-4">
            {!x.archived && <AssignPeople topic={x.id} title={pick(x, locale, "title_")} onDone={reload} className="btn" />}
            <Link className="btn-ghost" href={x.builtin ? "/admin" : `/admin?topic=${x.id}`}><BarChart3 className="size-4" />{t("report")}</Link>
            {!x.builtin && <Link className="btn-ghost" href={`/admin/topics/edit?id=${x.id}`}><Pencil className="size-4" />{t("edit")}</Link>}
            {!x.archived && <button className="btn-ghost" disabled={busy} aria-pressed={x.is_default} onClick={() => void act(`/topics/${x.id}/flags`, { is_default: !x.is_default })}><Star className={`size-4 ${x.is_default ? "fill-amber-400 text-amber-500" : ""}`} />{x.is_default ? t("undefault") : t("makeDefault")}</button>}
            {!x.builtin && <button className="btn-ghost" disabled={busy} onClick={() => void act(`/topics/${x.id}/flags`, { archived: !x.archived })}>{x.archived ? <ArchiveRestore className="size-4" /> : <Archive className="size-4" />}{x.archived ? t("restore") : t("archive")}</button>}
            {!x.builtin && !x.interviews && <button className="btn-ghost !text-red-700" disabled={busy} onClick={async () => { if (await confirm({ title: t("deleteTitle"), body: t("deleteAsk"), ok: t("delete"), danger: true })) void act(`/topics/${x.id}/delete`, {}); }}><Trash2 className="size-4" />{t("delete")}</button>}
          </div>
        </li>))}</ul>
      <p className="text-sm text-muted">{t("defaultNote")}</p>
    </div>
  );
}
