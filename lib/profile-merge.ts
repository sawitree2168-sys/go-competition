import type {AthleteHistoryProfile,HistoryOpponent} from './central-history';
import type {GameRow} from '@/app/athletes/[id]/AthleteProfile';

type G=AthleteHistoryProfile['games'][number];
const norm=(s:string|null|undefined)=>(s??'').replace(/\s+/g,'').toLowerCase();

/**
 * One profile for a web athlete: the central history (association + 1go) plus results from this site
 * that are not in the history yet. Games already in the history are not counted twice.
 */
export function mergeWebIntoHistory(base:AthleteHistoryProfile|null,web:{name:string;photo:string|null;goId:string|null;rows:GameRow[];athleteId:string}):AthleteHistoryProfile{
  const year=2026;
  const hist=base?.games??[];
  const eventIds=new Map(hist.map(g=>[`${norm(g.title)}|${g.event_date}`,g.event_id]));
  const seen=new Set(hist.map(g=>`${norm(g.title)}|${g.event_date}|${norm(g.division)}|${g.round_label}`));
  const add:G[]=[];
  for(const r of web.rows){
    if(r.state==='void')continue;
    const k=`${norm(r.title)}|${r.event_date}|${norm(r.division_name)}|${r.round_number}`;
    if(seen.has(k))continue;
    seen.add(k);
    const done=r.state==='verified';
    const outcome=r.kind==='bye'?'win':!done?'pending':r.result_code==='draw'?'draw':r.winner_id===web.athleteId?'win':'loss';
    add.push({id:`web:${r.tournament_id}:${r.division_id}:${r.round_number}`,event_id:eventIds.get(`${norm(r.title)}|${r.event_date}`)??`web:${r.tournament_id}`,title:r.title,event_year:Number((r.event_date??'').slice(0,4))||year,event_date:r.event_date,date_status:'verified',division:r.division_name,round_label:String(r.round_number),board_label:null,
      kind:r.kind==='bye'?'bye':done?'played':'pending',outcome,opponent_key:r.opponent_id??`name:${norm(r.opponent_name)}`,opponent_go_id:null,opponent_name:r.opponent_name});
  }
  const games=[...hist,...add];
  const {stats,opponents}=summarise(games);
  return {
    go_id:base?.go_id??web.goId??'',full_name:base?.full_name??web.name,photo:base?.photo||web.photo,
    stats,games,opponents,
    level_history:base?.level_history,placings:base?.placings??[],coverage:base?.coverage??{year:null,status:'web',note:''},
  };
}

/** Stats and opponents from the games themselves (verified played games only). */
export function summarise(games:G[]){
  const counted=games.filter(g=>g.kind==='played'||g.kind==='walkover');
  const wins=counted.filter(g=>g.outcome==='win').length,losses=counted.filter(g=>g.outcome==='loss').length,draws=counted.filter(g=>g.outcome==='draw').length;
  const opp=new Map<string,HistoryOpponent>();
  for(const g of counted){if(!g.opponent_key)continue;const o=opp.get(g.opponent_key)??{opponent_key:g.opponent_key,opponent_go_id:g.opponent_go_id,opponent_name:g.opponent_name??'—',games:0,wins:0,losses:0,draws:0};
    o.games++;if(g.outcome==='win')o.wins++;else if(g.outcome==='loss')o.losses++;else if(g.outcome==='draw')o.draws++;opp.set(g.opponent_key,o);}
  return {stats:{games:counted.length,wins,losses,draws,events:new Set(games.map(g=>g.event_id)).size,win_percent:counted.length?Math.round(wins/counted.length*10000)/100:null},
    opponents:[...opp.values()].sort((a,b)=>b.games-a.games||a.opponent_name.localeCompare(b.opponent_name,'th'))};
}

/** One year of a profile (or every year when `year` is null), stats recomputed from that year's games. */
export function profileForYear(p:AthleteHistoryProfile,year:number|null):AthleteHistoryProfile{
  if(year==null)return p;
  const games=p.games.filter(g=>g.event_year===year);
  const ids=new Set(games.map(g=>g.event_id));
  return {...p,games,...summarise(games),placings:(p.placings??[]).filter(x=>ids.has(x.event_id)),coverage:{...p.coverage,year}};
}
