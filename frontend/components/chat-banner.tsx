"use client";

import { Mic, Sparkles, UserRound } from "lucide-react";
import { useTranslations } from "next-intl";

const LINES = ["a1", "h1", "a2", "h2", "a3"] as const;

/** A picture of an interview: the AI and a person talking. The words are an example, and it says so. */
export function ChatBanner({ className = "" }: { className?: string }) {
  const t = useTranslations("welcome");
  return (
    <figure className={`relative overflow-hidden rounded-3xl bg-white/[0.06] p-4 ring-1 ring-white/15 backdrop-blur sm:p-5 ${className}`}>
      <div aria-hidden className="pointer-events-none absolute -right-16 -top-16 size-48 rounded-full bg-emerald-400/20 blur-3xl" />
      <figcaption className="relative mb-4 flex items-center gap-3">
        <span className="relative grid size-10 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-emerald-300 to-teal-600 text-night shadow-lg shadow-emerald-900/40">
          <Sparkles className="size-5" />
          <span className="absolute -bottom-0.5 -right-0.5 size-3 rounded-full bg-emerald-300 ring-2 ring-[#0b3d33]"><span className="absolute inset-0 animate-ping rounded-full bg-emerald-300 motion-reduce:hidden" /></span>
        </span>
        <span className="min-w-0 flex-1 leading-tight">
          <b className="block text-sm text-white">{t("aiName")}</b>
          <span className="text-xs text-emerald-100/70">{t("live")}</span>
        </span>
        <span className="rounded-full bg-amber-300/15 px-2.5 py-1 text-[11px] font-medium text-amber-200 ring-1 ring-amber-200/30">{t("example")}</span>
      </figcaption>
      <ol className="relative space-y-3">
        {LINES.map((k, i) => {
          const ai = k.startsWith("a");
          return (
            <li key={k} className={`chat-in flex items-end gap-2 ${ai ? "" : "flex-row-reverse"}`} style={{ animationDelay: `${0.25 + i * 0.55}s` }}>
              <span className={`grid size-7 shrink-0 place-items-center rounded-full ${ai ? "bg-emerald-300/20 text-emerald-200" : "bg-amber-200/20 text-amber-100"}`}>
                {ai ? <Sparkles className="size-3.5" /> : <UserRound className="size-3.5" />}
              </span>
              <p className={`max-w-[80%] rounded-2xl px-3.5 py-2 text-sm leading-relaxed ${ai ? "rounded-bl-md bg-white/10 text-emerald-50" : "rounded-br-md bg-emerald-400 text-night"}`}>
                <span className="sr-only">{ai ? t("aiName") : t("person")}: </span>{t(k)}
              </p>
            </li>);
        })}
      </ol>
      <div className="relative mt-4 flex items-center gap-3 rounded-2xl bg-black/15 px-3 py-2.5">
        <span className="relative grid size-9 shrink-0 place-items-center rounded-full bg-emerald-400 text-night">
          <Mic className="size-4" />
          <span aria-hidden className="absolute inset-0 animate-ping rounded-full bg-emerald-400/40 motion-reduce:hidden" />
        </span>
        <span aria-hidden className="flex h-6 flex-1 items-center gap-[3px]">
          {Array.from({ length: 28 }, (_, i) => <i key={i} className="wave w-[3px] flex-1 rounded-full bg-emerald-300/70" style={{ animationDelay: `${(i % 7) * 0.11}s`, height: `${30 + ((i * 37) % 60)}%` }} />)}
        </span>
        <span className="hidden text-xs text-emerald-100/70 sm:inline">{t("listening")}</span>
      </div>
    </figure>
  );
}
