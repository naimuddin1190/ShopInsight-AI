"use client";

import { Check, LoaderCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { call, pick, type Detail } from "@/lib/api";
import { makePdf, sendToWhatsApp, WhatsAppIcon } from "./export";
import { useIvSummary } from "./interview-view";
import { PersonReport } from "./person-report";
import { useFmt } from "./shell";

/**
 * WhatsApp from a list row. The first tap loads the interview and draws its PDF off screen. A phone only lets a page
 * hand over a file right after a tap, so when the PDF took too long the button turns green and a second tap sends it.
 */
export function QuickShare({ id, compact }: { id: string; compact?: boolean }) {
  const t = useTranslations("export");
  const { locale } = useFmt();
  const waText = useIvSummary();
  const [state, setState] = useState<"idle" | "making" | "ready" | "failed">("idle");
  const [d, setD] = useState<Detail | null>(null);
  const paper = useRef<HTMLDivElement>(null);
  const ready = useRef<{ file: File; title: string; text: string } | null>(null);

  async function send() {
    const r = ready.current;
    if (!r) return;
    try { await sendToWhatsApp(r.file, r.title, r.text); setState("idle"); } catch { setState("failed"); }
    ready.current = null; setD(null);
  }
  async function start() {
    if (state === "ready") return void send();
    if (state === "making") return;
    setState("making");
    try { setD(await call<Detail>(`/interviews/${encodeURIComponent(id)}`)); } catch { setState("failed"); }
  }
  useEffect(() => {
    if (!d) return;
    let gone = false;
    const run = async () => {
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      if (gone || !paper.current) return;
      try {
        const title = `${d.shop_name} - ${d.topic ? pick(d.topic, locale, "title_") : ""}`;
        ready.current = { file: await makePdf(paper.current, title), title, text: waText(d) };
        if (gone) return;
        // Still inside the tap's short window? Send at once; otherwise wait for a second tap.
        if ((navigator as Navigator & { userActivation?: { isActive: boolean } }).userActivation?.isActive) await send();
        else setState("ready");
      } catch { if (!gone) setState("failed"); }
    };
    void run();
    return () => { gone = true; };
  }, [d]); // eslint-disable-line react-hooks/exhaustive-deps -- runs once per loaded interview

  const label = state === "ready" ? t("send") : state === "failed" ? t("again") : "WhatsApp";
  return (
    <>
      <button type="button" data-wa onClick={() => void start()} aria-live="polite" title={label} aria-label={label}
        className={`act ${state === "ready" ? "act-wa-ready" : "act-wa"} ${compact ? "" : "sm:!px-3"}`}>
        {state === "making" ? <LoaderCircle className="size-4 animate-spin" /> : state === "ready" ? <Check className="size-4" /> : <WhatsAppIcon />}
        <span className={compact ? "sr-only" : "max-sm:sr-only"}>{state === "making" ? t("preparing") : label}</span>
      </button>
      {d && createPortal(<div className="print-doc"><div ref={paper} className="paper"><PersonReport d={d} /></div></div>, document.body)}
    </>
  );
}
