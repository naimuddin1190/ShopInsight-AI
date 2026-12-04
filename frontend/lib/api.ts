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
export type Answer = { slot: string; section: string; kind: string; options: Record<string, Label>; question: string; status: string; value: Value | null; quote: string | null; warnings: string[]; reviews: Flag[] };
export type Person = { name: string; email: string } | null;
export type TopicBrief = { id: string; title_bn: string; title_en: string; subject_bn: string; subject_en: string; builtin: boolean };
type Base = { id: string; topic_id?: string; status: string; shop_name: string; district: string; mode: Mode; is_sample: boolean; excluded: boolean; started_at: string; completed_at: string | null; progress: { resolved: number; total: number } };
export type Interview = Base & { topic: TopicBrief; reply_language: string; allow_ai: boolean; voice: Voice; ai_degraded: boolean; messages: Msg[]; guide?: { kind: string; choices?: string[] } | null };
export type Detail = Interview & { answers: Answer[]; person?: Person; consents?: { kind: string; granted: boolean; created_at: string }[]; flags?: Flag[] };
export type Row = Base & { person?: Person; review?: number; topic?: { id: string; title_bn: string; title_en: string; builtin: boolean } };
export type Label = { bn: string; en: string };
export type Meta = { ai_configured: boolean; live: boolean; districts: (Label & { key: string; division: string })[]; divisions: (Label & { key: string })[]; labels: Record<string, Label> };
export type Count = { key: string; shops: number };
export type CountryMap = { districts: Record<string, number>; total: number; people: number; mine: string[] };
export type Analytics = {
  overview: { interviews: number; completed: number; open: number; declined: number; shops: number; locations: number; completeness: number | null; review: number };
  popular: Count[]; rising: Count[]; scarce: Count[]; payments: Count[]; challenges: Count[]; credit: Count[]; districts: Count[];
  prices: { key: string; unit: string; selling: number | null; purchase: number | null; n_selling: number; n_purchase: number }[];
  geo: { product: string; unit: string; district: string; median: number; min: number; max: number; n: number }[];
  labels: Record<string, Label>;
};
export type Run = { id: string; status: "success" | "failed" | "running"; steps: { name: string; rows_in: number; rows_out: number; review: number }[]; started_at: string; finished_at: string | null; error: string | null };
export type EtlOverview = { raw: Record<string, number>; tables: Record<string, number>; columns: Record<string, string[]>; reviews: { rule: string; decision: "open" | "accept" | "reject"; n: number }[] };
export type Review = { id: string; rule: string; detail: string; slot: string | null; shop_name: string; interview_id: string; is_sample: boolean };
export type Account = {
  id: string; name: string; email: string; created_at: string; last_login_at: string | null; last_interview_at: string | null; photo: string | null;
  interviews: number; completed: number; topics: Record<string, number>; has_password: boolean; is_admin: boolean; devices: number;
  topic_ids: string[]; uses_default: boolean; default_ids: string[];
};
export type UserReport = { account: Account; interviews: (Omit<Row, "topic"> & { topic: TopicBrief; answers: Answer[] })[] };
export type Kind ="text" | "amount" | "taka" | "yesno" | "choice" | "multi";
export type Option = { key?: string; bn: string; en: string };
export type Question = { key?: string; kind: Kind; bn: string; en: string; options: Option[] };
export type Topic = TopicBrief & { intro_bn: string; intro_en: string; languages: ("bn" | "en")[]; questions: number | null };
export type TopicFull = Topic & { interviews: number; people?: number; is_default: boolean; archived: boolean; created_at: string; updated_at: string; items: Question[] };
export type TopicReport = {
  topic: Omit<Topic, "builtin" | "questions">;
  overview: { interviews: number; completed: number; open: number; declined: number; review: number; voice: number };
  districts: { key: string; people: number }[]; days: { day: string; people: number }[];
  questions: { key: string; kind: Kind; bn: string; en: string; people: number; statuses: Record<string, number>;
    options?: { key: string; bn?: string; en?: string; people: number }[];
    stats?: { median: number; min: number; max: number; mean: number; estimated: number } | null;
    texts?: { interview_id: string; text: string }[] }[];
  labels: Record<string, Label>;
};
/** A text in the reader's language, or the other one when only that was written. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const pick = (o: any, locale: string, field = ""): string =>
  !o ? "" : (((o as Record<string, string>)[`${field}${locale}`] || (o as Record<string, string>)[`${field}${locale === "en" ? "bn" : "en"}`]) ?? "");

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

type Change = { now: number; prev: number };
export type Insights = {
  days: number; start: string | null; today: string; monthly: boolean;
  kpi: { interviews: Change; completed: Change; people: Change; new_users: Change; districts: Change; rate: { now: number | null; prev: number | null } };
  series: { key: string; started: number; completed: number }[];
  topics: { id: string; title_bn: string; title_en: string; interviews: number; completed: number; last: string }[];
  districts: { key: string; division: string; interviews: number; completed: number }[];
  divisions: { key: string; interviews: number }[];
  status: { key: string; n: number }[]; modes: { key: string; n: number }[]; languages: { key: string; n: number }[];
  hours: number[];
  people: { id: string; name: string; interviews: number; completed: number }[];
  attention: { review: number; stalled_count: number; stalled: { id: string; shop_name: string; district: string; topic_id: string; started_at: string }[];
    small: { id: string; title_bn: string; title_en: string; completed: number }[] };
};
