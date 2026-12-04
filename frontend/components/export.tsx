"use client";

import { FileDown, LoaderCircle, Printer } from "lucide-react";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { Logo, useFmt } from "./shell";

const A4 = { w: 210, h: 297, margin: 12 };

/** A file name every app reads the same way. WhatsApp and some phones garble Bangla letters in file names,
 * so the name keeps only English letters and digits; the Bangla title stays inside the PDF itself. */
export function fileName(name: string, kind = "report") {
  const words = name.normalize("NFKD").replace(/[^A-Za-z0-9]+/g, " ").trim().split(/\s+/).filter(Boolean).slice(0, 6);
  const day = new Date().toISOString().slice(0, 10);
  return ["Interviewer-Ai", kind, ...words, day].join("-").slice(0, 90) + ".pdf";
}

/** Draws the report the way the screen shows it, block by block, so no line is cut between pages. */
export async function makePdf(root: HTMLElement, name: string): Promise<File> {
  const [{ toCanvas }, { jsPDF }] = await Promise.all([import("html-to-image"), import("jspdf")]);
  // A phone screen is too narrow for paper: lay the report out at a desk width while it is drawn.
  const narrow = root.getBoundingClientRect().width < 760;
  root.classList.add("exporting");
  if (narrow) root.classList.add("export-wide");
  try {
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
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
    let prev: number | null = null; // where the previous row ended on screen
    const tall = (row: HTMLElement[]) => Math.max(...row.map((b) => b.getBoundingClientRect().height)) * mm;
    for (const [i, row] of rows.entries()) {
      // Keep the space the screen leaves between blocks, within reason.
      const rowTop = Math.min(...row.map((b) => b.getBoundingClientRect().top));
      if (prev !== null && y > A4.margin) y += Math.min(8, Math.max(0, (rowTop - prev) * mm));
      prev = Math.max(...row.map((b) => b.getBoundingClientRect().bottom));
      // A block keeps its own colour (a dark card stays dark); only a see-through block gets white paper.
      const paperOf = (b: HTMLElement) => { const c = getComputedStyle(b).backgroundColor; return c && c !== "rgba(0, 0, 0, 0)" && c !== "transparent" ? c : "#ffffff"; };
      const shots = await Promise.all(row.map(async (b) => ({ b, c: await toCanvas(b, { pixelRatio: 2, backgroundColor: paperOf(b), filter: skip, cacheBust: false }) })));
      const h = Math.max(...shots.map(({ b }) => b.getBoundingClientRect().height)) * mm;
      if (row.length > 1 || h <= bottom - A4.margin) {
        // A heading (data-keep) never ends a page: it moves on with what follows it.
        const next = row[0].hasAttribute("data-keep") && rows[i + 1] ? Math.min(tall(rows[i + 1]), 60) + 8 : 0;
        if (y + h + next > bottom && y > A4.margin) { pdf.addPage(); y = A4.margin; }
        for (const { b, c } of shots) {
          const r = b.getBoundingClientRect();
          pdf.addImage(c, "JPEG", A4.margin + (r.left - left) * mm, y, r.width * mm, r.height * mm, undefined, "FAST");
        }
        y += h;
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
        y += ph;
      }
    }
    const pages = pdf.getNumberOfPages();
    for (let i = 1; i <= pages; i++) {
      pdf.setPage(i);
      pdf.setFontSize(8);
      pdf.setTextColor(120);
      pdf.text(`Interviewer-Ai  ·  ${i} / ${pages}`, A4.w / 2, A4.h - 6, { align: "center" });
    }
    return new File([pdf.output("blob")], fileName(name), { type: "application/pdf" });
  } finally {
    root.classList.remove("exporting", "export-wide");
  }
}

