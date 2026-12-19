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

/** Section a page belongs to. Mirrors gt_private.public_visit_group_v1 — change both together. */
export function visitSection(path: string): { key: string; label: string } | null {
  const is = (re: string) => new RegExp(`^/(${re})(/|$)`).test(path);
  if (is("results/submit|stats/visits") || /^\/tournaments\/[^/]+\/register(\/|$)/.test(path)) return null;
  if (path === "/") return { key: "home", label: "หน้าแรก" };
  if (/^\/athletes\/.+/.test(path)) return { key: "profiles", label: "โปรไฟล์ทุกคน" };
  if (is("athletes|dan")) return { key: "directory", label: "ทำเนียบนักกีฬา" };
  if (is("tournaments")) return { key: "tournaments", label: "รายการแข่งขัน" };
  if (is("results")) return { key: "results", label: "ผลการแข่งขัน" };
  if (is("stats|head-to-head|elo-rating")) return { key: "stats", label: "อันดับและสถิติ" };
  if (is("go-fan")) return { key: "go_fan", label: "GO FAN" };
  if (is("news")) return { key: "news", label: "ข่าวสาร" };
  if (is("gallery")) return { key: "gallery", label: "อัลบั้มภาพ" };
  if (is("institutions|kyu-check|about|faq|sponsors")) return { key: "info", label: "ข้อมูลทั่วไป" };
  return null;
}
