"use client";

import { useLocale } from "next-intl";
import { useEffect, useRef } from "react";

type Gsi = { accounts: { id: {
  initialize(o: { client_id: string; callback: (r: { credential: string }) => void }): void;
  renderButton(el: HTMLElement, o: Record<string, string>): void;
} } };
let script: Promise<Gsi> | null = null;
const load = () => (script ??= new Promise<Gsi>((resolve, reject) => {
  const s = document.createElement("script");
  s.src = "https://accounts.google.com/gsi/client";
  s.async = true;
  s.onload = () => resolve((window as unknown as { google: Gsi }).google);
  s.onerror = () => { script = null; s.remove(); reject(new Error("blocked")); };
  document.head.append(s);
}));

/** Google's own button. It hands back a signed token that only our server may trust. */
export function GoogleButton({ clientId, onToken, onBlocked }: { clientId: string; onToken: (t: string) => void; onBlocked: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const locale = useLocale();
  const now = useRef({ onToken, onBlocked });
  useEffect(() => { now.current = { onToken, onBlocked }; });
  useEffect(() => {
    let gone = false;
    load().then((g) => {
      const el = box.current;
      if (gone || !el) return;
      g.accounts.id.initialize({ client_id: clientId, callback: (r) => now.current.onToken(r.credential) });
      el.replaceChildren();
      g.accounts.id.renderButton(el, { type: "standard", theme: "outline", size: "large", shape: "pill", text: "continue_with", locale, width: String(Math.min(360, el.clientWidth || 320)) });
    }).catch(() => { if (!gone) now.current.onBlocked(); });
    return () => { gone = true; };
  }, [clientId, locale]);
  return <div ref={box} className="min-h-11 w-full [color-scheme:light]" />;
}
