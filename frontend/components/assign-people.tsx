"use client";

import { Check, LoaderCircle, Search, UserPlus, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { call, photoUrl, type Account } from "@/lib/api";
import { Avatar } from "./avatar";
import { Loading, useLoad } from "./ui";

/** Choose who answers a topic, from the topic itself: tick people, save once. */
export function AssignPeople({ topic, title, onDone, className = "btn-ghost" }: { topic: string; title: string; onDone?: () => void; className?: string }) {
  const t = useTranslations("assign");
  const [open, setOpen] = useState(false);
  return <>
    <button data-assign className={className} onClick={() => setOpen(true)}><UserPlus className="size-4" />{t("button")}</button>
    {open && <Dialog topic={topic} title={title} onClose={(saved) => { setOpen(false); if (saved) onDone?.(); }} />}
  </>;
}

function Dialog({ topic, title, onClose }: { topic: string; title: string; onClose: (saved: boolean) => void }) {
  const t = useTranslations("assign");
  const ta = useTranslations("app");
  const { data, error, reload } = useLoad<Account[]>("/users");
  const [picked, setPicked] = useState<Set<string> | null>(null);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (data && !picked) setPicked(new Set(data.filter((u) => u.topic_ids.includes(topic)).map((u) => u.id))); // eslint-disable-line react-hooks/set-state-in-effect -- starts from who has it now
  }, [data, picked, topic]);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose(false);
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onClose]);

  const people = (data ?? []).filter((u) => !u.is_admin);
  const shown = people.filter((u) => !q || `${u.name} ${u.email}`.toLowerCase().includes(q.toLowerCase()));
  const toggle = (id: string) => setPicked((p) => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const all = shown.length > 0 && shown.every((u) => picked?.has(u.id));
  async function save() {
    if (!picked) return;
    setBusy(true); setFailed(false);
    try { await call(`/topics/${topic}/people`, { user_ids: [...picked] }); onClose(true); } catch { setFailed(true); setBusy(false); }
  }
  return (
    <div className="fixed inset-0 z-50 grid place-items-end bg-night/50 backdrop-blur-sm sm:place-items-center" role="dialog" aria-modal="true" aria-labelledby="assign-title" onClick={() => onClose(false)}>
      <div className="flex max-h-[90dvh] w-full flex-col rounded-t-3xl bg-white text-left text-ink shadow-2xl sm:max-w-lg sm:rounded-3xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start gap-3 border-b border-line p-5">
          <div className="min-w-0 flex-1"><p className="eyebrow">{t("eyebrow")}</p><h2 id="assign-title" className="text-lg font-bold leading-snug">{title}</h2></div>
          <button className="-m-2 grid size-10 place-items-center rounded-full text-muted hover:bg-canvas" aria-label={ta("back")} onClick={() => onClose(false)}><X className="size-5" /></button>
        </div>
        {!data || !picked ? <div className="p-5"><Loading error={error} retry={reload} /></div> : <>
          <div className="space-y-3 p-5 pb-3">
            <label className="relative block"><Search className="absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted" /><input className="field !py-2.5 !pl-12" type="search" placeholder={t("search")} aria-label={t("search")} value={q} onChange={(e) => setQ(e.target.value)} /></label>
            <div className="flex items-center justify-between gap-3 text-sm"><span className="text-muted">{t("picked", { n: picked.size, all: people.length })}</span>
              {shown.length > 0 && <button className="font-semibold text-brand" onClick={() => setPicked((p) => { const n = new Set(p); shown.forEach((u) => (all ? n.delete(u.id) : n.add(u.id))); return n; })}>{all ? t("none") : t("all")}</button>}</div>
          </div>
          <ul className="min-h-0 flex-1 overflow-y-auto px-3">{!shown.length ? <li className="p-6 text-center text-sm text-muted">{people.length ? t("noMatch") : t("noPeople")}</li> : shown.map((u) => {
            const on = picked.has(u.id);
            return <li key={u.id}><label className={`flex items-center gap-3 rounded-2xl px-3 py-2.5 transition ${on ? "bg-brand-soft/60" : "hover:bg-canvas"}`}>
              <input type="checkbox" className="sr-only" checked={on} onChange={() => toggle(u.id)} />
              <Avatar src={photoUrl(u.photo, u.id)} name={u.name} />
              <span className="min-w-0 flex-1"><b className="block truncate">{u.name}</b><span className="block truncate text-xs text-muted">{u.email}</span></span>
              <span className={`grid size-6 shrink-0 place-items-center rounded-lg border-2 transition ${on ? "border-brand bg-brand text-white" : "border-line"}`}>{on && <Check className="size-4" />}</span>
            </label></li>;
          })}</ul>
          <div className="space-y-3 border-t border-line p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
            <p className="text-xs text-muted">{t("note")}</p>
            {failed && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-800">{ta("error")}</p>}
            <div className="flex gap-2"><button className="btn-ghost flex-1" onClick={() => onClose(false)}>{t("cancel")}</button><button data-assign-save className="btn flex-[2]" disabled={busy} onClick={() => void save()}>{busy && <LoaderCircle className="size-4 animate-spin" />}{t("save")}</button></div>
          </div></>}
      </div>
    </div>
  );
}
