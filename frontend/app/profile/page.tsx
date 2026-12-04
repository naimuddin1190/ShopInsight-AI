"use client";

import { Camera, Check, KeyRound, LoaderCircle, LogOut, MonitorSmartphone, Pencil, Trash2, TriangleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Avatar } from "@/components/avatar";
import { GoogleButton } from "@/components/google";
import { PasswordField } from "@/components/password";
import { useSession } from "@/components/session";
import { leave, useFmt } from "@/components/shell";
import { Loading, useLoad } from "@/components/ui";
import { call, photoUrl, type Profile } from "@/lib/api";

/** Square, small and without the camera's hidden data such as location. */
async function shrink(file: File): Promise<string> {
  const img = await createImageBitmap(file, { imageOrientation: "from-image" });
  const side = Math.min(img.width, img.height);
  const c = document.createElement("canvas");
  c.width = c.height = 320;
  const g = c.getContext("2d")!;
  g.fillStyle = "#fff";
  g.fillRect(0, 0, 320, 320);
  g.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 320, 320);
  img.close();
  return c.toDataURL("image/jpeg", 0.85).split(",")[1];
}

export default function Page() {
  const { me } = useSession();
  const t = useTranslations("profile");
  return me.email ? <Own /> : <div className="card mx-auto max-w-2xl text-center text-muted">{t("none")}</div>;
}

function Own() {
  const { data, error, reload } = useLoad<Profile>("/profile");
  return data ? <View d={data} reload={reload} /> : <Loading error={error} retry={reload} />;
}

function View({ d, reload }: { d: Profile; reload: () => void }) {
  const t = useTranslations("profile");
  const { n, date, time } = useFmt();
  const { refresh } = useSession();
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const changed = (text: string) => { setNote({ ok: true, text }); reload(); void refresh(); };
  const failed = (text: string) => setNote({ ok: false, text });
  useEffect(() => {
    if (!note?.ok) return;
    const timer = setTimeout(() => setNote(null), 5000);
    return () => clearTimeout(timer);
  }, [note]);

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <h1 className="text-2xl font-bold sm:text-3xl">{t("title")}</h1>
      {note && <p role={note.ok ? "status" : "alert"} className={`fixed inset-x-4 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-50 lg:bottom-4 mx-auto flex max-w-md items-center gap-3 rounded-2xl p-4 shadow-lg ${note.ok ? "bg-brand text-white" : "bg-red-700 text-white"}`}>{note.ok ? <Check className="size-5 shrink-0" /> : <TriangleAlert className="size-5 shrink-0" />}{note.text}</p>}
      <section className="card flex flex-col items-center gap-5 sm:flex-row sm:items-start sm:gap-8">
        <Photo d={d} changed={changed} failed={failed} />
        <div className="w-full min-w-0 flex-1 space-y-4">
          <Name d={d} changed={changed} failed={failed} />
          <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">{([["email", d.email], ["count", t("countN", { n: n(d.interviews) })], ["since", date(d.created_at)], ["last", d.last_login_at ? time(d.last_login_at) : "–"]] as const).map(([k, v]) => <div key={k} className="min-w-0"><dt className="text-sm text-muted">{t(k)}</dt><dd className="break-words font-medium">{v}</dd></div>)}</dl>
        </div>
      </section>
      {d.can_password && <Password d={d} changed={changed} reload={reload} />}
      <Box icon={<MonitorSmartphone className="size-5" />} title={t("devices")} sub={t("devicesSub", { n: n(d.devices) })}>
        <div className="flex flex-wrap gap-3">
          <button className="btn-ghost" disabled={d.devices < 2} onClick={() => call("/profile/logout-others", {}).then(() => changed(t("othersOut"))).catch(() => failed(t("failed")))}><MonitorSmartphone className="size-4" />{t("others")}</button>
          <button className="btn-ghost" onClick={() => void leave()}><LogOut className="size-4" />{t("logout")}</button>
        </div>
      </Box>
      <Remove d={d} reload={reload} />
    </div>
  );
}