export function download(file: File) {
  const url = URL.createObjectURL(file);
  const a = Object.assign(document.createElement("a"), { href: url, download: file.name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/**
 * PDF, print and WhatsApp for one report. A phone shares the PDF itself; a computer sends the summary text.
 * With `doc`, the paper version is that document, laid out for A4 the same way on every screen.
 */
export function ExportBar({ target, name, summary, dark = false, doc, children }: { target: RefObject<HTMLElement | null>; name: string; summary: () => string; dark?: boolean; doc?: ReactNode; children?: ReactNode }) {
  const t = useTranslations("export");
  const [busy, setBusy] = useState<"pdf" | "wa" | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [host, setHost] = useState<HTMLElement | null>(null);
  const paper = useRef<HTMLDivElement>(null);
  const cls = `${dark ? "btn-night" : "btn-ghost"} max-sm:!px-2`;
  const hasDoc = !!doc;
  useEffect(() => {
    if (!hasDoc) return;
    const el = Object.assign(document.createElement("div"), { className: "print-doc" });
    document.body.append(el);
    setHost(el); // eslint-disable-line react-hooks/set-state-in-effect -- the paper copy lives outside the page
    return () => { el.remove(); };
  }, [hasDoc]);
  const source = () => (doc ? paper.current : target.current);

  async function pdf() {
    const root = source();
    if (!root) return;
    setBusy("pdf"); setNote(null);
    try { download(await makePdf(root, name)); setNote(t("pdfDone")); } catch { setNote(t("failed")); }
    setBusy(null);
  }
  async function whatsapp() {
    const root = source();
    if (!root) return;
    setBusy("wa"); setNote(null);
    const text = summary();
    try {
      const file = await makePdf(root, name);
      if ((await sendToWhatsApp(file, name, text)) === "desk") setNote(t("waDesk"));
    } catch { setNote(t("failed")); }
    setBusy(null);
  }
  function print() {
    if (!doc) return window.print();
    document.body.classList.add("print-doc-mode");
    const done = () => { document.body.classList.remove("print-doc-mode"); window.removeEventListener("afterprint", done); };
    window.addEventListener("afterprint", done);
    window.print();
  }
  return (
    <div className="no-print grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
      <button className={cls} disabled={!!busy} onClick={() => void pdf()}>{busy === "pdf" ? <LoaderCircle className="size-4 animate-spin" /> : <FileDown className="size-4" />}{t("pdf")}</button>
      <button className={cls} disabled={!!busy} onClick={print}><Printer className="size-4" />{t("print")}</button>
      <button className={`${cls} ${dark ? "" : "!border-[#25d366]/40 hover:!bg-[#25d366]/10"}`} disabled={!!busy} onClick={() => void whatsapp()}>{busy === "wa" ? <LoaderCircle className="size-4 animate-spin" /> : <WhatsAppIcon />}WhatsApp</button>
      {children}
      {note && <span role="status" className={`col-span-2 basis-full text-xs ${dark ? "text-emerald-50/80" : "text-muted"}`}>{note}</span>}
      {busy && createPortal(<div role="status" className="fixed inset-0 z-[60] grid place-items-center bg-white/70 backdrop-blur-sm"><span className="flex items-center gap-3 rounded-2xl bg-white px-5 py-4 font-semibold text-ink shadow-xl ring-1 ring-line"><LoaderCircle className="size-5 animate-spin text-brand" />{t("making")}</span></div>, document.body)}
      {host && doc && createPortal(<div ref={paper} className="paper">{doc}</div>, host)}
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

/** The WhatsApp mark for share buttons: a round speech bubble with a phone. */
export function WhatsAppIcon({ className = "size-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path fill="#25d366" d="M12 1.6A10.3 10.3 0 0 0 3.2 17.3L1.8 22.4l5.3-1.4A10.3 10.3 0 1 0 12 1.6z" />
      <path fill="#fff" transform="translate(6.3 6.1) scale(0.5)" d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
    </svg>
  );
}

/** Sends a ready PDF: a phone hands the file to WhatsApp; a computer saves it and opens WhatsApp with the text. */
export async function sendToWhatsApp(file: File, title: string, text: string): Promise<"shared" | "desk"> {
  if (navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file], title, text: text.slice(0, 900) }).catch((e: Error) => { if (e.name !== "AbortError") throw e; });
    return "shared";
  }
  download(file); // a computer cannot hand a file to WhatsApp: the PDF is saved to attach by hand
  window.open(`https://wa.me/?text=${encodeURIComponent(text.slice(0, 3000))}`, "_blank", "noopener,noreferrer");
  return "desk";
}
