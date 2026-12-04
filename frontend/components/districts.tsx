import type { Meta } from "@/lib/api";

/** The 64 districts as <option>s, grouped under their division; "Other" last. */
export function DistrictOptions({ meta, locale }: { meta: Meta; locale: "bn" | "en" }) {
  const rest = meta.districts.filter((d) => !d.division);
  return <>
    {(meta.divisions ?? []).map((v) => <optgroup key={v.key} label={v[locale]}>
      {meta.districts.filter((d) => d.division === v.key).sort((a, b) => a[locale].localeCompare(b[locale], locale)).map((d) => <option key={d.key} value={d.key}>{d[locale]}</option>)}
    </optgroup>)}
    {rest.map((d) => <option key={d.key} value={d.key}>{d[locale]}</option>)}
  </>;
}
