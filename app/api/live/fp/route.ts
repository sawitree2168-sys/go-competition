import { revalidatePath } from "next/cache";
import { createClient } from "@supabase/supabase-js";

// Shared live fingerprint for public viewers.
//
// Every open public page used to ask the database for its division's fingerprint every 10 s, and every viewer that
// saw a change asked the server to rebuild three pages. With 150 people watching one event that overloaded the
// database (5 Dec 2026). Now viewers ask this endpoint instead; Vercel's CDN keeps the answer for a few seconds, so
// the database is asked about once per division per few seconds no matter how many people are watching. When the
// fingerprint changes, this endpoint (not each viewer) marks the division's public pages for rebuilding.

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX = 40;
const lastFp = new Map<string, string>();
const eventOf = new Map<string, string>();

function db() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: (input, init) => fetch(input, { ...init, cache: "no-store", signal: AbortSignal.timeout(8000) }) },
  });
}

export async function GET(req: Request) {
  const ids = [...new Set((new URL(req.url).searchParams.get("d") ?? "").split(",").map((s) => s.trim()).filter((s) => ID.test(s)))].slice(0, MAX);
  if (!ids.length) return Response.json({ error: "bad request" }, { status: 400 });
  const client = db();
  if (!client) return Response.json({ error: "not configured" }, { status: 503 });

  try {
    const rows = await Promise.all(ids.map(async (id) => {
      const { data, error } = await client.rpc("gt_division_live_v1", { p_division: id });
      if (error) throw error;
      return [id, typeof data === "string" ? data : null] as const;
    }));
    const fp: Record<string, string | null> = Object.fromEntries(rows);

    // Changed since this server last looked: mark the public pages stale so the next visit rebuilds them.
    const changed = rows.filter(([id, f]) => f && lastFp.has(id) && lastFp.get(id) !== f).map(([id]) => id);
    for (const [id, f] of rows) if (f) lastFp.set(id, f);
    if (lastFp.size > 5000) lastFp.clear();
    if (changed.length) {
      const missing = changed.filter((id) => !eventOf.has(id));
      if (missing.length) {
        const { data } = await client.from("gt_divisions").select("id,tournament_id").in("id", missing);
        for (const r of (data ?? []) as { id: string; tournament_id: string }[]) eventOf.set(r.id, r.tournament_id);
      }
      const events = new Set<string>();
      for (const id of changed) {
        const ev = eventOf.get(id);
        if (!ev) continue;
        revalidatePath(`/tournaments/${ev}/divisions/${id}`);
        events.add(ev);
      }
      for (const ev of events) { revalidatePath(`/tournaments/${ev}`); revalidatePath(`/tournaments/${ev}/competition`); }
    }

    return Response.json({ fp }, { headers: { "Cache-Control": "public, s-maxage=5, stale-while-revalidate=20" } });
  } catch {
    return Response.json({ error: "busy" }, { status: 503, headers: { "Cache-Control": "public, s-maxage=5" } });
  }
}