function Box({ icon, title, sub, children, danger = false }: { icon: ReactNode; title: string; sub: string; children: ReactNode; danger?: boolean }) {
  return (
    <section className={`card ${danger ? "!border-red-200" : ""}`}>
      <div className="mb-4 flex items-start gap-3"><span className={`grid size-10 shrink-0 place-items-center rounded-xl ${danger ? "bg-red-100 text-red-800" : "bg-brand-soft text-brand"}`}>{icon}</span><div><h2 className="text-lg font-bold">{title}</h2><p className="text-sm text-muted">{sub}</p></div></div>
      {children}
    </section>
  );
}

type Say = { changed: (text: string) => void; failed: (text: string) => void };

function Photo({ d, changed, failed }: { d: Profile } & Say) {
  const t = useTranslations("profile");
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  async function pick(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    const jpeg = await shrink(file).catch(() => null);
    if (!jpeg) failed(t("photoBad"));
    else await call("/profile/photo", { jpeg }).then(() => changed(t("photoSaved"))).catch(() => failed(t("failed")));
    setBusy(false);
    if (input.current) input.current.value = "";
  }
  return (
    <div className="flex flex-col items-center gap-3">
      <div className="relative"><Avatar src={photoUrl(d.photo)} name={d.name} className="size-28 text-4xl ring-4 ring-brand-soft" />{busy && <span className="absolute inset-0 grid place-items-center rounded-full bg-white/70"><LoaderCircle className="size-7 animate-spin text-brand" /></span>}</div>
      <input ref={input} type="file" accept="image/*" className="hidden" onChange={(e) => void pick(e.target.files?.[0])} />
      <div className="flex gap-2"><button className="btn-ghost" disabled={busy} onClick={() => input.current?.click()}><Camera className="size-4" />{d.photo ? t("photoChange") : t("photo")}</button>
        {d.photo && <button className="btn-ghost !px-2.5" disabled={busy} aria-label={t("photoRemove")} title={t("photoRemove")} onClick={() => call("/profile/photo/delete", {}).then(() => changed(t("photoGone"))).catch(() => failed(t("failed")))}><Trash2 className="size-4" /></button>}</div>
    </div>
  );
}

function Name({ d, changed, failed }: { d: Profile } & Say) {
  const t = useTranslations("profile");
  const [edit, setEdit] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (edit === null) return <div><span className="text-sm text-muted">{t("name")}</span><div className="flex items-center gap-2"><b className="min-w-0 break-words text-xl">{d.name}</b><button className="grid size-9 shrink-0 place-items-center rounded-lg text-muted transition hover:bg-brand-soft hover:text-brand" aria-label={t("nameEdit")} title={t("nameEdit")} onClick={() => setEdit(d.name)}><Pencil className="size-4" /></button></div></div>;
  return (
    <form onSubmit={async (e) => {
      e.preventDefault();
      setBusy(true);
      await call("/profile/name", { name: edit.trim() }).then(() => { changed(t("nameSaved")); setEdit(null); }).catch((x: Error) => failed(x.message === "422" ? t("nameBad") : t("failed")));
      setBusy(false);
    }}>
      <label className="block"><span className="mb-1.5 block text-sm text-muted">{t("name")}</span><input className="field" autoFocus required maxLength={80} autoComplete="name" value={edit} onChange={(e) => setEdit(e.target.value)} /></label>
      <div className="mt-3 flex gap-2"><button className="btn !px-4 !py-2" disabled={busy || !edit.trim()}>{t("save")}</button><button type="button" className="btn-ghost" onClick={() => setEdit(null)}>{t("cancel")}</button></div>
    </form>
  );
}

/** Asks Google again who this is. Needed when the last Google sign-in is more than a few minutes old. */
function Confirm({ text, onDone }: { text: string; onDone: () => void }) {
  const t = useTranslations("profile");
  const { google } = useSession();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="space-y-3 rounded-2xl bg-canvas p-4"><p className="text-sm">{text}</p>
      {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
      {google ? <div className="max-w-sm"><GoogleButton clientId={google} onBlocked={() => setError(t("googleBlocked"))} onToken={(credential) => { setError(null); call("/profile/confirm", { credential }).then(onDone).catch((e: Error) => setError(e.message === "409" ? t("otherAccount") : t("failed"))); }} /></div> : <p className="text-sm text-muted">{t("googleOff")}</p>}
    </div>
  );
}

