import { UserRound } from "lucide-react";

/** A person's photo, or the first letter of the name. */
export function Avatar({ src, name, className = "size-10" }: { src: string | null; name: string | null; className?: string }) {
  const letter = name ? Array.from(new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(name.trim()))[0]?.segment : null;
  return (
    <span className={`grid shrink-0 place-items-center overflow-hidden rounded-full bg-brand-soft font-bold text-brand ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element -- private, behind the session cookie */}
      {src ? <img src={src} alt="" className="size-full object-cover" /> : letter ? <span aria-hidden>{letter}</span> : <UserRound className="size-1/2" />}
    </span>
  );
}
