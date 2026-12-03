"use client";

import { LoaderCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type ReactNode } from "react";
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
  if (error) return <div role="alert" className="card text-center"><p className="mb-4">{error === "404" ? t("notFound") : t("error")}</p>{error !== "404" && retry && <button className="btn" onClick={retry}>{t("retry")}</button>}</div>;
  return <div role="status" className="grid place-items-center gap-3 py-20 text-muted"><LoaderCircle className="size-8 animate-spin text-brand" />{t("loading")}</div>;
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
