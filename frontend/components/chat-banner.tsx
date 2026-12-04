"use client";

import { useTranslations } from "next-intl";
import Image from "next/image";
import { useEffect, useId, useState } from "react";

/** Where the glowing lines run in the photo, from each person's phone to the AI (photo pixels, 1312 x 816). */
const ROUTES = [
  "M226 470 C320 446 470 470 600 408",
  "M492 446 C540 440 590 428 640 402",
  "M874 468 C846 424 790 392 712 384",
  "M1106 452 C1010 470 930 520 884 472 C852 430 790 392 714 386",
];

/** Example interviews on different topics, one at a time, to show it is not only for shops. */
const EXAMPLES = ["shop", "study", "health", "farm"] as const;

/**
 * The login picture: people of every kind answering on their phones and the AI interviewer in the middle.
 * The picture was made with Gemini; the moving light over it is drawn here.
 */
export function ChatBanner({ className = "" }: { className?: string }) {
  const t = useTranslations("welcome");
  // The page can hold two of these (computer and phone layouts), so every SVG id is made unique.
  const u = "hb" + useId().replace(/[^a-zA-Z0-9]/g, "");
  const [i, setI] = useState(0);
  useEffect(() => { const id = setInterval(() => setI((x) => (x + 1) % EXAMPLES.length), 5200); return () => clearInterval(id); }, []);
  const ex = EXAMPLES[i];
  const [still, setStill] = useState(false);
  useEffect(() => { const m = matchMedia("(prefers-reduced-motion: reduce)"); const on = () => setStill(m.matches); on(); m.addEventListener("change", on); return () => m.removeEventListener("change", on); }, []);
  return (
    <figure className={`relative overflow-hidden rounded-3xl ring-1 ring-white/15 shadow-2xl shadow-black/30 ${className}`}>
      <div className="overflow-hidden"><div className="hb-zoom relative">
        <Image src="/login-scene.webp" alt={t("sceneAria")} width={1312} height={816} priority sizes="(min-width: 1024px) 45vw, 100vw" className="block h-auto w-full" />
        {/* Light over the photo: answers travel from each phone to the AI, the AI and its icons glow, the lamps flicker. */}
        <svg viewBox="0 0 1312 816" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden>
          <defs>
            <radialGradient id={`${u}-dot`}><stop offset="0" stopColor="#ecfeff" /><stop offset="0.35" stopColor="#67e8f9" /><stop offset="1" stopColor="#22d3ee" stopOpacity="0" /></radialGradient>
            <radialGradient id={`${u}-halo`}><stop offset="0" stopColor="#67e8f9" stopOpacity="0.55" /><stop offset="1" stopColor="#67e8f9" stopOpacity="0" /></radialGradient>
            <radialGradient id={`${u}-lamp`}><stop offset="0" stopColor="#fde68a" stopOpacity="0.8" /><stop offset="1" stopColor="#fbbf24" stopOpacity="0" /></radialGradient>
          </defs>
          <ellipse className="hb-pulse" cx="662" cy="370" rx="130" ry="120" fill={`url(#${u}-halo)`} />
          {[[600, 250], [560, 316], [736, 250], [772, 325]].map(([x, y], k) => <circle key={k} className="hb-pulse" style={{ animationDelay: `${k * 0.5}s` }} cx={x} cy={y} r="34" fill={`url(#${u}-halo)`} />)}
          {[[458, 312], [936, 300]].map(([x, y], k) => <circle key={k} className="hb-flicker" style={{ animationDelay: `${k * 0.9}s` }} cx={x} cy={y} r="28" fill={`url(#${u}-lamp)`} />)}
          {!still && ROUTES.map((d, k) => [0, 1].map((j) => (
            <circle key={`${k}-${j}`} r="9" fill={`url(#${u}-dot)`}>
              <animateMotion dur="3.2s" begin={`-${(k * 0.7 + j * 1.6).toFixed(1)}s`} repeatCount="indefinite" path={d} calcMode="paced" />
            </circle>)))}
        </svg>
      </div></div>

      <span className="absolute left-3 top-3 rounded-full bg-black/45 px-2.5 py-0.5 text-[11px] font-medium text-amber-200 ring-1 ring-amber-200/30 backdrop-blur sm:left-4 sm:top-4">{t("example")}</span>
      {/* Two lines of an example interview under the scene */}
      <figcaption className="flex flex-col gap-2 bg-[#06201b] p-3 sm:p-4" aria-live="off">
        <span className="self-center rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] text-emerald-100/80">{t("topic")}: {t(`t_${ex}`)}</span>
        <p key={`a${ex}`} className="chat-in max-w-[88%] self-start rounded-2xl rounded-tl-md bg-cyan-950 px-3 py-1.5 text-xs leading-relaxed text-cyan-50 ring-1 ring-cyan-300/40 sm:text-sm" style={{ animationDelay: "0.3s" }}><span className="sr-only">{t("aiName")}: </span>{t(`q_${ex}`)}</p>
        <p key={`h${ex}`} className="chat-in max-w-[80%] self-end rounded-2xl rounded-tr-md bg-emerald-400 px-3 py-1.5 text-xs leading-relaxed text-night sm:text-sm" style={{ animationDelay: "1.3s" }}><span className="sr-only">{t("person")}: </span>{t(`r_${ex}`)}</p>
        <span aria-hidden className="flex justify-center gap-1.5 pt-1">{EXAMPLES.map((k) => <i key={k} className={`h-1.5 rounded-full transition-all ${k === ex ? "w-5 bg-emerald-300" : "w-1.5 bg-white/25"}`} />)}</span>
      </figcaption>
    </figure>
  );
}
