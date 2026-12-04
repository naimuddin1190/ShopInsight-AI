"use client";

import { ArrowRight, BellRing, CircleCheck, ClipboardCheck, Clock3, Hourglass, Layers, MapPinned, Mic, MessagesSquare, Minus, Percent, TrendingDown, TrendingUp, Trophy, UserPlus, Users, type LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useCallback, useRef, useState } from "react";
import { useSample } from "@/components/admin";
import { useWords } from "@/components/answers";
import { BdMap, MapLegend } from "@/components/bd-map";
import { Bars, C, ComboChart, Donut, Hours, Legend } from "@/components/charts";
import { ExportBar, ReportHead } from "@/components/export";
import { useFmt } from "@/components/shell";
import { Loading, Notice, useLoad } from "@/components/ui";
import { pick, type Insights, type Meta } from "@/lib/api";

const PERIODS = [7, 30, 90, 0] as const;

export default function Analytics() {
  const t = useTranslations("insights");
  const { n, pct, date, locale } = useFmt();
  const { label } = useWords();
  const sample = useSample();
  const box = useRef<HTMLDivElement>(null);
  const [days, setDays] = useState<(typeof PERIODS)[number]>(30);
  const [picked, setPicked] = useState<string | null>(null);
  const [mapOk, setMapOk] = useState(true);
  const onMap = useCallback((ok: boolean) => setMapOk(ok), []);
  const { data: a, error, reload, stale } = useLoad<Insights>(`/insights?days=${days}&include_sample=${sample}`);
  const { data: meta } = useLoad<Meta>("/meta");
  if (!a) return <Loading error={error} retry={reload} />;

  const k = a.kpi;
  const period = days ? t("lastDays", { n: n(days) }) : t("allTime");
  const division = (key: string) => { const d = meta?.divisions.find((x) => x.key === key); return d ? d[locale] : key; };
  const dist = new Map(a.districts.map((d) => [d.key, d]));
  const covered = a.districts.filter((d) => d.interviews > 0 && d.key !== "other");
  const top = [...covered].sort((x, y) => y.interviews - x.interviews).slice(0, 8);
  const maxDist = Math.max(0, ...a.districts.map((d) => d.interviews));
  const sum = (xs: { n: number }[]) => xs.reduce((s, x) => s + x.n, 0);
  const monthFmt = new Intl.DateTimeFormat(locale === "bn" ? "bn-BD" : "en-GB", { month: "short", year: "2-digit" });
  const dayFmt = new Intl.DateTimeFormat(locale === "bn" ? "bn-BD" : "en-GB", { day: "numeric", month: "short" });
  const keyLabel = (key: string, short: boolean) => (a.monthly ? monthFmt.format(new Date(key + "-01")) : short ? dayFmt.format(new Date(key)) : date(key));
  const hour = (h: number) => (locale === "bn" ? `${n(h)}টা` : `${String(h).padStart(2, "0")}:00`);
  const tiles: [string, string, number | null, number | null, LucideIcon, boolean?][] = [
    [t("k_interviews"), n(k.interviews.now), k.interviews.now, k.interviews.prev, MessagesSquare],
    [t("k_completed"), n(k.completed.now), k.completed.now, k.completed.prev, CircleCheck],
    [t("k_rate"), pct(k.rate.now), k.rate.now, k.rate.prev, Percent, true],
    [t("k_people"), n(k.people.now), k.people.now, k.people.prev, Users],
    [t("k_newUsers"), n(k.new_users.now), k.new_users.now, k.new_users.prev, UserPlus],
    [t("k_districts"), `${n(k.districts.now)} / ${n(64)}`, k.districts.now, k.districts.prev, MapPinned],
  ];
  const statusColor: Record<string, string> = { completed: C.brand, asking: C.accent, consent: "#b8c4c0" };
  const modeColor: Record<string, string> = { voice: C.brand, text: C.light };
  const langColor: Record<string, string> = { bn: C.brand, en: C.accent, auto: C.light };
  const att = a.attention;
  const alerts = (att.review > 0 ? 1 : 0) + att.stalled_count + att.small.length;
  const summary = () => [`*Interviewer-Ai · ${t("title")}*`, period, "",
    ...tiles.map(([name, v]) => `• ${name}: ${v}`), "",
    ...(top.length ? [`*${t("topDistricts")}*`, ...top.slice(0, 5).map((d, i) => `${n(i + 1)}. ${label(d.key)}: ${n(d.interviews)}`), ""] : []),
    ...(a.topics.length ? [`*${t("topics")}*`, ...a.topics.slice(0, 5).map((x) => `• ${pick(x, locale, "title_")}: ${n(x.completed)} / ${n(x.interviews)}`), ""] : []),
    t("waFoot")].join("\n");

  return (
    <div ref={box} className={`space-y-5 transition-opacity ${stale ? "opacity-60" : ""}`}>
      <ReportHead title={t("title")} sub={period} />
      <div className="card flex flex-wrap items-center gap-3 !p-3 sm:!p-4">
        <div role="tablist" aria-label={t("period")} className="no-print flex flex-wrap gap-1 rounded-2xl bg-canvas p-1">
          {PERIODS.map((d) => <button key={d} role="tab" aria-selected={days === d} onClick={() => setDays(d)}
            className={`rounded-xl px-3.5 py-1.5 text-sm font-semibold transition ${days === d ? "bg-white text-brand shadow-sm ring-1 ring-line" : "text-muted hover:text-ink"}`}>{d ? t("days", { n: n(d) }) : t("allTime")}</button>)}
        </div>
        <p className="mr-auto text-sm text-muted">{a.start ? `${date(a.start)} – ${date(a.today)}` : t("allNote")}</p>
        <ExportBar target={box} name={`${t("title")} - ${period}`} summary={summary} />
      </div>

      <div data-block className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-6">{tiles.map(([name, v, now, prev, Icon, isRate]) => (
        <div key={name} className="card flex flex-col gap-2 !p-4">
          <span className="flex items-center gap-2 text-xs font-medium text-muted"><span className="grid size-8 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand"><Icon className="size-4" /></span><span className="leading-tight">{name}</span></span>
          <span className="font-display text-2xl font-bold tabular-nums leading-tight sm:text-3xl">{v}</span>
          {days > 0 && <Delta now={now} prev={prev} rate={isRate} />}
        </div>))}</div>

      {!k.interviews.now && <Notice tone="info" title={t("emptyTitle")}>{t("empty")}</Notice>}

      <div className="grid gap-5 lg:grid-cols-3">
        <section data-block className="card min-w-0 lg:col-span-2">
          <Head title={t("trend")} sub={a.monthly ? t("perMonth") : t("perDay")}><Legend items={[[t("started"), C.light, "bar"], [t("completed"), C.brand, "line"]]} /></Head>
          <ComboChart rows={a.series.map((r) => ({ key: r.key, bar: r.started, line: r.completed }))} label={keyLabel} bar={t("started")} line={t("completed")} fmt={n} />
        </section>
        <section data-block className="card min-w-0">
          <Head title={t("status")} sub={t("statusSub")} />
          {sum(a.status) ? <Donut total={n(sum(a.status))} caption={t("k_interviews")} items={a.status.map((s) => ({ key: s.key, label: t(`st_${s.key}` as "st_completed"), value: s.n, color: statusColor[s.key] ?? C.muted }))} /> : <Empty />}
        </section>
      </div>

      <div className="grid gap-5 lg:grid-cols-5">
        <section data-block className="card min-w-0 lg:col-span-3">
          <Head title={t("map")} sub={t("mapSub", { n: n(covered.length) })}><MapLegend max={maxDist} fmt={n} none={t("none")} /></Head>
          <div className="grid items-start gap-5 sm:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
            {mapOk ? <BdMap value={(key) => dist.get(key)?.interviews ?? 0} name={label} selected={picked} onPick={setPicked} onReady={onMap}
              tip={(key) => { const d = dist.get(key); return `${label(key)} · ${division(d?.division ?? "")}: ${n(d?.interviews ?? 0)} ${t("ivShort")}, ${n(d?.completed ?? 0)} ${t("doneShort")}`; }} />
              : <Bars rows={a.divisions.map((d) => ({ key: d.key, label: division(d.key), value: d.interviews }))} fmt={n} />}
            <div className="min-w-0">
              <p className="mb-3 text-sm font-semibold">{t("topDistricts")}</p>
              {top.length ? <ol className="space-y-1">{top.map((d, i) => (
                <li key={d.key}><button onMouseEnter={() => setPicked(d.key)} onFocus={() => setPicked(d.key)} onClick={() => setPicked(picked === d.key ? null : d.key)}
                  className={`flex w-full items-center gap-3 rounded-xl px-2 py-1.5 text-left text-sm transition ${picked === d.key ? "bg-brand-soft" : "hover:bg-canvas"}`}>
                  <span className={`grid size-6 shrink-0 place-items-center rounded-full text-xs font-bold ${i < 3 ? "bg-brand text-white" : "bg-canvas text-muted"}`}>{n(i + 1)}</span>
                  <span className="min-w-0 flex-1"><span className="block truncate font-medium">{label(d.key)}</span><span className="block truncate text-xs text-muted">{division(d.division)}</span></span>
                  <b className="tabular-nums">{n(d.interviews)}</b></button></li>))}</ol> : <Empty />}
              {picked && dist.get(picked) && <Link href={`/admin/interviews?district=${picked}`} className="no-print mt-3 inline-flex items-center gap-1 text-sm font-semibold text-brand">{t("openDistrict", { name: label(picked) })}<ArrowRight className="size-4" /></Link>}
            </div>
          </div>
          {!mapOk && <p className="mt-3 text-xs text-muted">{t("mapMissing")}</p>}
          {mapOk && <p className="mt-3 text-[11px] text-muted">{t("mapSource")}</p>}
        </section>
        <section data-block className="card min-w-0 lg:col-span-2">
          <Head title={t("divisions")} sub={t("divisionsSub")} />
          <Bars rows={[...a.divisions].sort((x, y) => y.interviews - x.interviews).map((d) => ({ key: d.key, label: division(d.key), value: d.interviews }))} fmt={n} />
        </section>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <section data-block className="card min-w-0 !p-0 lg:col-span-2">
          <div className="px-5 pt-5 sm:px-6 sm:pt-6"><Head title={t("topics")} sub={t("topicsSub")} /></div>
          {a.topics.length ? <div className="overflow-x-auto"><table className="w-full min-w-[32rem] text-sm">
            <thead><tr className="border-y border-line bg-canvas/60 text-left text-xs uppercase tracking-wide text-muted">
              <th className="px-5 py-2.5 font-semibold sm:px-6">{t("topic")}</th><th className="px-3 py-2.5 text-right font-semibold">{t("k_interviews")}</th><th className="px-3 py-2.5 text-right font-semibold">{t("completed")}</th><th className="px-3 py-2.5 font-semibold">{t("k_rate")}</th><th className="px-5 py-2.5 font-semibold sm:px-6">{t("last")}</th></tr></thead>
            <tbody>{a.topics.map((x) => { const r = x.interviews ? x.completed / x.interviews : 0; return (
              <tr key={x.id} className="border-b border-line last:border-0 hover:bg-brand-soft/30">
                <td className="max-w-[16rem] px-5 py-3 sm:px-6"><Link href={x.id === "shop" ? "/admin" : `/admin?topic=${x.id}`} className="flex items-center gap-2 font-medium hover:text-brand"><Layers className="size-4 shrink-0 text-brand" /><span className="truncate">{pick(x, locale, "title_")}</span></Link></td>
                <td className="px-3 py-3 text-right tabular-nums">{n(x.interviews)}</td><td className="px-3 py-3 text-right font-semibold tabular-nums">{n(x.completed)}</td>
                <td className="px-3 py-3"><span className="flex items-center gap-2"><span className="h-1.5 w-16 rounded-full bg-canvas"><span className="block h-full rounded-full bg-brand" style={{ width: `${r * 100}%` }} /></span><span className="text-xs tabular-nums text-muted">{pct(r)}</span></span></td>
                <td className="whitespace-nowrap px-5 py-3 text-muted sm:px-6">{date(x.last)}</td></tr>); })}</tbody></table></div> : <div className="p-6"><Empty /></div>}
        </section>
        <section data-block className="card min-w-0 space-y-6">
          <div><Head title={t("modes")} sub={t("modesSub")} />
            {sum(a.modes) ? <Donut size={124} total={n(sum(a.modes))} caption={t("k_interviews")} items={a.modes.map((m) => ({ key: m.key, label: t(`m_${m.key}` as "m_voice"), value: m.n, color: modeColor[m.key] ?? C.muted }))} /> : <Empty />}</div>
          <div><p className="mb-2 text-sm font-semibold">{t("languages")}</p>
            {sum(a.languages) ? <Split items={a.languages.map((l) => ({ key: l.key, label: t(`l_${l.key}` as "l_bn"), value: l.n, color: langColor[l.key] ?? C.muted }))} /> : <Empty />}</div>
        </section>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <section data-block className="card min-w-0">
          <Head title={t("hours")} sub={t("hoursSub")}><Clock3 className="size-5 text-muted" /></Head>
          <Hours data={a.hours} fmt={n} label={hour} />
          {Math.max(...a.hours) > 0 && <p className="mt-3 text-sm">{t("busiest", { h: hour(a.hours.indexOf(Math.max(...a.hours))) })}</p>}
        </section>
        <section data-block className="card min-w-0">
          <Head title={t("people")} sub={t("peopleSub")}><Trophy className="size-5 text-amber-500" /></Head>
          {a.people.length ? <ol className="space-y-2.5">{a.people.map((p, i) => (
            <li key={p.id}><Link href={`/admin/users/view?id=${p.id}`} className="flex items-center gap-3 rounded-xl text-sm hover:text-brand">
              <span className={`grid size-7 shrink-0 place-items-center rounded-full text-xs font-bold ${i === 0 ? "bg-amber-100 text-amber-800" : "bg-canvas text-muted"}`}>{n(i + 1)}</span>
              <span className="min-w-0 flex-1 truncate font-medium">{p.name}</span><span className="shrink-0 text-xs text-muted tabular-nums">{n(p.completed)} / {n(p.interviews)}</span></Link></li>))}</ol> : <Empty />}
        </section>
        <section data-block className="card min-w-0">
          <Head title={t("attention")} sub={alerts ? t("attentionSub", { n: n(alerts) }) : t("allGood")}><BellRing className={`size-5 ${alerts ? "text-red-600" : "text-brand"}`} /></Head>
          {!alerts ? <Notice tone="success" compact>{t("allGoodBody")}</Notice> : <ul className="divide-y divide-line text-sm">
            {att.review > 0 && <Alert href="/admin/review" icon={ClipboardCheck} title={t("aReview")} badge={n(att.review)} go={t("check")} />}
            {att.stalled.map((s) => <Alert key={s.id} href={`/interviews/${s.id}`} icon={Hourglass} title={s.shop_name} sub={`${label(s.district)} · ${date(s.started_at)} · ${t("aStalled")}`} badge={t("open")} go={t("view")} />)}
            {att.stalled_count > att.stalled.length && <li className="py-2"><Link href="/admin/interviews?status=asking" className="text-xs font-semibold text-brand">{t("moreStalled", { n: n(att.stalled_count - att.stalled.length) })}</Link></li>}
            {att.small.map((s) => <Alert key={s.id} href={s.id === "shop" ? "/admin" : `/admin?topic=${s.id}`} icon={Mic} title={pick(s, locale, "title_")} sub={t("aSmall", { n: n(s.completed) })} badge={t("few")} go={t("view")} warn />)}
          </ul>}
        </section>
      </div>
      <p className="text-xs text-muted">{t("note")}</p>
    </div>
  );
}

