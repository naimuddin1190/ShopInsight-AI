export const API = "/api/v1";

export type Me = { role: "admin" | "user"; name: string | null; email: string | null; photo: string | null };
export type Profile = { name: string; email: string; created_at: string; last_login_at: string | null; has_password: boolean; password_at: string | null; photo: string | null; fresh: boolean; can_password: boolean; interviews: number; devices: number };
export const photoUrl = (version: string | null, user?: string) => (version ? `${API}/${user ? `users/${user}` : "profile"}/photo?v=${version}` : null);
export type Voice = "female" | "male";
export type Mode = "voice" | "text";
export type Msg = { id: string; role: "ai" | "user"; text: string; stt_draft?: string | null; input_mode?: string | null; created_at: string };
export type Value = {
  minimum?: number; maximum?: number; is_estimated?: boolean; currency?: string; unit?: string;
  items?: string[]; item?: string; text?: string; answer?: boolean; unparsed?: string;
};
export type Flag = { id: string; rule: string; detail: string; decision: string | null };
export type Answer = { slot: string; section: string; question: string; status: string; value: Value | null; quote: string | null; warnings: string[]; reviews: Flag[] };
export type Person = { name: string; email: string } | null;
type Base = { id: string; status: string; shop_name: string; district: string; mode: Mode; is_sample: boolean; excluded: boolean; started_at: string; completed_at: string | null; progress: { resolved: number; total: number } };
export type Interview = Base & { reply_language: string; allow_ai: boolean; voice: Voice; ai_degraded: boolean; messages: Msg[] };
export type Detail = Interview & { answers: Answer[]; person?: Person; consents?: { kind: string; granted: boolean; created_at: string }[]; flags?: Flag[] };
export type Row = Base & { person?: Person; review?: number };
export type Label = { bn: string; en: string };
export type Meta = { ai_configured: boolean; live: boolean; districts: (Label & { key: string })[]; labels: Record<string, Label> };
export type Count = { key: string; shops: number };
export type Analytics = {
  overview: { interviews: number; completed: number; open: number; declined: number; shops: number; locations: number; completeness: number | null; review: number };
  popular: Count[]; rising: Count[]; scarce: Count[]; payments: Count[]; challenges: Count[]; credit: Count[]; districts: Count[];
  prices: { key: string; unit: string; selling: number | null; purchase: number | null; n_selling: number; n_purchase: number }[];
  geo: { product: string; unit: string; district: string; median: number; min: number; max: number; n: number }[];
  labels: Record<string, Label>;
};
export type Run = { id: string; status: "success" | "failed" | "running"; steps: { name: string; rows_in: number; rows_out: number; review: number }[]; started_at: string };
export type Review = { id: string; rule: string; detail: string; slot: string | null; shop_name: string; interview_id: string; is_sample: boolean };
export type Account = { id: string; name: string; email: string; created_at: string; last_login_at: string | null; interviews: number; photo: string | null };

/** The HTTP status, or "network", is the message. */
export async function call<T>(path: string, body?: unknown): Promise<T> {
  const signal = () => AbortSignal.timeout(45_000); // never wait forever
  const ask = () => fetch(API + path, body === undefined ? { cache: "no-store", signal: signal() } : {
    method: "POST", signal: signal(), headers: { "content-type": "application/json" }, body: JSON.stringify(body),
  });
  let r = await ask().catch(() => null);
  // Reads, turns and tokens are safe to repeat once when the connection drops.
  if ((!r || r.status >= 500) && (body === undefined || /\/(turns|live-token)$/.test(path))) r = await ask().catch(() => null);
  if (!r) throw new Error("network");
  if (r.status === 401 && !path.startsWith("/auth/")) window.dispatchEvent(new Event("login-required"));
  if (!r.ok) throw new Error(String(r.status));
  return r.json();
}
