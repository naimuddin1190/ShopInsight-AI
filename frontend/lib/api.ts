export const API = "/api/v1";

export type Msg = { id: string; role: "ai" | "user"; text: string; stt_draft?: string | null };
export type Value = {
  minimum?: number; maximum?: number; is_estimated?: boolean; currency?: string; unit?: string;
  items?: string[]; item?: string; text?: string; answer?: boolean; unparsed?: string;
};
export type Extraction = { slot: string; value: Value; quote: string; status: string; provider: string };
export type Interview = {
  id: string; status: string; shop_name: string; district: string; reply_language: string; allow_ai: boolean;
  is_sample: boolean; progress: { resolved: number; total: number }; ai_degraded: boolean; messages: Msg[];
  extractions?: Extraction[];
};
export type District = { key: string; bn: string; en: string };
export type Meta = { ai_configured: boolean; live: boolean; districts: District[] };
export type Count = { key: string; shops: number };
export type Analytics = {
  overview: { interviews: number; completed: number; open: number; declined: number; shops: number; locations: number; completeness: number | null; review: number };
  popular: Count[]; rising: Count[]; scarce: Count[]; payments: Count[]; challenges: Count[]; credit: Count[]; districts: Count[];
  prices: { key: string; unit: string; selling: number | null; purchase: number | null; n_selling: number; n_purchase: number }[];
  geo: { product: string; unit: string; district: string; median: number; min: number; max: number; n: number }[];
  labels: Record<string, { bn: string; en: string }>;
};
export type Run = { id: string; status: "success" | "failed" | "running"; steps: { name: string; rows_in: number; rows_out: number; review: number }[]; started_at: string };
export type Review = { id: string; rule: string; detail: string; shop_name: string; is_sample: boolean };
export type Row = { id: string; shop_name: string; district: string; status: string; started_at: string; is_sample: boolean };

export async function call<T>(path: string, body?: unknown): Promise<T> {
  const ask = () => fetch(API + path, body === undefined ? { cache: "no-store" } : {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
  });
  let r = await ask().catch(() => null);
  // Reads, turns and tokens are safe to repeat once when the connection drops.
  if ((!r || r.status >= 500) && (body === undefined || /\/(turns|live-token)$/.test(path))) r = await ask();
  if (!r) throw new Error("network");
  if (r.status === 401) window.dispatchEvent(new Event("login-required"));
  if (!r.ok) throw new Error(String(r.status));
  return r.json();
}
