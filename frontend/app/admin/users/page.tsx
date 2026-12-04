"use client";

import { ArrowUpDown, Check, ChevronRight, KeyRound, Layers, LoaderCircle, MonitorSmartphone, Pencil, Search, ShieldCheck, Star, Trash2, UserCheck, UserRound, Users as UsersIcon, X, type LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useState } from "react";
import { Avatar } from "@/components/avatar";
import { useFmt } from "@/components/shell";
import { Badge, Loading, useLoad } from "@/components/ui";
import { call, photoUrl, pick, type Account, type TopicFull } from "@/lib/api";

const FILTERS = ["all", "gave", "never", "admins"] as const;
const SORTS = ["new", "login", "most", "name"] as const;
const WEEK = 7 * 24 * 3600 * 1000;

export default function Users() {
  const t = useTranslations("people");
  const { n } = useFmt();
  const users = useLoad<Account[]>("/users");
  const topics = useLoad<TopicFull[]>("/topics");
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("all");
  const [sort, setSort] = useState<(typeof SORTS)[number]>("new");
  if (!users.data || !topics.data) return <Loading error={users.error ?? topics.error} retry={() => { users.reload(); topics.reload(); }} />;
  const all = users.data;
  const s = q.trim().toLowerCase();
  const now = Date.now(); // eslint-disable-line react-hooks/purity -- "active this week" is read once per load
  const keep = { all: () => true, gave: (u: Account) => u.interviews > 0, never: (u: Account) => !u.interviews, admins: (u: Account) => u.is_admin };
  const order = {
    new: (a: Account, b: Account) => b.created_at.localeCompare(a.created_at),
    login: (a: Account, b: Account) => (b.last_login_at ?? "").localeCompare(a.last_login_at ?? ""),
    most: (a: Account, b: Account) => b.completed - a.completed || b.interviews - a.interviews,
    name: (a: Account, b: Account) => a.name.localeCompare(b.name),
  };
  const list = all.filter(keep[filter]).filter((u) => !s || u.name.toLowerCase().includes(s) || u.email.toLowerCase().includes(s)).sort(order[sort]);
  const tiles: [string, number, LucideIcon][] = [["all", all.length, UsersIcon], ["active", all.filter((u) => u.interviews > 0).length, UserCheck],
    ["week", all.filter((u) => u.last_login_at && now - +new Date(u.last_login_at) < WEEK).length, MonitorSmartphone], ["assigned", all.filter((u) => !u.uses_default).length, Layers]];

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{tiles.map(([k, v, Icon]) => (
        <div key={k} className="card flex items-center gap-3 !p-4"><span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-brand-soft text-brand"><Icon className="size-5" /></span>
          <span className="min-w-0"><span className="block text-2xl font-bold leading-tight tabular-nums">{n(v)}</span><span className="block text-xs leading-snug text-muted">{t(k)}</span></span></div>))}</div>

      <div className="card space-y-3 !p-3 sm:!p-4">
        <div className="flex flex-wrap gap-2">
          <label className="relative min-w-0 flex-1 basis-56"><Search className="absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted" /><input className="field !py-2.5 !pl-12" type="search" placeholder={t("search")} aria-label={t("search")} value={q} onChange={(e) => setQ(e.target.value)} /></label>
          <label className="relative"><ArrowUpDown className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" /><select className="field !w-auto !py-2.5 !pl-10" aria-label={t("sort")} value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}>{SORTS.map((k) => <option key={k} value={k}>{t(`s_${k}`)}</option>)}</select></label>
        </div>
        <div className="flex flex-wrap gap-1.5">{FILTERS.map((k) => <button key={k} aria-pressed={filter === k} onClick={() => setFilter(k)} className={`rounded-full border px-3.5 py-1.5 text-sm font-medium transition ${filter === k ? "border-brand bg-brand text-white" : "border-line bg-white text-muted hover:border-brand/40"}`}>{t(`f_${k}`)}<span className="ml-1.5 tabular-nums opacity-80">{n(all.filter(keep[k]).length)}</span></button>)}</div>
      </div>

      {!list.length ? <div className="card py-12 text-center text-muted">{all.length ? t("noMatch") : t("none")}</div>
        : <ul className="card divide-y divide-line !p-0">{list.map((u) => <Person key={u.id} u={u} topics={topics.data!} onSaved={users.reload} />)}</ul>}
      <p className="text-xs text-muted">{t("note")}</p>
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
  const share = u.interviews ? u.completed / u.interviews : 0;

  async function save() {
    setBusy(true); setFailed(false);
    try { await call(`/users/${u.id}/topics`, { topic_ids: edit }); setEdit(null); onSaved(); } catch { setFailed(true); }
    setBusy(false);
  }
  return (
    <li className="p-4 sm:p-5">
      <div className="grid items-center gap-x-5 gap-y-3 md:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1.3fr)_auto]">
        <div className="flex min-w-0 items-center gap-3">
          <Avatar src={photoUrl(u.photo, u.id)} name={u.name} className="size-12 text-lg" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5"><b className="truncate leading-snug">{u.name}</b>{u.is_admin && <Badge tone="good"><ShieldCheck className="size-3.5" />{t("admin")}</Badge>}</div>
            <p className="truncate text-sm text-muted">{u.email}</p>
            <p className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-muted"><span>{t("joined")} {date(u.created_at)}</span>{u.has_password && <span className="inline-flex items-center gap-1"><KeyRound className="size-3" />{t("password")}</span>}{u.devices > 0 && <span className="inline-flex items-center gap-1"><MonitorSmartphone className="size-3" />{t("devices", { n: n(u.devices) })}</span>}</p>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 text-sm md:grid-cols-1 md:gap-1.5">
          <div><span className="text-xs text-muted">{t("count")}</span><div className="flex items-center gap-2"><b className="tabular-nums">{n(u.completed)}<span className="font-normal text-muted"> / {n(u.interviews)} {t("done")}</span></b></div><div className="mt-1 h-1.5 w-full max-w-40 rounded-full bg-canvas"><div className="h-full rounded-full bg-brand" style={{ width: `${share * 100}%` }} /></div></div>
          <div><span className="text-xs text-muted">{t("lastLogin")}</span><div>{u.last_login_at ? date(u.last_login_at) : "–"}</div></div>
        </div>
        <div className="min-w-0">
          <div className="mb-1 flex items-center gap-1.5 text-xs text-muted"><Layers className="size-3.5" />{t("topics")}{u.uses_default && <span className="inline-flex items-center gap-0.5"> · <Star className="size-3" />{t("byDefault")}</span>}</div>
          <div className="flex flex-wrap gap-1.5">{mine.length ? mine.map((id) => <span key={id} className="max-w-full truncate rounded-full bg-canvas px-2.5 py-0.5 text-xs font-medium">{title(id)}{u.topics[id] ? <b className="ml-1 tabular-nums text-brand">{n(u.topics[id])}</b> : null}</span>) : <span className="text-sm text-muted">{t("nothing")}</span>}</div>
        </div>
        <div className="flex gap-2 md:flex-col md:items-stretch">
          <Link href={`/admin/users/view?id=${u.id}`} className="btn flex-1 !px-4 !py-2 text-sm"><UserRound className="size-4" />{t("report")}<ChevronRight className="size-4" /></Link>
          {!edit && <div className="flex flex-1 gap-2"><button className="btn-ghost flex-1" onClick={() => setEdit(mine)}><Pencil className="size-4" />{t("change")}</button>
            {!u.is_admin && <Link href={`/admin/users/view?id=${u.id}&delete=1`} className="btn-ghost !px-2.5 !text-red-700 hover:!border-red-200 hover:!bg-red-50" aria-label={`${t("delete")}: ${u.name}`} title={t("delete")}><Trash2 className="size-4" /></Link>}</div>}
        </div>
      </div>
      {edit && <div className="mt-4 space-y-3 rounded-2xl bg-canvas p-3 sm:p-4">
        <p className="text-sm font-semibold">{t("pick", { name: u.name })}</p>
        <div className="grid gap-2 sm:grid-cols-2">{topics.filter((x) => !x.archived).map((x) => (
          <label key={x.id} className="flex items-center gap-2.5 rounded-xl bg-white px-3 py-2.5 text-sm ring-1 ring-line"><input type="checkbox" className="size-4 accent-brand" checked={edit.includes(x.id)} onChange={(e) => setEdit(e.target.checked ? [...edit, x.id] : edit.filter((y) => y !== x.id))} /><span className="min-w-0 truncate">{pick(x, locale, "title_")}</span></label>))}</div>
        <p className="text-xs text-muted">{t("emptyMeans")}</p>
        {failed && <p role="alert" className="text-sm text-red-700">{ta("error")}</p>}
        <div className="flex gap-2"><button className="btn flex-1 !py-2 sm:flex-none" disabled={busy} onClick={() => void save()}>{busy ? <LoaderCircle className="size-4 animate-spin" /> : <Check className="size-4" />}{t("save")}</button><button className="btn-ghost" onClick={() => setEdit(null)}><X className="size-4" />{t("cancel")}</button></div>
      </div>}
    </li>
  );
}
