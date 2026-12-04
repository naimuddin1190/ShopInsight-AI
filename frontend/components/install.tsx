"use client";

import { Check, Download, Laptop, MoreVertical, Share, Smartphone, SquarePlus, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useId, useState, useSyncExternalStore } from "react";

type Prompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

// The browser offers installing once, early; keep that offer until someone presses the button.
let offer: Prompt | null = null;
const listeners = new Set<() => void>();
const ping = () => listeners.forEach((f) => f());
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); offer = e as Prompt; ping(); });
  window.addEventListener("appinstalled", () => { offer = null; ping(); });
  if ("serviceWorker" in navigator && (location.protocol === "https:" || ["127.0.0.1", "localhost"].includes(location.hostname))) {
    navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {});
  }
}
const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
const useOffer = () => useSyncExternalStore(subscribe, () => offer, () => null);

type Device = "android" | "ios" | "desktop";
function device(): Device {
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return "ios";
  return /Android/i.test(ua) ? "android" : "desktop";
}
const standalone = () => matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

/** "Download the app": installs the site as an app where the browser allows it, and shows the steps where it does not. */
export function InstallButton({ className = "btn-ghost" }: { className?: string }) {
  const t = useTranslations("install");
  const [open, setOpen] = useState(false);
  return <>
    <button data-install className={className} onClick={() => setOpen(true)}><Download className="size-4" />{t("button")}</button>
    {open && <InstallDialog onClose={() => setOpen(false)} />}
  </>;
}

function InstallDialog({ onClose }: { onClose: () => void }) {
  const t = useTranslations("install");
  const prompt = useOffer();
  const [tab, setTab] = useState<Device>("android");
  const [done, setDone] = useState(false);
  useEffect(() => {
    setTab(device()); // eslint-disable-line react-hooks/set-state-in-effect -- the device is only known in the browser
    setDone(standalone());
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onClose]);

  async function install() {
    if (!prompt) return;
    await prompt.prompt();
    const { outcome } = await prompt.userChoice;
    if (outcome === "accepted") { offer = null; ping(); setDone(true); }
  }
  const steps: Record<Device, [typeof Share, string][]> = {
    android: [[MoreVertical, t("a1")], [SquarePlus, t("a2")], [Check, t("a3")]],
    ios: [[Share, t("i1")], [SquarePlus, t("i2")], [Check, t("i3")]],
    desktop: [[Download, t("d1")], [MoreVertical, t("d2")], [Check, t("d3")]],
  };
  const tabs: [Device, typeof Share, string][] = [["android", Smartphone, "Android"], ["ios", Smartphone, "iPhone"], ["desktop", Laptop, t("computer")]];
  return (
    <div className="fixed inset-0 z-50 grid place-items-end bg-night/50 backdrop-blur-sm sm:place-items-center" role="dialog" aria-modal="true" aria-labelledby="install-title" onClick={onClose}>
      <div className="max-h-[92dvh] w-full overflow-y-auto rounded-t-3xl bg-white p-6 text-left text-ink pb-[calc(1.5rem+env(safe-area-inset-bottom))] shadow-2xl sm:max-w-md sm:rounded-3xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-5 flex items-start gap-4">
          <LogoMark className="size-14 shrink-0" />
          <div className="min-w-0 flex-1"><h2 id="install-title" className="text-xl font-bold">{t("title")}</h2><p className="text-sm text-muted">{t("sub")}</p></div>
          <button className="-m-2 grid size-10 place-items-center rounded-full text-muted hover:bg-canvas" aria-label={t("close")} onClick={onClose}><X className="size-5" /></button>
        </div>
        {done ? <p className="flex items-center gap-3 rounded-2xl bg-brand-soft p-4 font-medium text-brand"><Check className="size-5 shrink-0" />{t("installed")}</p> : <>
          {prompt && <button data-install-now className="btn mb-5 w-full" onClick={() => void install()}><Download className="size-5" />{t("now")}</button>}
          <div className="mb-4 grid grid-cols-3 gap-1 rounded-2xl bg-canvas p-1" role="tablist">{tabs.map(([k, Icon, name]) => (
            <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`flex items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-sm font-semibold transition ${tab === k ? "bg-white text-brand shadow-sm" : "text-muted"}`}><Icon className="size-4" />{name}</button>))}</div>
          <ol className="space-y-3">{steps[tab].map(([Icon, text], i) => (
            <li key={i} className="flex items-center gap-3 rounded-2xl border border-line p-3.5 text-sm"><span className="grid size-9 shrink-0 place-items-center rounded-xl bg-brand-soft font-bold text-brand">{i + 1}</span><span className="flex-1">{text}</span><Icon className="size-5 shrink-0 text-muted" /></li>))}</ol>
          <p className="mt-4 text-xs text-muted">{t("note")}</p></>}
      </div>
    </div>
  );
}

/** The Interviewer-Ai mark: a speech bubble holding a rising chart, what people say turned into numbers. */
export function LogoMark({ className = "size-11", flat = false }: { className?: string; flat?: boolean }) {
  // One id per mark: a page can hold a hidden copy, and a gradient inside a hidden SVG paints nothing elsewhere.
  const g = "si-g" + useId().replace(/[^a-zA-Z0-9]/g, "");
  return (
    <svg viewBox="0 0 512 512" className={className} aria-hidden="true">
      <defs><linearGradient id={g} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#14a085" /><stop offset="1" stopColor="#064a3f" /></linearGradient></defs>
      <rect width="512" height="512" rx="116" fill={flat ? "rgb(255 255 255 / 0.12)" : `url(#${g})`} />
      <path d="M136 132h240a44 44 0 0 1 44 44v132a44 44 0 0 1-44 44H250l-74 58v-58h-40a44 44 0 0 1-44-44V176a44 44 0 0 1 44-44z" fill="#fff" />
      <rect x="166" y="248" width="40" height="64" rx="12" fill="#0b6b5c" />
      <rect x="236" y="208" width="40" height="104" rx="12" fill="#0b6b5c" />
      <rect x="306" y="168" width="40" height="144" rx="12" fill="#f0a23b" />
    </svg>
  );
}
