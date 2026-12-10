import {mergeWebIntoHistory} from './profile-merge';
import type {GameRow} from '@/app/athletes/[id]/AthleteProfile';
import {publicDb} from '@/app/tournaments/[id]/_ui/data';
export type HistoryStats={games:number;wins:number;losses:number;draws:number;events:number;win_percent:number|null;divisions?:number;awards?:number;awards_pending?:boolean;byes?:number;walkovers?:number};
export type HistoryGame={id:string;event_id:string;title:string;event_year:number;event_date:string|null;date_status:string;division:string;division_id?:string;source_division?:string;pool_label?:string|null;round_label:string|null;board_label:string|null;kind:string;outcome:string;opponent_key:string;opponent_go_id:string|null;opponent_athlete_id?:string|null;opponent_name:string|null;source_url:string};
export type HistoryOpponent={opponent_key:string;opponent_go_id:string|null;opponent_name:string;games:number;wins:number;losses:number;draws:number};
export type Placing={event_id:string;division:string;division_id?:string;pool?:string|null;place:number;players:number;points:number;wins:number;losses:number|null;award?:string|null;award_confirmed?:boolean};
export type LevelHistoryItem={placings?:Placing[]|null;kind:'event'|'dan';event_id:string|null;title:string;event_year:number;event_date:string|null;date_status:string;divisions:string[]|null;level:string|null;level_at_time:string|null;dan_number:number|null;level_changed:boolean};
export type LevelHistory={current:{label:string|null;dan_number:number;diamond:boolean;source:string}|null;items:LevelHistoryItem[];note:string};
export type ResultEvent={id:string;title:string;event_date:string|null;event_year:number};
export type ResultsContext={athlete?:{id:string;go_id:string;full_name:string;photo:string|null}|null;game_meta?:Record<string,{pool_label:string|null;division:string;source_division:string}>;event_aliases:Record<string,string>;division_aliases:Record<string,string>;game_aliases:Record<string,string>;live_games:{id:string;tournament_id:string;division_id:string;round_number:number;opponent_id:string|null;opponent_go_id:string|null;pool_label:string|null}[];placings:Placing[];events:ResultEvent[];history?:HistoryProfile|null};
export type HistoryProfile={go_id:string;full_name:string;photo?:string|null;stats:HistoryStats;games:HistoryGame[];opponents:HistoryOpponent[];level_history?:LevelHistory;placings?:Placing[];result_events?:ResultEvent[];results_context?:ResultsContext;coverage:{year:number|null;status:string;note:string}};
export type AthleteHistoryProfile = Omit<HistoryProfile, 'games'> & {
 games: Omit<HistoryGame, 'source_url'>[];
};

type LiveHistory={athlete_id:string;full_name:string;photo:string|null;rows:GameRow[];history:HistoryProfile|null};

export async function loadHistoryProfile(goId:string, includeWeb = true): Promise<AthleteHistoryProfile | null> {
 if(!/^GO[0-9-]{6,24}$/.test(goId))return null;
 const db=publicDb();if(!db)return null;
 const [result, photo, contextResult] = await Promise.all([
  db.rpc('gt_history_profile_v1', {p_go_id:goId,p_year:null}),
  loadHistoryPhotos([goId]),
  db.rpc('gt_results_context_v3',{p_go_id:goId}),
 ]);
 if(result.error)throw new Error('โหลดประวัติการแข่งขันไม่สำเร็จ กรุณาลองใหม่');
 if(contextResult.error)throw new Error('โหลดการเชื่อมโยงผลการแข่งขันไม่สำเร็จ กรุณาลองใหม่');
 const context=contextResult.data as ResultsContext;
 const profile = result.data as HistoryProfile | null;
 const live = includeWeb ? await db.rpc('gt_public_live_history_v1', {p_go_ids:[goId]}) : null;
 if (live?.error) throw new Error('โหลดผลการแข่งขันล่าสุดไม่สำเร็จ กรุณาลองใหม่');
 const identity = (live?.data?.[goId] ?? null) as LiveHistory | null;
 if (!profile && !identity && !context.athlete) return null;
 // Pass only public match fields to the athlete history page.
 const games = (profile?.games ?? []).map(({
  id, event_id, title, event_year, event_date, date_status, division, round_label,
  board_label, kind, outcome, opponent_key, opponent_go_id, opponent_name,
 }) => ({
  id, event_id, title, event_year, event_date, date_status, division, round_label,
  board_label, kind, outcome, opponent_key, opponent_go_id, opponent_name,
 }));
 const base = profile ? { ...profile, games, photo: photo[goId] ?? null } : null;
 return mergeWebIntoHistory(base,{name:identity?.full_name??base?.full_name??context.athlete?.full_name??'',photo:photo[goId]??identity?.photo??context.athlete?.photo??null,goId,athleteId:identity?.athlete_id??'',rows:identity?.rows??[],context});
}
export async function loadHistoryPhotos(goIds: string[]): Promise<Record<string, string>> {
 const db = publicDb();
 if (!db || !goIds.length) return {};
 const batches = Array.from({length:Math.ceil(goIds.length/100)}, (_,i) => goIds.slice(i*100,(i+1)*100));
 const results = await Promise.all(batches.map(ids => db.rpc('gt_history_primary_photos_v1', {p_go_ids:ids})));
 return Object.assign({}, ...results.map(result => result.error ? {} : result.data ?? {}));
}
export async function loadHistoryStats(goIds:string[]){
 const db=publicDb();if(!db)return null;
 const chunks=Array.from({length:Math.ceil(goIds.length/60)},(_,i)=>goIds.slice(i*60,(i+1)*60));
 const [liveResults,contexts]=await Promise.all([
  Promise.all(chunks.map(ids=>db.rpc('gt_public_live_history_v1',{p_go_ids:ids}))),
  Promise.all(chunks.map(ids=>db.rpc('gt_results_contexts_v3',{p_go_ids:ids}))),
 ]);
 if(liveResults.some(r=>r.error)||contexts.some(r=>r.error))return null;
 const contextsByGo=Object.assign({},...contexts.map(r=>r.data??{})) as Record<string,ResultsContext>;
 const liveByGo=Object.assign({},...liveResults.map(r=>r.data??{})) as Record<string,LiveHistory>;
 const stats:Record<string,HistoryStats>={};
 for(const goId of goIds){const context=contextsByGo[goId],live=liveByGo[goId];
  stats[goId]=mergeWebIntoHistory(context?.history??null,{name:live?.full_name??'',photo:live?.photo??null,goId,athleteId:live?.athlete_id??'',rows:live?.rows??[],context}).stats;
 }
 return stats;
}
