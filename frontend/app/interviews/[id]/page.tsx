"use client";

import { ArrowLeft } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useParams } from "next/navigation";
import { InterviewView } from "@/components/interview-view";
import { useSession } from "@/components/session";

export default function Page() {
  const { id } = useParams<{ id: string }>();
  const t = useTranslations("app");
  const { me } = useSession();
  return (
    <div className="space-y-4">
      <Link href={me.role === "admin" ? "/admin/interviews" : "/"} className="no-print inline-flex items-center gap-2 text-sm font-medium text-muted hover:text-brand"><ArrowLeft className="size-4" />{t("back")}</Link>
      <InterviewView id={id} />
    </div>
  );
}
