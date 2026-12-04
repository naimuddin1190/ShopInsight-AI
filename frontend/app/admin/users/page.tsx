"use client";

import { Check, KeyRound, Layers, LoaderCircle, MonitorSmartphone, Pencil, Search, ShieldCheck, Star, X } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useState } from "react";
import { Avatar } from "@/components/avatar";
import { useFmt } from "@/components/shell";
import { Badge, Loading, useLoad } from "@/components/ui";
import { call, photoUrl, pick, type Account, type TopicFull } from "@/lib/api";

export default function Users() {
  const t = useTranslations("people");
  const { n } = useFmt();
  const users = useLoad<Account[]>("/users");
  const topics = useLoad<TopicFull[]>("/topics");
  const [q, setQ] = useState("");
  if (!users.data || !topics.data) return <Loading error={users.error ?? topics.error} retry={() => { users.reload(); topics.reload(); }} />;
  const s = q.trim().toLowerCase();
  const list = users.data.filter((u) => !s || u.name.toLowerCase().includes(s) || u.email.toLowerCase().includes(s));
  const total = users.data.length;
  const active = users.data.filter((u) => u.interviews > 0).length;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-3 gap-3">{([["all", total], ["active", active], ["assigned", users.data.filter((u) => !u.uses_default).length]] as const).map(([k, v]) => (
        <div key={k} className="card !p-4"><p className="text-sm text-muted">{t(k)}</p><p className="text-2xl font-bold tabular-nums">{n(v)}</p></div>))}</div>
      <label className="relative block"><Search className="absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted" /><input className="field !pl-12" type="search" placeholder={t("search")} aria-label={t("search")} value={q} onChange={(e) => setQ(e.target.value)} /></label>
      {!list.length ? <div className="card py-12 text-center text-muted">{total ? t("noMatch") : t("none")}</div>
        : <ul className="space-y-3">{list.map((u) => <Person key={u.id} u={u} topics={topics.data!} onSaved={users.reload} />)}</ul>}
      <p className="text-sm text-muted">{t("note")}</p>
    </div>
  );
}

function Person({ u, topics, onSaved }: { u: Account; topics: TopicFull[]; onSaved: () => void }) {
  const t = useTranslations("people");
  const ta = useTranslations("app");
  const { n, date, locale } = useFmt();
  const [edit, setEdit] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const title = (id: string) => { const x = topics.find((y) => y.id === id); return x ? pick(x, locale, "title_") : id; };
  const mine = u.uses_default ? u.default_ids : u.topic_ids;

  async function save() {
    setBusy(true); setFailed(false);
    try { await call(`/users/${u.id}/topics`, { topic_ids: edit }); setEdit(null); onSaved(); } catch { setFailed(true); }
    setBusy(false);
  }
  return (
    <li className="card !p-4 sm:!p-5">
      <div className="flex flex-wrap items-start gap-4">
        <Avatar src={photoUrl(u.photo, u.id)} name={u.name} className="size-14 text-xl" />
        <div className="min-w-0 flex-1 basis-56">
          <div className="flex flex-wrap items-center gap-2"><b className="text-lg leading-snug">{u.name}</b>
            {u.is_admin && <Badge tone="good"><ShieldCheck className="size-3.5" />{t("admin")}</Badge>}
            {u.has_password && <Badge><KeyRound className="size-3.5" />{t("password")}</Badge>}
            {u.devices > 0 && <Badge><MonitorSmartphone className="size-3.5" />{t("devices", { n: n(u.devices) })}</Badge>}</div>
          <p className="truncate text-sm text-muted">{u.email}</p>
          <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-1 text-sm sm:grid-cols-4">
            <div><dt className="text-xs text-muted">{t("joined")}</dt><dd>{date(u.created_at)}</dd></div>
            <div><dt className="text-xs text-muted">{t("lastLogin")}</dt><dd>{u.last_login_at ? date(u.last_login_at) : "–"}</dd></div>
            <div><dt className="text-xs text-muted">{t("lastIv")}</dt><dd>{u.last_interview_at ? date(u.last_interview_at) : "–"}</dd></div>
            <div><dt className="text-xs text-muted">{t("count")}</dt><dd><b className="tabular-nums">{n(u.completed)}</b><span className="text-muted"> / {n(u.interviews)} {t("done")}</span></dd></div>
          </dl>
          {Object.keys(u.topics).length > 0 && <p className="mt-2 flex flex-wrap gap-1.5">{Object.entries(u.topics).map(([id, c]) => <Link key={id} href={`/admin/interviews?topic=${id}`} className="rounded-full bg-canvas px-2.5 py-0.5 text-xs hover:text-brand">{title(id)}: <b className="tabular-nums">{n(c)}</b></Link>)}</p>}
        </div>
        <div className="w-full basis-full rounded-2xl bg-canvas p-3 sm:p-4 lg:w-80 lg:basis-auto">
          <div className="mb-2 flex items-center gap-2"><Layers className="size-4 text-brand" /><b className="mr-auto text-sm">{t("topics")}</b>
            {!edit && <button className="inline-flex items-center gap-1 text-sm font-semibold text-brand" onClick={() => setEdit(mine)}><Pencil className="size-3.5" />{t("change")}</button>}</div>
          {!edit ? <div className="flex flex-wrap gap-1.5">{mine.length ? mine.map((id) => <span key={id} className="rounded-full bg-white px-3 py-1 text-sm ring-1 ring-line">{title(id)}</span>) : <span className="text-sm text-muted">{t("nothing")}</span>}
            {u.uses_default && <span className="flex items-center gap-1 text-xs text-muted"><Star className="size-3" />{t("byDefault")}</span>}</div>
            : <div className="space-y-2">{topics.filter((x) => !x.archived).map((x) => (
              <label key={x.id} className="flex items-center gap-2.5 rounded-xl bg-white px-3 py-2 text-sm ring-1 ring-line"><input type="checkbox" className="size-4 accent-brand" checked={edit.includes(x.id)} onChange={(e) => setEdit(e.target.checked ? [...edit, x.id] : edit.filter((y) => y !== x.id))} />{pick(x, locale, "title_")}</label>))}
              <p className="text-xs text-muted">{t("emptyMeans")}</p>
              {failed && <p role="alert" className="text-sm text-red-700">{ta("error")}</p>}
              <div className="flex gap-2"><button className="btn !py-2 flex-1" disabled={busy} onClick={() => void save()}>{busy ? <LoaderCircle className="size-4 animate-spin" /> : <Check className="size-4" />}{t("save")}</button><button className="btn-ghost" onClick={() => setEdit(null)}><X className="size-4" />{t("cancel")}</button></div></div>}
        </div>
      </div>
    </li>
  );
}
