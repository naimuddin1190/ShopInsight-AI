"use client";

import { MapPinned, MessagesSquare } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";
import { BdMap, MapLegend } from "@/components/bd-map";
import { API } from "@/lib/api";

type District = { key: string; bn: string; en: string; division_bn: string; division_en: string; n: number };
type Data = { districts: District[]; total: number };

/**
 * Where interviews come from, for anyone, signed in or not: finished interviews per district, nothing else.
 * Hover or tap a district for its number.
 */
export function CountryMap({ locale }: { locale: "bn" | "en" }) {
  const t = useTranslations("cmap");
  const [data, setData] = useState<Data | null | undefined>(undefined);
  const [mapOk, setMapOk] = useState(true);
  const onMap = useCallback((ok: boolean) => setMapOk(ok), []);
  const [picked, setPicked] = useState<string | null>(null);
  useEffect(() => {
    let gone = false;
    fetch(`${API}/public/map`).then((r) => (r.ok ? r.json() : null)).catch(() => null).then((d) => { if (!gone) setData(d); });
    return () => { gone = true; };
  }, []);
  const fmt = new Intl.NumberFormat(locale === "bn" ? "bn-BD" : "en-US");
  const n = (x: number) => fmt.format(x);
  if (data === undefined) return <div className="h-80 animate-pulse rounded-3xl bg-canvas" />;
  if (data === null) return null;

  const by = new Map(data.districts.map((d) => [d.key, d]));
  const name = (key: string) => by.get(key)?.[locale] ?? key;
  const value = (key: string) => by.get(key)?.n ?? 0;
  const tip = (key: string) => {
    const d = by.get(key);
    return `${name(key)}${d ? ` · ${d[locale === "en" ? "division_en" : "division_bn"]}` : ""}: ${value(key) ? t("ivN", { n: n(value(key)) }) : t("noneYet")}`;
  };
  const ranked = data.districts.filter((d) => d.n > 0).sort((a, b) => b.n - a.n);
  const max = ranked[0]?.n ?? 0;
  const shown = picked ? data.districts.filter((d) => d.key === picked) : ranked.slice(0, 5);

  return (
    <div className="grid items-center gap-8 md:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
      <div>
        {mapOk ? <BdMap value={value} name={name} tip={tip} selected={picked} onPick={setPicked} onReady={onMap} />
          : <p className="text-sm text-muted">{t("mapMissing")}</p>}
      </div>
      <div className="space-y-6">
        <dl className="grid grid-cols-2 gap-3">
          {([[MessagesSquare, t("interviews"), n(data.total)], [MapPinned, t("districts"), `${n(ranked.length)} / ${n(64)}`]] as const).map(([Icon, k, v]) => (
            <div key={k} className="rounded-2xl bg-canvas p-4">
              <dt className="flex items-center gap-1.5 text-xs text-muted"><Icon className="size-4 shrink-0 text-brand" />{k}</dt>
              <dd className="mt-1 text-2xl font-bold tabular-nums">{v}</dd>
            </div>))}
        </dl>
        {data.total === 0 ? <p className="rounded-2xl bg-canvas p-5 text-sm text-muted">{t("empty")}</p> : <div>
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">{picked ? t("picked") : t("top")}</h3>
            {picked && <button type="button" className="text-xs font-medium text-brand hover:underline" onClick={() => setPicked(null)}>{t("showTop")}</button>}
          </div>
          <ul className="space-y-3">{shown.map((d) => (
            <li key={d.key}>
              <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
                <span className="min-w-0 truncate"><b className="font-medium">{d[locale]}</b> <span className="text-xs text-muted">{d[locale === "en" ? "division_en" : "division_bn"]}</span></span>
                <span className="shrink-0 tabular-nums">{d.n ? t("ivN", { n: n(d.n) }) : t("noneYet")}</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-canvas"><div className="h-full rounded-full bg-brand" style={{ width: `${max ? Math.max(3, (d.n / max) * 100) : 0}%` }} /></div>
            </li>))}
          </ul>
        </div>}
        <div className="space-y-2 border-t border-line pt-4">
          <MapLegend max={max} fmt={n} none={t("zero")} />
          <p className="text-xs text-muted">{t("hoverHint")}</p>
          <p className="text-xs text-muted">{t("privacy")}</p>
          {mapOk && <p className="text-[11px] text-muted">{t("source")}</p>}
        </div>
      </div>
    </div>
  );
}
