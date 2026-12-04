"use client";

import { CircleAlert, CircleCheck, Info, LoaderCircle, RefreshCw, TriangleAlert, X, type LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { call } from "@/lib/api";
import { useSession } from "./session";

/** Loads one path. A slow answer for an old path never replaces a newer one. */
export function useLoad<T>(path: string) {
  const [state, setState] = useState<{ path: string; data: T | null; error: string | null }>({ path, data: null, error: null });
  const [again, setAgain] = useState(0);
  useEffect(() => {
    let gone = false;
    call<T>(path).then((data) => { if (!gone) setState({ path, data, error: null }); })
      .catch((e: Error) => { if (!gone) setState((s) => ({ path, data: s.path === path ? s.data : null, error: e.message })); });
    return () => { gone = true; };
  }, [path, again]);
  const reload = useCallback(() => setAgain((x) => x + 1), []);
  return { data: state.data, error: state.error, stale: state.path !== path, reload };
}

export function Loading({ error, retry }: { error?: string | null; retry?: () => void }) {
  const t = useTranslations("app");
  if (error) return <Notice tone="error" title={error === "404" ? t("notFound") : t("errorTitle")} action={error !== "404" && retry ? <button className="btn !py-2 text-sm" onClick={retry}><RefreshCw className="size-4" />{t("retry")}</button> : undefined}>{error === "404" ? null : t("error")}</Notice>;
  return <div role="status" className="grid place-items-center gap-3 py-20 text-muted"><LoaderCircle className="size-8 animate-spin text-brand" />{t("loading")}</div>;
}

const NOTICE: Record<"error" | "warn" | "info" | "success", { box: string; chip: string; Icon: LucideIcon; role: "alert" | "status" | "note" }> = {
  error: { box: "border-red-200 bg-red-50/80 text-red-950", chip: "bg-red-100 text-red-700", Icon: CircleAlert, role: "alert" },
  warn: { box: "border-amber-200 bg-amber-50/80 text-amber-950", chip: "bg-amber-100 text-amber-700", Icon: TriangleAlert, role: "status" },
  info: { box: "border-sky-200 bg-sky-50/80 text-sky-950", chip: "bg-sky-100 text-sky-700", Icon: Info, role: "note" },
  success: { box: "border-emerald-200 bg-brand-soft/70 text-emerald-950", chip: "bg-emerald-100 text-brand", Icon: CircleCheck, role: "status" },
};

/** Every message box in the app: errors, warnings, notes and success, in one look. */
export function Notice({ tone = "info", title, children, action, onClose, compact, icon, className = "" }: {
  tone?: keyof typeof NOTICE; title?: ReactNode; children?: ReactNode; action?: ReactNode; onClose?: () => void; compact?: boolean; icon?: LucideIcon; className?: string;
}) {
  const t = useTranslations("app");
  const s = NOTICE[tone];
  const Icon = icon ?? s.Icon;
  return (
    <div role={s.role} className={`notice flex items-start gap-3 rounded-2xl border ${compact ? "px-3 py-2.5 text-sm" : "p-4"} ${s.box} ${className}`}>
      <span className={`grid shrink-0 place-items-center rounded-xl ${compact ? "size-7" : "size-9"} ${s.chip}`}><Icon className={compact ? "size-4" : "size-5"} /></span>
      <div className={`min-w-0 flex-1 ${compact ? "" : "pt-1.5"} ${title ? "" : compact ? "pt-1" : ""}`}>
        {title && <p className="font-semibold leading-snug">{title}</p>}
        {children && <div className={`${title ? "mt-0.5 opacity-85" : ""} ${compact ? "" : "text-sm"} leading-relaxed`}>{children}</div>}
        {action && <div className="mt-3 flex flex-wrap gap-2">{action}</div>}
      </div>
      {onClose && <button type="button" className="no-print -mr-1 -mt-1 grid size-8 shrink-0 place-items-center rounded-lg opacity-60 transition hover:bg-black/5 hover:opacity-100" aria-label={t("close")} onClick={onClose}><X className="size-4" /></button>}
    </div>
  );
}

type Ask = { title: string; body?: string; ok: string; danger?: boolean };
/** A styled yes/no box in place of window.confirm. Render `dialog` once; `confirm()` resolves true or false. */
export function useConfirm() {
  const t = useTranslations("app");
  const [ask, setAsk] = useState<(Ask & { done: (v: boolean) => void }) | null>(null);
  const id = useId();
  const okRef = useRef<HTMLButtonElement>(null);
  const confirm = useCallback((a: Ask) => new Promise<boolean>((done) => setAsk({ ...a, done })), []);
  const close = useCallback((v: boolean) => setAsk((a) => { a?.done(v); return null; }), []);
  useEffect(() => {
    if (!ask) return;
    okRef.current?.focus();
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") close(false); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [ask, close]);
  const dialog = ask && typeof document !== "undefined" ? createPortal(
    <div className="fixed inset-0 z-[70] grid place-items-end bg-night/50 p-0 backdrop-blur-sm sm:place-items-center sm:p-4" role="alertdialog" aria-modal="true" aria-labelledby={`${id}-t`} aria-describedby={ask.body ? `${id}-b` : undefined} onClick={() => close(false)}>
      <div className="pop-in w-full max-w-md rounded-t-3xl bg-white p-6 text-ink shadow-2xl sm:rounded-3xl" onClick={(e) => e.stopPropagation()}>
        <span className={`mb-4 grid size-12 place-items-center rounded-2xl ${ask.danger ? "bg-red-100 text-red-700" : "bg-brand-soft text-brand"}`}>{ask.danger ? <TriangleAlert className="size-6" /> : <Info className="size-6" />}</span>
        <h2 id={`${id}-t`} className="text-lg font-bold leading-snug">{ask.title}</h2>
        {ask.body && <p id={`${id}-b`} className="mt-1.5 text-sm leading-relaxed text-muted">{ask.body}</p>}
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" className="btn-ghost justify-center" onClick={() => close(false)}>{t("cancel")}</button>
          <button type="button" ref={okRef} data-confirm-ok className={`${ask.danger ? "btn-danger" : "btn"} justify-center`} onClick={() => close(true)}>{ask.ok}</button>
        </div>
      </div>
    </div>, document.body) : null;
  return { confirm, dialog };
}

const TONES = { good: "bg-brand-soft text-brand", warn: "bg-amber-100 text-amber-900", bad: "bg-red-100 text-red-800", plain: "bg-canvas text-muted" };
export function Badge({ tone = "plain", children }: { tone?: keyof typeof TONES; children: ReactNode }) {
  return <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ${TONES[tone]}`}>{children}</span>;
}

export function StatusBadge({ status }: { status: string }) {
  const t = useTranslations("status");
  return <Badge tone={status === "completed" ? "good" : status === "asking" ? "warn" : "plain"}>{t(status as "asking")}</Badge>;
}

/** Hides researcher pages. The server refuses the data on its own; this only avoids an empty page. */
export function AdminOnly({ children }: { children: ReactNode }) {
  const t = useTranslations("app");
  const { me } = useSession();
  const router = useRouter();
  if (me.role === "admin") return children;
  return <div className="card text-center"><p className="mb-4">{t("noAccess")}</p><button className="btn" onClick={() => router.replace("/")}>{t("home")}</button></div>;
}

/** One colour per topic, the same everywhere, so a glance tells which study an interview belongs to. */
export const TOPIC_COLORS = ["#0f8f77", "#e8702a", "#4f5bd5", "#d6457a", "#b7860b", "#1f8dd6", "#8e4ec6", "#3f9142", "#c2410c", "#0e7490"];
export function topicColor(id: string | undefined, order: string[]) {
  const i = id ? order.indexOf(id) : -1;
  return TOPIC_COLORS[(i < 0 ? 0 : i) % TOPIC_COLORS.length];
}
