"use client";

import { MapPinned, MessagesSquare, Users } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useState } from "react";
import { BdMap, MapLegend, MARK } from "@/components/bd-map";
import { useFmt } from "@/components/shell";
import { useLoad } from "@/components/ui";
import type { CountryMap as Data, Meta } from "@/lib/api";

/**
 * Where interviews come from, for anyone signed in: finished interviews per district, nothing else.
 * The person's own districts carry an amber ring, so they can find themselves on the map.
 */
export function CountryMap() {
  const t = useTranslations("cmap");
  const { n, locale } = useFmt();
  const { data } = useLoad<Data>("/map");
  const { data: meta } = useLoad<Meta>("/meta");
  const [mapOk, setMapOk] = useState(true);
  const onMap = useCallback((ok: boolean) => setMapOk(ok), []);
  const [picked, setPicked] = useState<string | null>(null);
  if (!data || !meta) return <section className="card"><div className="h-72 animate-pulse rounded-2xl bg-canvas" /></section>;

  const name = (key: string) => { const d = meta.districts.find((x) => x.key === key); return d ? d[locale] : key; };
  const division = (key: string) => { const dv = meta.districts.find((x) => x.key === key)?.division; const d = meta.divisions.find((x) => x.key === dv); return d ? d[locale] : ""; };
  const value = (key: string) => data.districts[key] ?? 0;
  const tip = (key: string) => `${name(key)}: ${value(key) ? t("ivN", { n: n(value(key)) }) : t("noneYet")}`;
  const ranked = Object.entries(data.districts).sort((a, b) => b[1] - a[1]);
  const max = ranked[0]?.[1] ?? 0;
  const shown = picked ? [[picked, value(picked)] as [string, number]] : ranked.slice(0, 5);
  const stats: [typeof Users, string, string][] = [
    [MessagesSquare, t("interviews"), n(data.total)],
    [Users, t("people"), n(data.people)],
    [MapPinned, t("districts"), `${n(ranked.length)} / ${n(64)}`],
  ];

  return (
    <section className="card">
      <div className="mb-4 flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand"><MapPinned className="size-5" /></span>
        <div className="min-w-0"><h2 className="text-lg font-semibold">{t("title")}</h2><p className="text-sm text-muted">{t("sub")}</p></div>
      </div>
      {data.total === 0 ? <p className="rounded-2xl bg-canvas p-6 text-center text-sm text-muted">{t("empty")}</p> : (
        <div className="grid items-start gap-6 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
          <div>
            {mapOk ? <BdMap value={value} name={name} tip={tip} selected={picked} onPick={setPicked} onReady={onMap} marks={data.mine} />
              : <p className="text-sm text-muted">{t("mapMissing")}</p>}
          </div>
          <div className="space-y-5">
            <dl className="grid grid-cols-3 gap-2">{stats.map(([Icon, k, v]) => (
              <div key={k} className="min-w-0 rounded-2xl bg-canvas p-3">
                <dt className="flex items-start gap-1 text-[11px] leading-tight text-muted"><Icon className="size-3.5 shrink-0" /><span>{k}</span></dt>
                <dd className="mt-1 text-lg font-bold tabular-nums">{v}</dd>
              </div>))}
            </dl>
            <div>
              <div className="mb-2 flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold">{picked ? t("picked") : t("top")}</h3>
                {picked && <button type="button" className="text-xs font-medium text-brand hover:underline" onClick={() => setPicked(null)}>{t("showTop")}</button>}
              </div>
              <ul className="space-y-2.5">{shown.map(([k, v]) => (
                <li key={k}>
                  <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
                    <span className="min-w-0 truncate"><b className="font-medium">{name(k)}</b> <span className="text-xs text-muted">{division(k)}</span></span>
                    <span className="shrink-0 tabular-nums">{v ? t("ivN", { n: n(v) }) : t("noneYet")}</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-canvas"><div className="h-full rounded-full bg-brand" style={{ width: `${max ? Math.max(3, (v / max) * 100) : 0}%` }} /></div>
                </li>))}
              </ul>
              {!picked && <p className="mt-2 text-xs text-muted">{t("tapHint")}</p>}
            </div>
            <div className="space-y-2 border-t border-line pt-4">
              <MapLegend max={max} fmt={n} none={t("zero")} />
              <p className="flex items-start gap-1.5 text-xs text-muted">
                <i className="mt-0.5 size-3 shrink-0 rounded-full ring-2 ring-white" style={{ background: MARK }} />
                {data.mine.length ? t("mine", { list: data.mine.map(name).join(", ") }) : t("mineNone")}
              </p>
              <p className="text-xs text-muted">{t("privacy")}</p>
              {mapOk && <p className="text-[11px] text-muted">{t("source")}</p>}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
