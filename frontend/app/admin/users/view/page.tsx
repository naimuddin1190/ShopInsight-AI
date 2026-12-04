"use client";

import { ArrowLeft, CalendarDays, ChevronRight, KeyRound, Keyboard, Layers, LogIn, Mic, MonitorSmartphone, LoaderCircle, ShieldCheck, Star, Trash2, TriangleAlert, UserX, type LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Avatar } from "@/components/avatar";
import { useWords } from "@/components/answers";
import { ExportBar, ReportHead } from "@/components/export";
import { UserDoc } from "@/components/person-report";
import { useFmt } from "@/components/shell";
import { Badge, Loading, Notice, StatusBadge, useConfirm, useLoad } from "@/components/ui";
import { call, photoUrl, pick, type TopicFull, type UserReport } from "@/lib/api";

/** One account: who they are, what they may answer, and every interview they gave. */
export default function UserView() {
  const params = useSearchParams();
  const id = params.get("id") ?? "";
  const t = useTranslations("ureport");
  const tp = useTranslations("people");
  const tv = useTranslations("view");
  const { n, date, locale } = useFmt();
  const { label, slot, fact } = useWords();
  const box = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const { confirm, dialog } = useConfirm();
  const [removing, setRemoving] = useState<"keep" | "delete" | null>(params.has("delete") ? "keep" : null);
  const { data: topics } = useLoad<TopicFull[]>("/topics");
  const { data: r, error, reload } = useLoad<UserReport>(`/users/${encodeURIComponent(id)}/report`);
  const ready = !!r;
  const ask = params.has("delete");
  useEffect(() => { if (ready && ask) document.getElementById("delete")?.scrollIntoView({ block: "center" }); }, [ready, ask]);
  if (!r) return <Loading error={error} retry={reload} />;
  const u = r.account;
  async function dropIv(iid: string) {
    setBusy(true); setFailed(null);
    try { await call(`/interviews/${iid}/delete`, {}); reload(); } catch { setFailed(t("failed")); }
    setBusy(false);
  }
  async function dropUser() {
    setBusy(true); setFailed(null);
    try { await call(`/users/${u.id}/delete`, { interviews: removing }); router.replace("/admin/users"); } catch (e) { setFailed((e as Error).message === "409" ? t("isAdmin") : t("failed")); setBusy(false); }
  }
  const title = (o: { title_bn: string; title_en: string }) => pick(o, locale, "title_");
  const done = r.interviews.filter((i) => i.status === "completed");
  const summary = () => [`*ShopInsight AI · ${t("kind")}*`, `*${u.name}*`, `${t("interviews")}: ${n(u.completed)} / ${n(u.interviews)}`, "",
    ...done.flatMap((i, k) => [`*${n(k + 1)}. ${title(i.topic)}: ${i.shop_name}* (${label(i.district)}, ${date(i.started_at)})`,
      ...i.answers.filter((a) => a.status === "answered" || a.status === "needs_review").slice(0, 12).map((a) => `   • ${i.topic.builtin ? slot(a.slot) : a.question}: ${fact(a.slot, a.value, a.options)}`), ""]),
    tv("waFoot")].join("\n");
  const facts: [string, string, LucideIcon][] = [[t("joined"), date(u.created_at), CalendarDays], [t("lastLogin"), u.last_login_at ? date(u.last_login_at) : "–", LogIn],
    [t("lastIv"), u.last_interview_at ? date(u.last_interview_at) : "–", Mic], [t("signin"), u.has_password ? t("googlePw") : "Google", KeyRound]];

  return (
    <div ref={box} className="space-y-5">
      {dialog}
      <Link href="/admin/users" className="no-print inline-flex items-center gap-2 text-sm font-medium text-muted hover:text-brand"><ArrowLeft className="size-4" />{t("back")}</Link>
      <ReportHead title={u.name} sub={u.email} />
      <section data-block className="card">
        <div className="flex flex-wrap items-start gap-4">
          <Avatar src={photoUrl(u.photo, u.id)} name={u.name} className="size-16 text-2xl sm:size-20" />
          <div className="min-w-0 flex-1 basis-56">
            <p className="eyebrow">{t("person")}</p>
            <h2 className="break-words text-2xl font-bold sm:text-3xl">{u.name}</h2>
            <p className="truncate text-muted">{u.email}</p>
            <div className="mt-2 flex flex-wrap gap-1.5">{u.is_admin && <Badge tone="good"><ShieldCheck className="size-3.5" />{tp("admin")}</Badge>}{u.devices > 0 && <Badge><MonitorSmartphone className="size-3.5" />{tp("devices", { n: n(u.devices) })}</Badge>}</div>
          </div>
          <ExportBar target={box} name={`${u.name} - ${t("file")}`} summary={summary} doc={<UserDoc r={r} />} />
        </div>
        <dl className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">{facts.map(([k, v, Icon]) => <div key={k} className="rounded-2xl bg-canvas px-4 py-3"><dt className="flex items-center gap-1.5 text-xs text-muted"><Icon className="size-3.5 text-brand" />{k}</dt><dd className="font-semibold">{v}</dd></div>)}</dl>
      </section>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <section data-block className="card !p-0">
          <h3 className="flex items-center justify-between gap-3 border-b border-line px-5 py-4 font-bold">{t("list")}<span className="text-sm font-normal text-muted">{n(u.completed)} / {n(u.interviews)} {tp("done")}</span></h3>
          {!r.interviews.length ? <p className="p-10 text-center text-muted">{t("none")}</p> : <ul className="divide-y divide-line">{r.interviews.map((i) => (
            <li key={i.id} className="flex items-center transition hover:bg-brand-soft/40"><Link href={`/interviews/${i.id}`} className="flex min-w-0 flex-1 items-center gap-3 py-3.5 pl-5 pr-2">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand">{i.mode === "voice" ? <Mic className="size-5" /> : <Keyboard className="size-5" />}</span>
              <span className="min-w-0 flex-1"><b className="block truncate">{i.shop_name}</b><span className="flex items-center gap-1 truncate text-xs text-brand"><Layers className="size-3 shrink-0" />{title(i.topic)}</span><span className="text-xs text-muted">{label(i.district)} · {date(i.started_at)}</span></span>
              <span className="flex shrink-0 flex-col items-end gap-1"><StatusBadge status={i.status} /><span className="text-xs tabular-nums text-muted">{n(i.progress.resolved)} / {n(i.progress.total)}</span></span>
              <ChevronRight className="no-print size-4 shrink-0 text-muted" />
            </Link>{!i.is_sample && <button data-del-iv className="no-print mr-3 grid size-9 shrink-0 place-items-center rounded-lg text-muted transition hover:bg-red-50 hover:text-red-700" aria-label={`${t("delIv")}: ${i.shop_name}`} title={t("delIv")} disabled={busy} onClick={async () => { if (await confirm({ title: t("delIvTitle"), body: t("delIvAsk", { name: i.shop_name }), ok: t("delIv"), danger: true })) void dropIv(i.id); }}><Trash2 className="size-4" /></button>}</li>))}</ul>}
        </section>
        <section data-block className="card">
          <h3 className="mb-3 flex items-center gap-2 font-bold"><Layers className="size-5 text-brand" />{tp("topics")}</h3>
          <ul className="space-y-2">{(u.uses_default ? u.default_ids : u.topic_ids).map((tid) => <li key={tid} className="flex items-center justify-between gap-3 rounded-xl bg-canvas px-3 py-2 text-sm"><span className="min-w-0 truncate">{title(topics?.find((x) => x.id === tid) ?? r.interviews.find((i) => i.topic.id === tid)?.topic ?? { title_bn: tid, title_en: tid })}</span><b className="tabular-nums">{n(u.topics[tid] ?? 0)}</b></li>)}</ul>
          {u.uses_default && <p className="mt-3 flex items-center gap-1.5 text-xs text-muted"><Star className="size-3.5" />{tp("byDefault")}</p>}
          <Link href="/admin/users" className="no-print mt-4 inline-flex text-sm font-semibold text-brand">{t("change")}</Link>
        </section>
      </div>
      {failed && <Notice tone="error" className="no-print" onClose={() => setFailed(null)}>{failed}</Notice>}
      {!u.is_admin && <section id="delete" className="no-print card border-red-200">
        <h3 className="flex items-center gap-2 font-bold text-red-800"><TriangleAlert className="size-5" />{t("danger")}</h3>
        <p className="mb-4 mt-1 text-sm text-muted">{t("dangerSub")}</p>
        {!removing ? <button data-del-user className="btn-ghost !border-red-200 !text-red-700 hover:!bg-red-50" onClick={() => setRemoving("keep")}><UserX className="size-4" />{t("delUser")}</button>
          : <div className="space-y-3 rounded-2xl bg-red-50/60 p-4">
            <p className="font-semibold">{t("delWhat", { n: n(u.interviews) })}</p>
            {(["keep", "delete"] as const).map((k) => <label key={k} className={`flex items-start gap-3 rounded-xl bg-white p-3 ring-1 ${removing === k ? "ring-red-300" : "ring-line"}`}><input type="radio" name="iv" className="mt-1 size-4 accent-red-700" checked={removing === k} onChange={() => setRemoving(k)} /><span><b className="block text-sm">{t(`del_${k}`)}</b><span className="text-xs text-muted">{t(`del_${k}Sub`)}</span></span></label>)}
            <p className="text-xs font-medium text-red-800">{t("delNoUndo")}</p>
            <div className="flex flex-wrap gap-2"><button data-del-confirm className="btn !bg-red-700 hover:!bg-red-800" disabled={busy} onClick={() => void dropUser()}>{busy ? <LoaderCircle className="size-4 animate-spin" /> : <Trash2 className="size-4" />}{t("delConfirm")}</button><button className="btn-ghost" onClick={() => setRemoving(null)}>{t("cancel")}</button></div>
          </div>}
      </section>}
    </div>
  );
}
