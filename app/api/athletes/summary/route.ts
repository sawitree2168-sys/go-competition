import { NextResponse } from "next/server";
import { historyGoId, loadSiteAthlete } from "@/lib/athlete-site-profile";
import { loadHistoryProfile } from "@/lib/central-history";
import { mergeWebIntoHistory } from "@/lib/profile-merge";
import { latestDivisionKyu } from "@/lib/division-kyu";

export const runtime = "nodejs";

/**
 * Public summary for the signed-in athlete's /account page: the SAME numbers as the public profile /athletes/[id]
 * (central history + this site's results, merged without double counting). Public data only (anon reads).
 */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const id = params.get("id") ?? "", ownGoId = params.get("goId") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "bad id" }, { status: 400 });
  const [site, linkedGoId] = await Promise.all([loadSiteAthlete(id).catch(() => null), historyGoId(id).catch(() => null)]);
  const goId = linkedGoId ?? (/^GO[0-9-]{6,24}$/.test(ownGoId) ? ownGoId : null);
  // Without a site profile: exactly the public history page /athletes/history/[goId] (history + live site results).
  const hist = goId ? await loadHistoryProfile(goId, !site).catch(() => null) : null;
  if (!site && !hist) return NextResponse.json({ stats: null }, { headers: { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60" } });
  const profile = site
    ? mergeWebIntoHistory(hist, { name: site.athlete.full_name, photo: site.athlete.photo, goId, rows: site.rows, athleteId: site.athlete.id })
    : hist!;
  return NextResponse.json({
    stats: profile.stats,
    level: profile.level_history?.current?.label ?? null,
    division_kyu: latestDivisionKyu(profile.games.map((g) => ({ event_date: g.event_date, division: g.division }))),
    rank: site?.athlete.current_rank ?? null,
    institution: site?.athlete.institution ?? null,
  }, { headers: { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60" } });
}