function Password({ d, changed, reload }: { d: Profile; changed: (x: string) => void; reload: () => void }) {
  const t = useTranslations("profile");
  const { date } = useFmt();
  const [forgot, setForgot] = useState(false);
  const [f, setF] = useState({ current: "", next: "", again: "" });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => { if (location.hash === "#password") top.current?.scrollIntoView(); }, []);
  const byCurrent = d.has_password && !d.fresh && !forgot; // otherwise Google vouches
  const ask = !byCurrent && !d.fresh;
  async function save() {
    if (f.next !== f.again) { setError(t("mismatch")); return; }
    setBusy(true); setError(null);
    try {
      await call("/profile/password", { new: f.next, ...(byCurrent ? { current: f.current } : {}) });
      setF({ current: "", next: "", again: "" }); setForgot(false); changed(t("pwSaved"));
    } catch (e) {
      const m = (e as Error).message;
      setError(m === "403" ? (byCurrent ? t("pwWrong") : t("pwConfirm")) : m === "422" ? t("pwWeak") : m === "429" ? t("pwMany") : t("failed"));
      if (m === "403" && !byCurrent) reload();
    }
    setBusy(false);
  }
  return (
    <div ref={top} className="scroll-mt-32"><Box icon={<KeyRound className="size-5" />} title={d.has_password ? t("pwChange") : t("pwSet")} sub={d.has_password && d.password_at ? t("pwAt", { d: date(d.password_at) }) : t("pwSetSub")}>
      {ask ? <div className="space-y-3"><Confirm text={d.has_password ? t("pwForgotSub") : t("pwConfirm")} onDone={reload} />{forgot && <button className="text-sm text-muted underline-offset-4 hover:underline" onClick={() => setForgot(false)}>{t("pwRemember")}</button>}</div>
        : <form className="max-w-md space-y-4" onSubmit={(e) => { e.preventDefault(); void save(); }}>
          <input type="email" className="hidden" autoComplete="username" readOnly value={d.email} />
          {byCurrent && <PasswordField label={t("pwCurrent")} value={f.current} autoComplete="current-password" onChange={(current) => setF({ ...f, current })} />}
          <PasswordField label={t("pwNew")} value={f.next} autoComplete="new-password" minLength={8} hint={t("pwHint")} onChange={(next) => setF({ ...f, next })} />
          <PasswordField label={t("pwAgain")} value={f.again} autoComplete="new-password" onChange={(again) => setF({ ...f, again })} />
          {error && <p role="alert" className="rounded-xl bg-red-50 px-4 py-2.5 text-sm text-red-800">{error}</p>}
          <div className="flex flex-wrap items-center gap-4"><button className="btn" disabled={busy || f.next.length < 8 || !f.again}>{busy && <LoaderCircle className="size-5 animate-spin" />}{t("save")}</button>
            {byCurrent && <button type="button" className="text-sm text-brand underline-offset-4 hover:underline" onClick={() => { setForgot(true); setError(null); }}>{t("pwForgot")}</button>}</div>
        </form>}
    </Box></div>
  );
}

function Remove({ d, reload }: { d: Profile; reload: () => void }) {
  const t = useTranslations("profile");
  const [open, setOpen] = useState(false);
  const [sure, setSure] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <Box danger icon={<Trash2 className="size-5" />} title={t("del")} sub={t("delSub")}>
      {!open ? <button className="btn-ghost !text-red-800" onClick={() => setOpen(true)}>{t("del")}</button>
        : !d.fresh ? <div className="space-y-3"><Confirm text={t("delConfirm")} onDone={reload} /><button className="btn-ghost" onClick={() => setOpen(false)}>{t("cancel")}</button></div>
        : <div className="space-y-4">
          <label className="flex items-start gap-3"><input type="checkbox" className="mt-1.5 size-5 shrink-0 accent-red-700" checked={sure} onChange={(e) => setSure(e.target.checked)} /><span>{t("delSure")}</span></label>
          {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
          <div className="flex gap-3"><button className="btn !bg-red-700 hover:!bg-red-800" disabled={!sure} onClick={() => call("/profile/delete", {}).then(() => leave()).catch((e: Error) => { if (e.message === "403") reload(); else setError(t("failed")); })}>{t("delGo")}</button><button className="btn-ghost" onClick={() => { setOpen(false); setSure(false); }}>{t("cancel")}</button></div>
        </div>}
    </Box>
  );
}
