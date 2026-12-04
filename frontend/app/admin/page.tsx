"use client";

import { ArrowRight, FileSpreadsheet, MessagesSquare, UserPlus, CircleCheck, ClipboardCheck, CreditCard, Download, Layers, Lightbulb, MapPin, Package, PackageX, Plus, Store, TrendingUp, TriangleAlert, WalletCards, type LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useRef, useState } from "react";
import { Counts, Group, Table, useSample } from "@/components/admin";
import { useWords } from "@/components/answers";
import { ExportBar, ReportHead } from "@/components/export";
import { useFmt } from "@/components/shell";
import { TopicReportView } from "@/components/topic-report";
import { Loading, StatusBadge, useLoad } from "@/components/ui";
import { API, pick, type Analytics, type Count, type Row, type TopicFull } from "@/lib/api";

export default function Overview() {
  const t = useTranslations("topics");
  const { n, locale } = useFmt();
  const sample = useSample();
  const router = useRouter();
  const { data: topics } = useLoad<TopicFull[]>("/topics");
  const chosen = useSearchParams().get("topic") ?? "shop";
  const live = topics?.filter((x) => !x.archived || x.id === chosen) ?? [];
  const quick: [string, string, LucideIcon][] = [["/admin/topics/edit", t("qNew"), Plus], ["/admin/topics", t("qAssign"), UserPlus], ["/admin/interviews", t("qInterviews"), MessagesSquare], ["/admin/review", t("qReview"), ClipboardCheck]];
  return (
    <div className="space-y-5">
      <nav aria-label={t("quick")} className="no-print grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">{quick.map(([href, label, Icon]) => (
        <Link key={href} href={href} className="group flex items-center gap-3 rounded-2xl border border-line bg-white p-3 text-sm font-semibold shadow-sm transition hover:border-brand/40 hover:shadow-md sm:p-4">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand transition group-hover:bg-brand group-hover:text-white"><Icon className="size-5" /></span><span className="min-w-0 leading-snug">{label}</span></Link>))}</nav>
      <div className="no-print flex flex-wrap gap-2" role="tablist" aria-label={t("pick")}>
        {live.map((x) => (
          <button key={x.id} role="tab" aria-selected={x.id === chosen} onClick={() => router.replace(x.id === "shop" ? "/admin" : `/admin?topic=${x.id}`, { scroll: false })}
            className={`flex min-w-0 max-w-full items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold transition ${x.id === chosen ? "border-brand bg-brand text-white shadow-sm" : "border-line bg-white text-muted hover:border-brand/40 hover:text-ink"}`}>
            {x.builtin ? <Store className="size-4 shrink-0" /> : <Layers className="size-4 shrink-0" />}<span className="truncate">{pick(x, locale, "title_")}</span><span className={`shrink-0 rounded-full px-2 text-xs tabular-nums ${x.id === chosen ? "bg-white/20" : "bg-canvas"}`}>{n(x.interviews)}</span></button>))}
        <Link href="/admin/topics/edit" className="flex items-center gap-1.5 rounded-full border border-dashed border-line px-4 py-2 text-sm font-semibold text-muted transition hover:border-brand hover:text-brand"><Plus className="size-4" />{t("new")}</Link>
      </div>
      {chosen === "shop" ? <ShopOverview /> : <TopicReportView key={chosen} id={chosen} sample={sample} />}
    </div>
  );
}

function ShopOverview() {
  const t = useTranslations("dash");
  const ta = useTranslations("admin");
  const tr = useTranslations("report");
  const { n, pct, date, locale } = useFmt();
  const { label, unit } = useWords();
  const box = useRef<HTMLDivElement>(null);
  const qs = `?include_sample=${useSample()}`;
  const { data: a, error, reload } = useLoad<Analytics>("/analytics" + qs);
  const { data: list } = useLoad<{ items: Row[] }>(`/interviews${qs}&limit=5`);
  const [product, setProduct] = useState("");
  if (!a) return <Loading error={error} retry={reload} />;

  const o = a.overview;
  const geoProducts = [...new Set(a.geo.map((g) => g.product))];
  const chosen = geoProducts.includes(product) ? product : geoProducts[0];
  const maxPrice = Math.max(1, ...a.prices.map((p) => Math.max(p.selling ?? 0, p.purchase ?? 0)));
  const tiles: [string, string, string, LucideIcon, string][] = [
    [t("completed"), n(o.completed), `${t("open")}: ${n(o.open)}`, CircleCheck, "/admin/interviews"],
    [t("shops"), n(o.shops), `${t("quality")}: ${pct(o.completeness)}`, Store, "/admin/interviews"],
    [t("locations"), n(o.locations), `${t("products")}: ${n(a.prices.length)}`, MapPin, "/admin"],
    [t("review"), n(o.review), o.review ? ta("review") : t("noReview"), ClipboardCheck, "/admin/review"],
  ];
  // Plain sentences made from the counts themselves; no AI writes them.
  const top = (key: "iBest" | "iRise" | "iScarce" | "iPay" | "iProblem", data: Count[], Icon: LucideIcon): [LucideIcon, string][] => (data[0] ? [[Icon, ta(key, { item: label(data[0].key), n: n(data[0].shops) })]] : []);
  const credit = a.credit.find((c) => c.key === "yes");
  const insights = [...top("iBest", a.popular, Package), ...top("iRise", a.rising, TrendingUp), ...top("iScarce", a.scarce, PackageX), ...top("iPay", a.payments, WalletCards), ...(credit ? [[CreditCard, ta("iCredit", { n: n(credit.shops) })] as [LucideIcon, string]] : []), ...top("iProblem", a.challenges, TriangleAlert)];
  const counts = { note: t("shopsUnit"), label };
  const title = locale === "en" ? "Shop and market survey" : "দোকান ও বাজার জরিপ";
  const summary = () => [`*${title}*`, tr("waLine", { done: n(o.completed), all: n(o.interviews) }), "", ...insights.map(([, x]) => `• ${x}`), "", tr("waFoot")].join("\n");

  return (
    <div ref={box} className="space-y-5">
      <ReportHead title={title} sub={ta("insights")} />
      <div data-block className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">{tiles.map(([k, v, sub, Icon, href]) => <Link key={k} href={href} className="card flex items-center gap-4 !p-4 transition hover:border-brand/40 sm:!p-5"><span className="hidden size-12 shrink-0 place-items-center rounded-2xl bg-brand-soft text-brand sm:grid"><Icon className="size-6" /></span><span className="min-w-0"><span className="block text-sm text-muted">{k}</span><span className="block font-display text-3xl font-bold leading-snug">{v}</span><span className="block text-xs text-muted">{sub}</span></span></Link>)}</div>

      {!o.completed ? <div className="card text-center text-muted">{t("empty")}</div> : <>
        <section data-block className="night rounded-3xl p-6 text-white sm:p-8">
          <div className="mb-4 flex flex-wrap items-center gap-3"><h2 className="mr-auto flex items-center gap-2.5 text-xl font-bold"><Lightbulb className="size-6 text-amber-300" />{ta("insights")}</h2>
            <ExportBar dark target={box} name={`${title} - ${tr("file")}`} summary={summary}>
              <a className="btn-night max-sm:!px-2" href={`${API}/reports/interviews.xlsx${qs}`}><FileSpreadsheet className="size-4" />Excel</a>
              <a className="btn-night max-sm:!px-2" href={`${API}/reports/prices.csv${qs}`}><Download className="size-4" />{ta("csvPrice")}</a>
            </ExportBar></div>
          <ul className="grid gap-3 sm:grid-cols-2">{insights.map(([Icon, text]) => <li key={text} className="flex items-center gap-3 rounded-2xl bg-white/5 p-4 ring-1 ring-white/10"><Icon className="size-5 shrink-0 text-emerald-300" />{text}</li>)}</ul>
          {o.shops < 30 && <p className="mt-4 text-sm text-amber-200">{ta("small", { n: n(o.shops) })}</p>}
        </section>

        <Group title={ta("gDemand")}>
          <Counts title={t("popular")} span="lg:col-span-2" data={a.popular} {...counts} />
          {a.prices.length > 0 && <section data-block className="card min-w-0 lg:col-span-4">
            <h3 className="text-lg font-bold">{t("prices")}</h3><p className="mb-3 text-xs text-muted">{t("pricesNote")}</p>
            <div className="mb-4 flex gap-5 text-sm">{(["selling", "purchase"] as const).map((k, i) => <span key={k} className="flex items-center gap-2"><i className="size-3 rounded-sm" style={{ background: `var(--series-${i + 1})` }} />{t(k)}</span>)}</div>
            <ul className="space-y-3">{a.prices.map((p) => { const name = `${label(p.key)} (${unit(p.unit)})`; return (
              <li key={name} className="grid grid-cols-[6.5rem_1fr] items-center gap-3 text-sm sm:grid-cols-[8rem_1fr]"><span className="text-muted">{name}</span>
                <div className="space-y-0.5">{(["selling", "purchase"] as const).map((k, i) => p[k] != null && (
                  <div key={k} title={`${name}, ${t(k)}: ৳${n(p[k])}`} className="flex items-center gap-2 transition hover:brightness-110"><div className="h-3.5 rounded-r" style={{ width: `${(p[k] / maxPrice) * 85}%`, background: `var(--series-${i + 1})` }} /><span className="text-xs tabular-nums">{n(p[k])}</span></div>))}</div></li>); })}</ul>
            <details className="mt-4 text-sm"><summary className="text-brand">{t("table")}</summary>
              <Table head={[t("product"), t("unit"), t("selling"), t("purchase"), t("n")]} rows={a.prices.map((p) => [label(p.key), unit(p.unit), n(p.selling), n(p.purchase), p.n_selling < 5 ? `${n(p.n_selling)} · ${t("few")}` : n(p.n_selling)])} /></details>
          </section>}
        </Group>

        <Group title={ta("gMarket")}>
          <Counts title={t("rising")} data={a.rising} {...counts} />
          <Counts title={t("scarce")} data={a.scarce} {...counts} />
        </Group>

        <Group title={ta("gShops")}>
          <Counts title={t("payments")} data={a.payments} {...counts} />
          <Counts title={t("challenges")} data={a.challenges} {...counts} />
          <Counts title={t("districts")} span="lg:col-span-2" data={a.districts} {...counts} />
          {chosen && <section data-block className="card min-w-0 lg:col-span-4"><div className="mb-3 flex items-center gap-2"><h3 className="mr-auto text-lg font-bold">{t("geo")}</h3>
            <select className="btn-ghost" aria-label={t("product")} value={chosen} onChange={(e) => setProduct(e.target.value)}>{geoProducts.map((p) => <option key={p} value={p}>{label(p)}</option>)}</select></div>
            <Table head={[t("locations"), t("unit"), t("median"), t("range"), t("n")]} rows={a.geo.filter((g) => g.product === chosen).map((g) => [label(g.district), unit(g.unit), `৳${n(g.median)}`, `${n(g.min)} – ${n(g.max)}`, g.n < 5 ? `${n(g.n)} · ${t("few")}` : n(g.n)])} /></section>}
        </Group>
      </>}

      {list && list.items.length > 0 && <section className="card no-print"><div className="mb-2 flex items-center justify-between gap-3"><h2 className="text-lg font-bold">{ta("latest")}</h2><Link href="/admin/interviews" className="flex items-center gap-1 text-sm font-semibold text-brand">{ta("all")}<ArrowRight className="size-4" /></Link></div>
        <ul className="divide-y divide-line">{list.items.map((r) => <li key={r.id}><Link href={`/interviews/${r.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3 text-sm hover:text-brand"><b className="mr-auto">{r.shop_name}</b><span>{label(r.district)}</span><StatusBadge status={r.status} /><span className="text-muted">{date(r.started_at)}</span></Link></li>)}</ul></section>}
    </div>
  );
}
