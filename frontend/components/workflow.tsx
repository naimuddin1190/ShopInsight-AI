"use client";

import { BotMessageSquare, ChartPie, Database, FileCheck2, Lightbulb, UserRoundCheck, Users, Warehouse, Workflow as Pipe, type LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { useFmt } from "./shell";

export type WfStats = { interviews: number; messages: number; extractions: number; raw: number; facts: number; open: number; run: string };

type Node = { k: string; icon: LucideIcon; x: number; y: number; stat?: string };

const W = 1200, H = 392, NW = 210, NH = 132;
const TOP = 104, BOT = 318, XS = [115, 385, 655, 925];
const DUR = 9;

/** Does the person want things still? Then the dots don't travel (SMIL ignores the CSS rule). */
function useStill() {
  const [still, setStill] = useState(false);
  useEffect(() => {
    const m = matchMedia("(prefers-reduced-motion: reduce)");
    const on = () => setStill(m.matches);
    on(); m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return still;
}

/**
 * The whole system in one moving picture: a person answers, the AI asks, answers are checked and kept raw,
 * the pipeline turns them into a star schema, and the dashboards read from it. Numbers are the live row counts.
 */
export function WorkflowMap({ s }: { s: WfStats }) {
  const t = useTranslations("wf");
  const { n } = useFmt();
  const still = useStill();
  const nodes: Node[] = [
    { k: "person", icon: Users, x: XS[0], y: TOP, stat: t("sInterviews", { n: n(s.interviews) }) },
    { k: "ai", icon: BotMessageSquare, x: XS[1], y: TOP, stat: t("sMessages", { n: n(s.messages) }) },
    { k: "check", icon: FileCheck2, x: XS[2], y: TOP, stat: t("sFacts", { n: n(s.extractions) }) },
    { k: "raw", icon: Database, x: XS[3], y: TOP, stat: t("sRows", { n: n(s.raw) }) },
    { k: "etl", icon: Pipe, x: XS[3], y: BOT, stat: s.run },
    { k: "star", icon: Warehouse, x: XS[2], y: BOT, stat: t("sFactRows", { n: n(s.facts) }) },
    { k: "dash", icon: ChartPie, x: XS[1], y: BOT, stat: t("sDash") },
    { k: "decide", icon: Lightbulb, x: XS[0], y: BOT, stat: t("sDecide") },
  ];
  // The route the data takes: along the top, down, and back along the bottom.
  const route = `M ${XS[0]} ${TOP} H ${XS[3]} V ${BOT} H ${XS[0]}`;
  const total = (XS[3] - XS[0]) * 2 + (BOT - TOP);
  const at = (i: number) => { const d = i < 4 ? XS[i] - XS[0] : (XS[3] - XS[0]) + (BOT - TOP) + (XS[3] - nodes[i].x); return (d / total) * DUR; };
  const review = { x: 1118, y: (TOP + BOT) / 2 };

  return (
    <div>
      {/* Computer: the picture. */}
      <svg viewBox={`0 0 ${W} ${H}`} className="hidden h-auto w-full lg:block" role="img" aria-label={t("aria")}>
        <defs>
          <marker id="wf-head" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M1 1 L8 5 L1 9" fill="none" stroke="#d97706" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></marker>
          <radialGradient id="wf-dot"><stop offset="0" stopColor="#a7f3d0" /><stop offset="0.5" stopColor="#34d399" /><stop offset="1" stopColor="#34d399" stopOpacity="0" /></radialGradient>
        </defs>
        <text x="8" y="22" className="fill-muted" fontSize="13" fontWeight="700">{t("lane1")}</text>
        <text x="8" y={BOT - NH / 2 - 12} className="fill-muted" fontSize="13" fontWeight="700">{t("lane2")}</text>
        <path d={route} fill="none" stroke="#cfe3dc" strokeWidth="6" strokeLinejoin="round" />
        <path d={route} fill="none" stroke="#13806d" strokeWidth="2.5" strokeLinejoin="round" className="wf-dash" />
        {[0, 1, 2].map((i) => <Chevron key={`t${i}`} x={(XS[i] + XS[i + 1]) / 2} y={TOP} r={0} />)}
        <Chevron x={XS[3]} y={(TOP + BOT) / 2} r={90} />
        {[0, 1, 2].map((i) => <Chevron key={`b${i}`} x={(XS[i] + XS[i + 1]) / 2} y={BOT} r={180} />)}
        <path d={`M ${XS[3] + NW / 2} ${BOT} C ${review.x} ${BOT}, ${review.x} ${BOT}, ${review.x} ${review.y + 30}`} fill="none" stroke="#d97706" strokeWidth="2" strokeDasharray="5 5" className="wf-dash-slow" markerStart="url(#wf-head)" markerEnd="url(#wf-head)" />
        {!still && [0, 1, 2].map((k) => (
          <circle key={k} r="11" fill="url(#wf-dot)">
            <animateMotion dur={`${DUR}s`} begin={`-${(k * DUR) / 3}s`} repeatCount="indefinite" path={route} calcMode="paced" />
          </circle>))}
        {nodes.map((d, i) => (
          <foreignObject key={d.k} x={d.x - NW / 2} y={d.y - NH / 2} width={NW} height={NH}>
            <Card k={d.k} icon={d.icon} n={i + 1} stat={d.stat} delay={at(i)} />
          </foreignObject>))}
        <foreignObject x={review.x - 74} y={review.y - 30} width={148} height={62}>
          <div className="flex h-full flex-col justify-center rounded-2xl bg-amber-50 px-3 ring-1 ring-amber-300">
            <p className="flex items-center gap-1.5 text-xs font-bold text-amber-900"><UserRoundCheck className="size-3.5 shrink-0" />{t("review")}</p>
            <p className="text-[11px] leading-snug text-amber-800">{t("sOpen", { n: n(s.open) })}</p>
          </div>
        </foreignObject>
      </svg>

      {/* Phone: the same steps, one under the other. */}
      <ol className="lg:hidden">
        {nodes.map((d, i) => (
          <li key={d.k}>
            {i === 4 && <p className="mb-2 mt-1 text-xs font-bold text-muted">{t("lane2")}</p>}
            {i === 0 && <p className="mb-2 text-xs font-bold text-muted">{t("lane1")}</p>}
            <Card k={d.k} icon={d.icon} n={i + 1} stat={d.stat} delay={(i / nodes.length) * DUR} />
            {d.k === "etl" && <p className="mt-2 flex items-center gap-1.5 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900 ring-1 ring-amber-300"><UserRoundCheck className="size-3.5 shrink-0" /><b>{t("review")}</b> · {t("sOpen", { n: n(s.open) })}</p>}
            {i < nodes.length - 1 && <span aria-hidden className="relative mx-auto my-1 block h-7 w-0.5 overflow-hidden bg-[#cfe3dc]"><i className="wf-drop absolute left-1/2 size-2 -translate-x-1/2 rounded-full bg-emerald-500" style={{ animationDelay: `${(i * 0.25) % 1.2}s` }} /></span>}
          </li>))}
      </ol>
    </div>
  );
}

function Chevron({ x, y, r }: { x: number; y: number; r: number }) {
  return <path d="M -5 -7 L 4 0 L -5 7" transform={`translate(${x} ${y}) rotate(${r})`} fill="none" stroke="#13806d" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />;
}

function Card({ k, icon: Icon, n: i, stat, delay }: { k: string; icon: LucideIcon; n: number; stat?: string; delay: number }) {
  const t = useTranslations("wf");
  const { n } = useFmt();
  return (
    <div className="wf-node flex h-full flex-col rounded-2xl border border-line bg-white p-3 shadow-sm" style={{ animationDelay: `${(delay % (DUR / 3)).toFixed(2)}s`, animationDuration: `${DUR / 3}s` }}>
      <div className="flex items-center gap-2">
        <span className="wf-icon grid size-8 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand" style={{ animationDelay: `${(delay % (DUR / 3)).toFixed(2)}s`, animationDuration: `${DUR / 3}s` }}><Icon className="size-4" /></span>
        <p className="min-w-0 text-sm font-bold leading-tight"><span className="mr-1 text-[11px] font-semibold text-muted">{n(i)}.</span>{t(`n_${k}`)}</p>
      </div>
      <p className="mt-1.5 line-clamp-2 text-[11.5px] leading-snug text-muted">{t(`d_${k}`)}</p>
      {stat && <p className="mt-auto pt-1 text-xs font-semibold tabular-nums text-brand">{stat}</p>}
    </div>
  );
}
