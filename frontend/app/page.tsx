"use client";

import { ArrowRight, AudioLines, ClipboardList, Keyboard, Layers, Mic, Play, Store } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useWords } from "@/components/answers";
import { useSession } from "@/components/session";
import { useFmt } from "@/components/shell";
import { Badge, Loading, StatusBadge, useLoad } from "@/components/ui";
import { pick, type Row, type Topic } from "@/lib/api";

export default function Page() {
  const { me } = useSession();
  const router = useRouter();
  useEffect(() => { if (me.role === "admin") router.replace("/admin"); }, [me.role, router]);
  return me.role === "admin" ? <Loading /> : <Home name={me.name} />;
}

function Home({ name }: { name: string | null }) {
  const t = useTranslations("home");
  const { n, date, locale } = useFmt();
  const { label } = useWords();
  const { data, error, reload } = useLoad<{ items: Row[]; left_today: number | null }>("/my/interviews");
  const { data: topics } = useLoad<Topic[]>("/my/topics");
  const full = data?.left_today === 0;
  return (
    <div className="space-y-6">
      <section className="night rounded-3xl p-6 text-white sm:p-10">
        <h1 className="text-2xl font-bold sm:text-4xl">{name ? t("hello", { name }) : t("helloPlain")}</h1>
        <p className="mt-2 max-w-2xl text-emerald-50/85">{topics?.length === 1 && !topics[0].builtin ? pick(topics[0], locale, "intro_") : t("lead")}</p>
        <div className="mt-6 flex flex-wrap items-center gap-4">
          {full ? <p className="rounded-2xl bg-white/10 px-5 py-3">{t("limit")}</p>
            : <Link href="/interview" className="btn !bg-none !bg-emerald-300 !px-6 !py-4 text-lg !text-night hover:!bg-emerald-200"><AudioLines className="size-5" />{t("go")}</Link>}
          {data?.left_today != null && !full && <span className="text-sm text-emerald-50/75">{t("left", { n: n(data.left_today) })}</span>}
        </div>
        <ol className="mt-8 grid gap-3 sm:grid-cols-3">{(["s1", "s2", "s3"] as const).map((k, i) => (
          <li key={k} className="flex items-center gap-3 rounded-2xl bg-white/5 p-4 ring-1 ring-white/10"><span className="grid size-9 shrink-0 place-items-center rounded-full bg-white/10 font-bold text-emerald-300">{n(i + 1)}</span><span><b className="block leading-snug">{t(`${k}t`)}</b><span className="text-sm text-emerald-50/75">{t(k)}</span></span></li>))}</ol>
      </section>

      {topics && topics.length > 1 && !full && <section>
        <h2 className="mb-3 text-xl font-bold">{t("topics")}</h2>
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{topics.map((x) => (
          <li key={x.id}><Link href={`/interview?topic=${x.id}`} className="card group flex h-full items-start gap-4 transition hover:-translate-y-0.5 hover:border-brand/40">
            <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-brand-soft text-brand transition group-hover:bg-brand group-hover:text-white">{x.builtin ? <Store className="size-6" /> : <Layers className="size-6" />}</span>
            <span className="min-w-0 flex-1"><b className="block leading-snug">{pick(x, locale, "title_")}</b><span className="line-clamp-2 text-sm text-muted">{pick(x, locale, "intro_")}</span></span>
            <ArrowRight className="mt-3 size-5 shrink-0 text-muted transition group-hover:text-brand" /></Link></li>))}</ul>
      </section>}

      <section>
        <h2 className="mb-3 text-xl font-bold">{t("mine")}</h2>
        {!data ? <Loading error={error} retry={reload} /> : !data.items.length
          ? <div className="card grid place-items-center gap-3 py-12 text-center text-muted"><ClipboardList className="size-10 text-brand" />{t("none")}</div>
          : <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{data.items.map((r) => {
            const open = r.status === "consent" || r.status === "asking";
            return <li key={r.id} className="card flex flex-col gap-4">
              <div className="flex items-start gap-3"><span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-brand-soft text-brand">{r.mode === "voice" ? <Mic className="size-5" /> : <Keyboard className="size-5" />}</span>
                <div className="min-w-0 flex-1"><b className="block truncate">{r.shop_name}</b><span className="text-sm text-muted">{label(r.district)} · {date(r.started_at)}</span>{r.topic && <span className="block truncate text-xs text-brand">{pick(r.topic, locale, "title_")}</span>}</div></div>
              <div className="flex items-center justify-between gap-3"><StatusBadge status={r.status} /><Badge>{t("answered", { done: n(r.progress.resolved), total: n(r.progress.total) })}</Badge></div>
              <div className="h-2 overflow-hidden rounded-full bg-canvas"><div className="h-full rounded-full bg-brand" style={{ width: `${(r.progress.resolved / Math.max(1, r.progress.total)) * 100}%` }} /></div>
              {open ? <Link className="btn !py-2.5" href={`/interview?id=${r.id}`}><Play className="size-4" />{t("continue")}</Link> : <Link className="btn-ghost !py-2.5" href={`/interviews/${r.id}`}>{t("see")}<ArrowRight className="size-4" /></Link>}
            </li>;
          })}</ul>}
      </section>
    </div>
  );
}
