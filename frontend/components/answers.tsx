"use client";

import { useTranslations } from "next-intl";
import type { Label, Value } from "@/lib/api";
import { useSession } from "./session";
import { useFmt } from "./shell";

/** Names and values in the reader's language. */
export function useWords() {
  const { meta } = useSession();
  const ts = useTranslations("slot");
  const tu = useTranslations("unit");
  const { n, locale } = useFmt();
  const label = (k: string) => meta.labels[k]?.[locale] ?? k;
  const unit = (u: string) => (tu.has(u as "kg") ? tu(u as "kg") : u);
  const slot = (s: string) => { const [p, k] = s.split("."); return k ? `${label(p)}: ${ts(k as "selling")}` : ts(s as "shop_type"); };
  const value = (v: Value | null | undefined, opts?: Record<string, Label>): string => {
    const name = (k: string) => opts?.[k]?.[locale] || opts?.[k]?.[locale === "en" ? "bn" : "en"] || label(k);
    if (!v) return "";
    if (v.minimum != null) {
      const num = v.minimum === v.maximum ? n(v.minimum) : `${n(v.minimum)} – ${n(v.maximum)}`;
      return `${v.is_estimated ? ts("about") + " " : ""}${v.currency ? "৳" : ""}${num}${v.unit ? ` / ${unit(v.unit)}` : ""}`;
    }
    if (v.items) return v.items.map(name).join(", ");
    if (v.item) return name(v.item);
    if (v.answer != null) return ts(v.answer ? "yes" : "no");
    return v.text ?? v.unparsed ?? "";
  };
  /** A value with the word its question implies, such as years or people. */
  const fact = (s: string, v: Value | null | undefined, opts?: Record<string, Label>) => {
    const text = value(v, opts);
    return text && v?.minimum != null && (s === "years_in_business" || s === "daily_customers") ? `${text} ${ts(`${s}_unit`)}` : text;
  };
  return { label, unit, slot, value, fact };
}
