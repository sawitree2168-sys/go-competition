// Public visit totals (owner request, 19 Dec 2026). One request per browser tab every 10 minutes, shared by the footer,
// the /stats/visits page and the event/news badges. Goes straight to the database like lib/track.ts (no Vercel cost).
export type PublicVisits = { since: string; total: number; certificates: number; groups: { key: string; n: number }[]; pages: Record<string, number> };
const KEY = "gt-public-visits-v1", TTL = 10 * 60_000;
let pending: Promise<PublicVisits | null> | null = null;

export function loadPublicVisits(): Promise<PublicVisits | null> {
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as { at: number; data: PublicVisits } | null;
    if (saved && Date.now() - saved.at < TTL) return Promise.resolve(saved.data);
  } catch { /* private mode: just ask again */ }
  return pending ??= (async () => {
    try {
      const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
      if (!url || !key) return null;
      const r = await fetch(`${url}/rest/v1/rpc/gt_public_visits_v1`, { method: "POST", headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" }, body: "{}" });
      const data = r.ok ? await r.json() as PublicVisits | null : null;
      if (!data?.total) return null;
      try { sessionStorage.setItem(KEY, JSON.stringify({ at: Date.now(), data })); } catch { /* fine */ }
      return data;
    } catch { return null; } finally { pending = null; }
  })();
}
export const visitNumber = (n: number) => n.toLocaleString("en-US");
