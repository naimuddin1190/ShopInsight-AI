"use client";

import { useTranslations } from "next-intl";
import { useEffect, useId, useState } from "react";

/** Example interviews on different topics, one at a time, to show it is not only for shops. */
const EXAMPLES = ["shop", "study", "health", "farm"] as const;

/**
 * A drawn scene for the login page: a shopkeeper answering on the phone, the AI interviewer as a glowing hologram,
 * and the answer travelling between them as chat, voice, chart and cart icons. Everything is drawn here, nothing is a photo.
 */
export function ChatBanner({ className = "" }: { className?: string }) {
  const t = useTranslations("welcome");
  // The page can hold two of these (computer and phone layouts), so every SVG id is made unique.
  const u = "hb" + useId().replace(/[^a-zA-Z0-9]/g, "");
  const [i, setI] = useState(0);
  useEffect(() => { const id = setInterval(() => setI((x) => (x + 1) % EXAMPLES.length), 5200); return () => clearInterval(id); }, []);
  const ex = EXAMPLES[i];
  return (
    <figure className={`relative overflow-hidden rounded-3xl ring-1 ring-white/15 shadow-2xl shadow-black/30 ${className}`}>
      <svg viewBox="0 0 640 440" className="block h-auto w-full" role="img" aria-label={t("sceneAria")}>
        <defs>
          <linearGradient id={`${u}-sky`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#0a2a3f" /><stop offset="1" stopColor="#0d4a4a" /></linearGradient>
          <linearGradient id={`${u}-room`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#2a1a10" /><stop offset="1" stopColor="#3b2414" /></linearGradient>
          <linearGradient id={`${u}-wood`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#8a5a2b" /><stop offset="0.12" stopColor="#6b4320" /><stop offset="1" stopColor="#3f260f" /></linearGradient>
          <linearGradient id={`${u}-holo`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#a5f3fc" stopOpacity="0.95" /><stop offset="0.55" stopColor="#22d3ee" stopOpacity="0.55" /><stop offset="1" stopColor="#0891b2" stopOpacity="0" /></linearGradient>
          <radialGradient id={`${u}-glow`}><stop offset="0" stopColor="#67e8f9" stopOpacity="0.55" /><stop offset="1" stopColor="#67e8f9" stopOpacity="0" /></radialGradient>
          <radialGradient id={`${u}-lamp`}><stop offset="0" stopColor="#fbbf24" stopOpacity="0.35" /><stop offset="1" stopColor="#fbbf24" stopOpacity="0" /></radialGradient>
          <pattern id={`${u}-lines`} width="6" height="6" patternUnits="userSpaceOnUse"><rect width="6" height="2" fill="#ecfeff" opacity="0.18" /></pattern>
          <filter id={`${u}-blur`} x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="6" /></filter>
          <clipPath id={`${u}-body`}><circle cx="500" cy="124" r="30" /><rect x="490" y="148" width="20" height="40" /><path d="M446 214 C450 188 474 182 500 182 C526 182 550 188 554 214 L566 340 L434 340 Z" /></clipPath>
        </defs>

        {/* Room and the night outside */}
        <rect width="640" height="440" fill={`url(#${u}-room)`} />
        <rect x="318" y="22" width="304" height="300" rx="10" fill={`url(#${u}-sky)`} />
        {[[340, 40], [372, 70], [420, 34], [470, 58], [560, 44], [600, 80], [530, 90], [395, 100]].map(([x, y], i) => <circle key={i} className="hb-twinkle" style={{ animationDelay: `${i * 0.4}s` }} cx={x} cy={y} r="1.6" fill="#e0f2fe" />)}
        <g fill="#0b2233">
          <rect x="330" y="200" width="46" height="122" /><rect x="380" y="170" width="40" height="152" /><rect x="572" y="186" width="50" height="136" /><rect x="610" y="150" width="12" height="172" />
        </g>
        <g fill="#fbbf24" opacity="0.75">
          {[[340, 214], [356, 236], [340, 258], [390, 186], [404, 210], [390, 236], [582, 200], [598, 226], [582, 252]].map(([x, y], i) => <rect key={i} x={x} y={y} width="8" height="10" rx="1" />)}
        </g>
        <rect x="318" y="22" width="304" height="300" rx="10" fill="none" stroke="#5b3a1d" strokeWidth="8" />

        {/* Shelves of a corner shop */}
        <circle cx="150" cy="60" r="110" fill={`url(#${u}-lamp)`} />
        {[96, 176, 256].map((y) => <rect key={y} x="14" y={y} width="292" height="8" rx="2" fill="#7a4b22" />)}
        {[
          [24, 56, "#f59e0b"], [56, 52, "#ef4444"], [88, 58, "#eab308"], [120, 50, "#22c55e"], [152, 56, "#f97316"], [184, 52, "#a3e635"], [216, 58, "#fb7185"], [248, 50, "#38bdf8"], [276, 56, "#facc15"],
          [24, 134, "#fde68a"], [58, 130, "#fca5a5"], [92, 136, "#d9f99d"], [126, 128, "#fed7aa"], [160, 134, "#fef3c7"], [194, 130, "#bbf7d0"], [228, 136, "#fecaca"], [262, 130, "#fde68a"],
          [24, 214, "#c2410c"], [60, 210, "#65a30d"], [96, 216, "#b45309"], [132, 210, "#dc2626"], [168, 214, "#ca8a04"], [204, 210, "#15803d"], [240, 216, "#9a3412"], [272, 210, "#a16207"],
        ].map(([x, y, c], i) => {
          return <g key={i}><rect x={x as number} y={y as number} width="26" height={33 + (i % 3) * 3} rx="5" fill={c as string} opacity="0.85" /><rect x={(x as number) + 3} y={y as number} width="20" height="6" rx="2" fill="#000" opacity="0.18" /></g>;
        })}

        {/* The shopkeeper with a phone */}
        <g>
          <path d="M96 440 C96 330 112 280 170 276 C228 280 244 330 244 440 Z" fill="#8fb8de" />
          <path d="M128 440 L132 300 C150 312 190 312 208 300 L212 440 Z" fill="#7c4a24" />
          <path d="M140 288 L134 304 M200 288 L206 304" stroke="#5a3417" strokeWidth="5" strokeLinecap="round" />
          <rect x="158" y="236" width="24" height="44" rx="10" fill="#b9773f" />
          <path d="M150 278 L170 300 L190 278" fill="#dbeafe" />
          <ellipse cx="170" cy="200" rx="38" ry="44" fill="#c68642" />
          <ellipse cx="132" cy="206" rx="7" ry="10" fill="#b9773f" /><ellipse cx="208" cy="206" rx="7" ry="10" fill="#b9773f" />
          <path d="M132 196 C126 150 160 140 178 146 C204 148 214 168 208 196 C204 180 196 170 184 168 C170 176 150 174 140 168 C136 176 134 186 132 196 Z" fill="#1c1410" />
          <ellipse cx="156" cy="202" rx="4" ry="4.5" fill="#1c1410" /><ellipse cx="186" cy="202" rx="4" ry="4.5" fill="#1c1410" />
          <path d="M150 190 Q156 186 162 190 M180 190 Q186 186 192 190" stroke="#1c1410" strokeWidth="3" fill="none" strokeLinecap="round" />
          <path d="M152 222 C160 216 168 218 171 222 C174 218 182 216 190 222 C182 226 160 226 152 222 Z" fill="#1c1410" />
          <path d="M158 230 Q171 240 184 230" stroke="#7a2e12" strokeWidth="3" fill="none" strokeLinecap="round" />
          {/* raised arm and phone */}
          <path d="M214 300 C236 318 246 300 246 268" stroke="#8fb8de" strokeWidth="28" fill="none" strokeLinecap="round" />
          <g className="hb-phone">
            <rect x="230" y="214" width="34" height="58" rx="7" fill="#0f172a" transform="rotate(-12 247 243)" />
            <rect x="234" y="220" width="26" height="44" rx="4" fill="#34d399" opacity="0.9" transform="rotate(-12 247 243)" />
            <circle cx="247" cy="242" r="30" fill="#34d399" opacity="0.18" filter={`url(#${u}-blur)`} />
          </g>
          <circle cx="244" cy="262" r="13" fill="#c68642" />
        </g>

        {/* The answer travelling from the phone to the AI */}
        <path d="M262 228 C268 120 400 70 432 214" fill="none" stroke="#a5f3fc" strokeWidth="2" strokeDasharray="3 8" strokeLinecap="round" className="hb-arc" opacity="0.8" />
        {[
          { x: 280, y: 156, d: 0, icon: <path d="M-9 -7 h18 a3 3 0 0 1 3 3 v9 a3 3 0 0 1 -3 3 h-9 l-6 5 v-5 h-3 a3 3 0 0 1 -3 -3 v-9 a3 3 0 0 1 3 -3 Z M-5 1 h0.1 M0 1 h0.1 M5 1 h0.1" /> },
          { x: 328, y: 108, d: 0.6, icon: <path d="M0 -10 a4 4 0 0 1 4 4 v6 a4 4 0 0 1 -8 0 v-6 a4 4 0 0 1 4 -4 Z M-8 0 a8 8 0 0 0 16 0 M0 8 v4" /> },
          { x: 386, y: 104, d: 1.2, icon: <path d="M-10 9 h20 M-7 9 v-6 M-1 9 v-11 M5 9 v-16 M-9 -3 l6 -5 l5 3 l7 -7" /> },
          { x: 422, y: 150, d: 1.8, icon: <path d="M-11 -8 h4 l4 13 h11 l3 -9 h-16 M-2 10 h0.1 M7 10 h0.1" /> },
        ].map(({ x, y, d, icon }) => (
          <g key={x} className="hb-float" style={{ animationDelay: `${d}s` }}>
            <g transform={`translate(${x} ${y})`}>
              <circle r="22" fill="#0e3a44" stroke="#a5f3fc" strokeWidth="1.6" opacity="0.92" />
              <circle r="22" fill="none" stroke="#67e8f9" strokeWidth="6" opacity="0.15" />
              <g fill="none" stroke="#ecfeff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">{icon}</g>
            </g>
          </g>))}

        {/* The AI interviewer, a hologram */}
        <ellipse cx="500" cy="230" rx="110" ry="140" fill={`url(#${u}-glow)`} />
        <g className="hb-holo">
          <g clipPath={`url(#${u}-body)`}>
            <rect x="420" y="80" width="160" height="270" fill={`url(#${u}-holo)`} />
            <rect x="420" y="80" width="160" height="270" fill={`url(#${u}-lines)`} />
            <rect className="hb-scan" x="420" y="80" width="160" height="14" fill="#ecfeff" opacity="0.35" />
          </g>
          <path d="M469 124 C466 90 534 90 531 124 C524 104 476 104 469 124 Z" fill="#ecfeff" opacity="0.7" /><circle cx="530" cy="100" r="10" fill="#ecfeff" opacity="0.6" />
          <circle cx="490" cy="124" r="3" fill="#0e7490" /><circle cx="512" cy="124" r="3" fill="#0e7490" />
          <path d="M490 138 Q501 146 512 138" stroke="#0e7490" strokeWidth="2.5" fill="none" strokeLinecap="round" />
          <path d="M456 214 C440 226 430 226 420 222" stroke="#a5f3fc" strokeWidth="14" fill="none" strokeLinecap="round" opacity="0.7" />
          <circle cx="418" cy="220" r="9" fill="#cffafe" opacity="0.85" />
          <circle cx="500" cy="124" r="31" fill="none" stroke="#ecfeff" strokeWidth="1.4" opacity="0.7" />
        </g>
        {[0, 1].map((i) => <ellipse key={i} className="hb-ring" style={{ animationDelay: `${i * 1.2}s` }} cx="500" cy="336" rx="86" ry="15" fill="none" stroke="#67e8f9" strokeWidth="2" />)}
        <ellipse cx="500" cy="336" rx="60" ry="9" fill="#67e8f9" opacity="0.35" filter={`url(#${u}-blur)`} />

        {/* Floating answer board */}
        <g className="hb-float" style={{ animationDelay: "0.9s" }}>
          <rect x="548" y="200" width="80" height="92" rx="10" fill="#083344" stroke="#67e8f9" strokeWidth="1.5" opacity="0.92" />
          <rect x="556" y="208" width="40" height="5" rx="2" fill="#a5f3fc" opacity="0.8" />
          {[0, 1, 2, 3, 4].map((i) => <rect key={i} className="hb-bar" style={{ animationDelay: `${i * 0.25}s` }} x={558 + i * 13} y={230} width="8" height="40" rx="2" fill={i === 4 ? "#34d399" : "#22d3ee"} />)}
          <rect x="556" y="276" width="62" height="6" rx="3" fill="#34d399" opacity="0.7" />
        </g>

        {/* Counter with baskets */}
        <rect x="0" y="352" width="640" height="88" fill={`url(#${u}-wood)`} />
        <ellipse cx="62" cy="356" rx="56" ry="16" fill="#a16207" />
        {[[30, 346], [50, 340], [72, 344], [92, 348], [40, 352], [64, 352], [86, 354]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="11" fill={i % 2 ? "#b91c1c" : "#dc2626"} />)}
        <path d="M14 360 Q62 392 110 360 L104 392 Q62 410 20 392 Z" fill="#854d0e" />
        <ellipse cx="300" cy="356" rx="46" ry="13" fill="#a16207" />
        {[[270, 346, -20], [292, 340, 0], [316, 344, 20], [300, 350, 10]].map(([x, y, r], i) => <ellipse key={i} cx={x} cy={y} rx="16" ry="8" transform={`rotate(${r} ${x} ${y})`} fill={i % 2 ? "#4d7c0f" : "#65a30d"} />)}
        <path d="M256 360 Q300 386 344 360 L338 388 Q300 402 262 388 Z" fill="#854d0e" />
      </svg>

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