function Head({ title, sub, children }: { title: string; sub?: string; children?: React.ReactNode }) {
  return <div className="mb-4 flex flex-wrap items-start gap-x-4 gap-y-2"><div className="mr-auto min-w-0"><h3 className="text-lg font-bold leading-snug">{title}</h3>{sub && <p className="text-xs text-muted">{sub}</p>}</div>{children}</div>;
}

function Empty() {
  const t = useTranslations("insights");
  return <p className="rounded-xl bg-canvas px-4 py-6 text-center text-sm text-muted">{t("nothing")}</p>;
}

/** Change against the period before: up is green, down is red, the same is grey. */
function Delta({ now, prev, rate }: { now: number | null; prev: number | null; rate?: boolean }) {
  const t = useTranslations("insights");
  const { n } = useFmt();
  if (now == null || prev == null) return <span className="text-xs text-muted">{t("noPrev")}</span>;
  const diff = rate ? Math.round((now - prev) * 100) : prev ? Math.round(((now - prev) / prev) * 100) : null;
  const up = now > prev, same = now === prev;
  const Icon = same ? Minus : up ? TrendingUp : TrendingDown;
  const text = same ? t("same") : diff == null ? t("newNow") : `${up ? "+" : "−"}${n(Math.abs(diff))}${rate ? ` ${t("points")}` : "%"}`;
  return <span className="flex flex-wrap items-center gap-1.5 text-xs"><span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold ${same ? "bg-canvas text-muted" : up ? "bg-brand-soft text-brand" : "bg-red-50 text-red-700"}`}><Icon className="size-3.5" />{text}</span><span className="text-muted">{t("vsPrev")}</span></span>;
}

function Split({ items }: { items: { key: string; label: string; value: number; color: string }[] }) {
  const { n } = useFmt();
  const total = items.reduce((s, i) => s + i.value, 0) || 1;
  return <div>
    <div className="flex h-3 gap-0.5 overflow-hidden rounded-full">{items.filter((i) => i.value).map((i) => <span key={i.key} title={`${i.label}: ${n(i.value)}`} style={{ width: `${(i.value / total) * 100}%`, background: i.color }} />)}</div>
    <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">{items.map((i) => <li key={i.key} className="inline-flex items-center gap-1.5"><i className="size-2.5 rounded-full" style={{ background: i.color }} />{i.label}<b className="tabular-nums">{n(i.value)}</b></li>)}</ul>
  </div>;
}

function Alert({ href, icon: Icon, title, sub, badge, go, warn }: { href: string; icon: LucideIcon; title: string; sub?: string; badge: string; go: string; warn?: boolean }) {
  return <li><Link href={href} className="group flex items-center gap-3 py-2.5">
    <span className={`grid size-9 shrink-0 place-items-center rounded-xl ${warn ? "bg-amber-50 text-amber-700" : "bg-red-50 text-red-700"}`}><Icon className="size-4" /></span>
    <span className="min-w-0 flex-1"><span className="block truncate font-medium group-hover:text-brand">{title}</span>{sub && <span className="block truncate text-xs text-muted">{sub}</span>}</span>
    <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${warn ? "bg-amber-100 text-amber-800" : "bg-red-100 text-red-700"}`}>{badge}</span>
    <span className="no-print hidden shrink-0 text-xs font-semibold text-brand sm:inline">{go}</span></Link></li>;
}
