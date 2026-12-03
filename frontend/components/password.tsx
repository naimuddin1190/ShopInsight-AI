"use client";

import { Eye, EyeOff } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

export function PasswordField({ label, value, onChange, autoComplete, minLength, hint }: { label: string; value: string; onChange: (v: string) => void; autoComplete: "current-password" | "new-password"; minLength?: number; hint?: string }) {
  const t = useTranslations("profile");
  const [shown, setShown] = useState(false);
  return (
    <label className="block"><span className="mb-1.5 block font-medium">{label}</span>
      <span className="relative block"><input className="field !pr-12" type={shown ? "text" : "password"} autoComplete={autoComplete} required minLength={minLength} maxLength={128} value={value} onChange={(e) => onChange(e.target.value)} />
        <button type="button" aria-label={shown ? t("hide") : t("show")} aria-pressed={shown} onClick={() => setShown(!shown)} className="absolute inset-y-0 right-1 grid w-11 place-items-center text-muted hover:text-brand">{shown ? <EyeOff className="size-5" /> : <Eye className="size-5" />}</button></span>
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  );
}
