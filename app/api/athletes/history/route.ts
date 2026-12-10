import { NextResponse } from "next/server";
import { loadHistoryProfile } from "@/lib/central-history";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
const GO_ID = /^GO[0-9A-Za-z-]+$/;

export async function GET(request: Request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return NextResponse.json({ error: "Database not configured" }, { status: 503 });

  const params = new URL(request.url).searchParams;
  const goId = params.get("goId")?.trim() ?? "";
  const opponentGoId = params.get("opponentGoId")?.trim() ?? "";
  if (!GO_ID.test(goId) || (opponentGoId && (!GO_ID.test(opponentGoId) || opponentGoId === goId))) {
    return NextResponse.json({ error: "Invalid athlete GO IDs" }, { status: 400 });
  }
  // Only use anon credentials; Supabase RLS enforces published tournaments
  // and opt-in public athlete profiles. Never use service-role credentials here.
  const db = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const ids = opponentGoId ? [goId, opponentGoId] : [goId];
  const { data: athletes, error: athleteError } = await db.from("gt_athletes")
    .select("id,go_id,full_name,current_rank").in("go_id", ids).eq("profile_public", true);
  if (athleteError) return NextResponse.json({ error: "Unable to read athletes" }, { status: 500 });
  const athlete = athletes?.find(x => x.go_id === goId);
  const opponent = opponentGoId ? athletes?.find(x => x.go_id === opponentGoId) : null;
  if (!athlete || (opponentGoId && !opponent)) return NextResponse.json({ error: "Public athlete not found" }, { status: 404 });
  let profile;
  try { profile=await loadHistoryProfile(goId); } catch { return NextResponse.json({error:"Unable to read match history"},{status:503}); }
  const rows=(profile?.games??[]).filter(g=>g.kind==='played'&&['win','loss','draw'].includes(g.outcome)&&(!opponentGoId||g.opponent_go_id===opponentGoId));
  const games=rows.map(g=>({matchId:g.id,tournamentId:g.event_id,divisionId:g.division_id??g.division,round:g.round_label,
    playedAt:g.event_date,opponentId:g.opponent_athlete_id??g.opponent_key,opponentGoId:g.opponent_go_id,result:g.outcome,resultCode:null}));
  return NextResponse.json({
    athlete:{ goId:athlete.go_id,fullName:athlete.full_name,currentRank:athlete.current_rank },
    opponent:opponent ? { goId:opponent.go_id,fullName:opponent.full_name } : null,
    stats:{ played:games.length,wins:games.filter(g=>g.result==="win").length,losses:games.filter(g=>g.result==="loss").length,draws:games.filter(g=>g.result==="draw").length },
    games,hasMore:false
  }, { headers: { "Cache-Control":"no-store" } });
}
