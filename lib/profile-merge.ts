import type {AthleteHistoryProfile,ResultsContext} from './central-history';
import type {GameRow} from '@/app/athletes/[id]/AthleteProfile';
import {historicalAward,resultTotals,resultOpponents} from './results-statistics';
type G=AthleteHistoryProfile['games'][number];
const forfeits=new Set(['black_win_forfeit','white_win_forfeit','double_forfeit']);
/** Only approved source aliases join events. Names and dates are never identity keys. */
export function mergeWebIntoHistory(base:AthleteHistoryProfile|null,web:{name:string;photo:string|null;goId:string|null;rows:GameRow[];athleteId:string;context?:ResultsContext}):AthleteHistoryProfile{
 const ctx=web.context??base?.results_context;
 const eventId=(id:string)=>ctx?.event_aliases[id]??id;
 const divisionId=(event:string,division:string)=>ctx?.division_aliases[`${event}|${division}`]??division;
 const canonical=(g:G):G=>{const meta=ctx?.game_meta?.[g.id];return {...g,...meta,id:ctx?.game_aliases[g.id]??g.id,event_id:eventId(g.event_id),division_id:divisionId(g.event_id,g.division_id??g.division)};};
 const hist=(base?.games??[]).map(canonical),add:G[]=[];
 for(const r of web.rows){
  if(r.state==='void')continue;
  const done=r.state==='verified';
  const m=ctx?.live_games.find(m=>m.tournament_id===r.tournament_id&&m.division_id===r.division_id&&m.round_number===r.round_number&&m.opponent_id===r.opponent_id);
  const event=`web:${r.tournament_id}`,opponentGo=m?.opponent_go_id??null;
  const kind=r.kind==='bye'?'bye':!done?'pending':forfeits.has(r.result_code??'')?'walkover':'played';
  const outcome=r.kind==='bye'?'win':!done?'pending':r.result_code==='draw'?'draw':r.winner_id===web.athleteId?'win':'loss';
  add.push(canonical({id:m?`web:${m.id}`:`web:${r.tournament_id}:${r.division_id}:${r.round_number}:${r.opponent_id??'bye'}`,
   event_id:event,title:r.title,event_year:Number((r.event_date??'').slice(0,4))||new Date().getFullYear(),event_date:r.event_date,date_status:r.event_date?'verified':'unknown',
   division:r.division_name,division_id:ctx?.division_aliases[`${event}|${r.division_id}`]??r.division_name,pool_label:m?.pool_label??null,round_label:String(r.round_number),board_label:null,
   kind,outcome,opponent_key:opponentGo??r.opponent_id??'',opponent_go_id:opponentGo,opponent_athlete_id:r.opponent_id,opponent_name:r.opponent_name}));
 }
 // No name/round heuristics: distinct source IDs remain separate until an admin confirms a duplicate.
 const unique=new Map<string,G>();
 for(const g of [...hist,...add]){const old=unique.get(g.id);if(old&&(old.outcome!==g.outcome||old.kind!==g.kind||old.event_id!==g.event_id))throw new Error('ผลกระดานเดียวกันขัดแย้ง กรุณาให้ผู้ดูแลตรวจสอบ');unique.set(g.id,g);}
 const games=[...unique.values()];
 const placings=[...new Map([...(base?.placings??[]),...(ctx?.placings??[])].map(p=>{const v={...historicalAward(p),event_id:eventId(p.event_id),division_id:divisionId(p.event_id,p.division_id??p.division)};return [`${v.event_id}|${v.division_id}|${v.pool??''}`,v] as const;})).values()];
 const stats=resultTotals(games,placings);
 return {go_id:base?.go_id??web.goId??'',full_name:base?.full_name??web.name,photo:web.photo||base?.photo||null,stats,games,
  opponents:resultOpponents(games),
  level_history:base?.level_history,placings,results_context:ctx,result_events:[...new Map((ctx?.events??base?.result_events??[]).map(e=>{const id=eventId(e.id);return [id,{...e,id}] as const;})).values()],coverage:{year:null,status:'partial_verified',note:'เฉพาะข้อมูลที่ตรวจสอบแล้ว'}};
}
