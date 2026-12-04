"use client";

import { FileDown, LoaderCircle, Printer, Share2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, type ReactNode, type RefObject } from "react";
import { Logo, useFmt } from "./shell";

const A4 = { w: 210, h: 297, margin: 12 };

/** Draws the report the way the screen shows it, block by block, so no line is cut between pages. */
async function makePdf(root: HTMLElement, name: string): Promise<File> {
  const [{ toCanvas }, { jsPDF }] = await Promise.all([import("html-to-image"), import("jspdf")]);
  root.classList.add("exporting");
  try {
    await document.fonts.ready;
    const blocks = [...root.querySelectorAll<HTMLElement>("[data-block]")].filter((b) => !b.parentElement?.closest("[data-block]") && b.offsetParent !== null);
    const pdf = new jsPDF({ unit: "mm", format: "a4", compress: true });
    const width = A4.w - 2 * A4.margin;
    const bottom = A4.h - A4.margin - 6;
    const left = root.getBoundingClientRect().left;
    const mm = width / root.getBoundingClientRect().width; // one screen pixel on paper, the same for every block
    let y = A4.margin;
    const skip = (node: Node) => !(node instanceof HTMLElement && (node.classList.contains("no-print") || node.classList.contains("no-export")));
    // Blocks side by side on screen stay side by side on paper.
    const rows: HTMLElement[][] = [];
    for (const b of blocks) {
      const last = rows.at(-1);
      if (last && Math.abs(last[0].getBoundingClientRect().top - b.getBoundingClientRect().top) < 3) last.push(b); else rows.push([b]);
    }
    for (const row of rows) {
      const shots = await Promise.all(row.map(async (b) => ({ b, c: await toCanvas(b, { pixelRatio: 2, backgroundColor: "#ffffff", filter: skip, cacheBust: false }) })));
      const h = Math.max(...shots.map(({ b }) => b.getBoundingClientRect().height)) * mm;
      if (row.length > 1 || h <= bottom - A4.margin) {
        if (y + h > bottom) { pdf.addPage(); y = A4.margin; }
        for (const { b, c } of shots) {
          const r = b.getBoundingClientRect();
          pdf.addImage(c, "JPEG", A4.margin + (r.left - left) * mm, y, r.width * mm, r.height * mm, undefined, "FAST");
        }
        y += h + 4;
        continue;
      }
      const canvas = shots[0].c;
      // Taller than a page: cut it into page-high slices.
      const perPage = ((bottom - A4.margin) / width) * canvas.width;
      for (let top = 0; top < canvas.height; top += perPage) {
        if (y > A4.margin) { pdf.addPage(); y = A4.margin; }
        const part = document.createElement("canvas");
        part.width = canvas.width;
        part.height = Math.min(perPage, canvas.height - top);
        part.getContext("2d")!.drawImage(canvas, 0, -top);
        const ph = (part.height / part.width) * width; // a tall block fills the page width
        pdf.addImage(part, "JPEG", A4.margin, y, width, ph, undefined, "FAST");
        y += ph + 4;
      }
    }
    const pages = pdf.getNumberOfPages();
    for (let i = 1; i <= pages; i++) {
      pdf.setPage(i);
      pdf.setFontSize(8);
      pdf.setTextColor(120);
      pdf.text(`ShopInsight AI  ·  ${i} / ${pages}`, A4.w / 2, A4.h - 6, { align: "center" });
    }
    return new File([pdf.output("blob")], `${name}.pdf`, { type: "application/pdf" });
  } finally {
    root.classList.remove("exporting");
  }
}

function download(file: File) {
  const url = URL.createObjectURL(file);
  const a = Object.assign(document.createElement("a"), { href: url, download: file.name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** PDF, print and WhatsApp for one report. A phone shares the PDF itself; a computer sends the summary text. */
export function ExportBar({ target, name, summary, dark = false }: { target: RefObject<HTMLElement | null>; name: string; summary: () => string; dark?: boolean }) {
  const t = useTranslations("export");
  const [busy, setBusy] = useState<"pdf" | "wa" | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const cls = dark ? "btn-night" : "btn-ghost";

  async function pdf() {
    if (!target.current) return;
    setBusy("pdf"); setNote(null);
    try { download(await makePdf(target.current, name)); setNote(t("pdfDone")); } catch { setNote(t("failed")); }
    setBusy(null);
  }
  async function whatsapp() {
    if (!target.current) return;
    setBusy("wa"); setNote(null);
    const text = summary();
    try {
      const file = await makePdf(target.current, name);
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: name, text: text.slice(0, 900) }).catch((e: Error) => { if (e.name !== "AbortError") throw e; });
      } else {
        download(file); // a computer cannot hand a file to WhatsApp: the PDF is saved to attach by hand
        window.open(`https://wa.me/?text=${encodeURIComponent(text.slice(0, 3000))}`, "_blank", "noopener,noreferrer");
        setNote(t("waDesk"));
      }
    } catch { setNote(t("failed")); }
    setBusy(null);
  }
  return (
    <div className="no-print flex flex-wrap items-center gap-2">
      <button className={cls} disabled={!!busy} onClick={() => void pdf()}>{busy === "pdf" ? <LoaderCircle className="size-4 animate-spin" /> : <FileDown className="size-4" />}{t("pdf")}</button>
      <button className={cls} disabled={!!busy} onClick={() => window.print()}><Printer className="size-4" />{t("print")}</button>
      <button className={`${cls} ${dark ? "" : "!border-[#25d366]/40 hover:!bg-[#25d366]/10"}`} disabled={!!busy} onClick={() => void whatsapp()}>{busy === "wa" ? <LoaderCircle className="size-4 animate-spin" /> : <Share2 className="size-4 text-[#1da851]" />}WhatsApp</button>
      {note && <span role="status" className={`basis-full text-xs ${dark ? "text-emerald-50/80" : "text-muted"}`}>{note}</span>}
    </div>
  );
}

/** The top of a printed or exported report. Hidden on screen. */
export function ReportHead({ title, sub, children }: { title: string; sub?: string; children?: ReactNode }) {
  const t = useTranslations("export");
  const { time } = useFmt();
  return (
    <div data-block className="only-export border-b-2 border-brand pb-4">
      <div className="flex items-center justify-between gap-4"><Logo /><span className="text-right text-xs text-muted">{t("made")}<br />{time(new Date().toISOString())}</span></div>
      {title && <h1 className="mt-4 text-2xl font-bold">{title}</h1>}
      {sub && <p className="text-muted">{sub}</p>}
      {children}
    </div>
  );
}
