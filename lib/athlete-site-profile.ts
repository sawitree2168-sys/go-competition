import {athletePortrait} from '@/lib/athlete-portraits';
import {loadCrowdGames} from "@/lib/crowd-results";
import { publicDb } from "@/app/tournaments/[id]/_ui/data";
import type { Athlete, GameRow } from "@/app/athletes/[id]/AthleteProfile";
import type { CrewCert } from "@/app/athletes/[id]/crew-certificate";
import type { Cert } from "@/app/athletes/[id]/certificate-draw";

/** Public data of an athlete registered through this site (same reads as the public profile page /athletes/[id]). */
export async function loadSiteAthlete(id: string): Promise<{ athlete: Athlete; rows: GameRow[]; certs: Cert[]; crew: CrewCert[] } | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const db = publicDb();
  if (!db) return null;
  const [a, g, c, cr] = await Promise.all([db.rpc("gt_athlete_public_v1", { p_athlete: id }), db.rpc("gt_athlete_games_v1", { p_athlete: id }), db.rpc("gt_athlete_certificates_v1", { p_athlete: id }), db.rpc("gt_athlete_crew_certificates_v1", { p_athlete: id })]);
  const athlete = ((a.data ?? []) as Athlete[])[0];
  if (a.error || !athlete) return null;
  const rows=(g.error?[]:g.data??[]) as GameRow[];
  for(const m of await loadCrowdGames(db,id)){
    const side=m.black_id===id?"black":"white",opp=side==="black"?"white":"black";
    if(rows.some(r=>r.title===m.event&&r.event_date===m.date&&r.round_number===m.round&&r.opponent_id===m[`${opp}_id`]))continue;
    rows.push({kind:"match",tournament_id:`community:${m.event}`,title:m.event,event_date:m.date,division_id:`community:${m.division}`,division_name:m.division,round_number:m.round,colour:side,opponent_id:m[`${opp}_id`],opponent_name:m[`${opp}_name`],opponent_institution:m[`${opp}_school`],opponent_rank:null,opponent_photo:m[`${opp}_photo`],winner_id:m.result.startsWith('black_win')?m.black_id:m.result.startsWith('white_win')?m.white_id:null,result_code:m.result,result_margin:null,state:"verified"});
  }
  return { athlete:{...athlete,photo:athlete.photo||athletePortrait(athlete.full_name)}, rows:rows.map(r=>({...r,opponent_photo:r.opponent_photo||athletePortrait(r.opponent_name||'')})), certs: (c.error ? [] : c.data ?? []) as Cert[], crew: (cr.error ? [] : cr.data ?? []) as CrewCert[] };
}


/** The athlete's GO ID in the central history (association + 1go), when linked. */
export async function historyGoId(id: string): Promise<string | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const db = publicDb();
  if (!db) return null;
  const { data, error } = await db.rpc("gt_athlete_history_go_id_v1", { p_athlete: id });
  if(error)throw new Error("โหลด GO ID ไม่สำเร็จ กรุณาลองใหม่");
  if(typeof data==='string'&&data)return data;
  // A registered athlete already has an identity, even before a history registry row or first login exists.
  const own=await db.rpc("gt_athlete_public_v1",{p_athlete:id});
  if(own.error)throw new Error("โหลดตัวตนนักกีฬาไม่สำเร็จ กรุณาลองใหม่");
  const goId=own.data?.[0]?.go_id;
  return typeof goId==='string'&&/^GO[0-9-]{6,24}$/.test(goId)?goId:null;
}

