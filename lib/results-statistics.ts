import type {AthleteHistoryProfile, Placing,HistoryOpponent} from './central-history';
type Game=AthleteHistoryProfile['games'][number];
export const isPlayedGame=(g:Game)=>g.kind==='played'&&['win','loss','draw'].includes(g.outcome);
/** Owner's rule (25 Dec 2026): totals follow the wall list. A bye or walkover win is a win, a walkover loss is a loss.
 *  Head-to-head (resultOpponents, meetingStats) still counts only games the two athletes really played. */
export const isCountedGame=(g:Game)=>g.kind==='bye'||isPlayedGame(g)||(g.kind==='walkover'&&['win','loss'].includes(g.outcome));
export const isWin=(g:Game)=>isCountedGame(g)&&(g.kind==='bye'||g.outcome==='win');
export function resultTotals(games:Game[],placings:Placing[]=[]){
 const counted=games.filter(isCountedGame),wins=counted.filter(isWin).length;
 const events=new Set([...games.map(g=>g.event_id),...placings.map(p=>p.event_id)]);
 const divisions=new Set([...games.map(g=>`${g.event_id}|${g.division_id??g.division}`),...placings.map(p=>`${p.event_id}|${p.division_id??p.division}`)]);
 const knownAwardDivisions=new Set(placings.filter(p=>p.award_confirmed).map(p=>`${p.event_id}|${p.division_id??p.division}`));
 const awarded=new Set(placings.filter(p=>p.award_confirmed&&p.award).map(p=>`${p.event_id}|${p.division_id??p.division}|${p.pool??''}`));
 return {games:counted.length,wins,losses:counted.filter(g=>g.kind!=='bye'&&g.outcome==='loss').length,draws:counted.filter(g=>g.kind!=='bye'&&g.outcome==='draw').length,
  events:events.size,divisions:divisions.size,awards:awarded.size,awards_pending:placings.some(p=>p.award_confirmed!==true)||[...divisions].some(d=>!knownAwardDivisions.has(d)),
  byes:games.filter(g=>g.kind==='bye').length,walkovers:games.filter(g=>g.kind==='walkover').length,
  win_percent:counted.length?Math.round(10000*wins/counted.length)/100:null};
}
/** Pools never create another event or division. Include verified standings even without round data. */
export function groupResultEvents(profile:AthleteHistoryProfile){
 const groups=new Map<string,{id:string;title:string;date:string|null;year:number;divisions:Map<string,{id:string;name:string;games:Game[];placings:Placing[]}>}>();
 const event=(id:string)=>{
  const found=groups.get(id);if(found)return found;
  const g=profile.games.find(g=>g.event_id===id),meta=profile.result_events?.find(e=>e.id===id);
  const row={id,title:meta?.title??g?.title??'รายการแข่งขัน',date:meta?.event_date??g?.event_date??null,year:meta?.event_year??g?.event_year??0,divisions:new Map<string,{id:string;name:string;games:Game[];placings:Placing[]}>()};
  groups.set(id,row);return row;
 };
 const division=(id:string,key:string,name:string)=>{const e=event(id);let d=e.divisions.get(key);if(!d){d={id:key,name,games:[],placings:[]};e.divisions.set(key,d);}return d;};
 for(const g of profile.games)division(g.event_id,g.division_id??g.division,g.division).games.push(g);
 for(const p of profile.placings??[])division(p.event_id,p.division_id??p.division,p.division).placings.push(p);
 return [...groups.values()].sort((a,b)=>(b.date??'').localeCompare(a.date??'')||a.id.localeCompare(b.id)).map(e=>({...e,divisions:[...e.divisions.values()].map(d=>({...d,games:[...d.games].sort((a,b)=>(a.pool_label??'').localeCompare(b.pool_label??'')||String(a.round_label).localeCompare(String(b.round_label),'en',{numeric:true})),totals:resultTotals(d.games,d.placings)}))}));
}

export function resultOpponents(games:Game[]){
 const byPerson=new Map<string,HistoryOpponent>();
 for(const g of games){if(!isPlayedGame(g)||!g.opponent_key)continue;const key=g.opponent_go_id??g.opponent_key;
  const row=byPerson.get(key)??{opponent_key:key,opponent_go_id:g.opponent_go_id,opponent_name:g.opponent_name??'—',games:0,wins:0,losses:0,draws:0};
  row.games++;if(g.outcome==='win')row.wins++;else if(g.outcome==='loss')row.losses++;else if(g.outcome==='draw')row.draws++;byPerson.set(key,row);
 }
 return [...byPerson.values()].sort((a,b)=>b.games-a.games||a.opponent_name.localeCompare(b.opponent_name,'th'));
}

/** Compare win rates between Events, never between divisions of the same Event. */
export function resultDevelopment(games:Game[]){
 const events=new Map<string,Game[]>();
 for(const game of games){const rows=events.get(game.event_id)??[];rows.push(game);events.set(game.event_id,rows);}
 const list=[...events].map(([id,rows])=>{
  const totals=resultTotals(rows);
  return {id,title:rows[0].title,date:rows[0].event_date,year:rows[0].event_year,rate:totals.win_percent,games:totals.games,wins:totals.wins,delta:null as number|null};
 }).filter((e):e is typeof e&{rate:number}=>e.rate!=null).sort((a,b)=>(a.date??'').localeCompare(b.date??'')||a.id.localeCompare(b.id));
 list.forEach((e,i)=>{e.delta=i?Math.round((e.rate-list[i-1].rate)*100)/100:null;});
 return list;
}

// Go Association announcement: One Dan places 1–3 have cash prizes.
// https://www.thaigo.org/เปิดรับสมัคร-1st-capychessgo-festival-and-seacon-square-srinakarin/
export function historicalAward(placing: Placing): Placing {
  if (placing.award_confirmed || placing.event_id !== 'association:130969' || placing.division !== '1 Dan') return placing;
  if (![1, 2, 3].includes(placing.place)) return placing;
  return { ...placing, award: placing.place === 1 ? 'ถ้วยรางวัลและเงินรางวัล' : 'เงินรางวัล', award_confirmed: true };
}

/** Association podium records and explicitly named prizes are confirmed achievements. */
export function registryAwardCount(profile:AthleteHistoryProfile, rows:{d:string|null;e:string;t:string;p?:number|null}[], year:string) {
 const eventKey=(name:string,date:string|null)=>`${date??''}|${name.replace(/\s*\(\s*\d{1,2}\/\d{1,2}\/\d{2,4}\s*\)\s*$/,'').trim().toLowerCase().replace(/\s+/g,' ')}`;
 if(!rows.length)return 0;
 const events=new Map(profile.games.map(g=>[g.event_id,eventKey(g.title,g.event_date)]));
 for(const e of profile.result_events??[])events.set(e.id,eventKey(e.title,e.event_date));
 const recorded=new Set((profile.placings??[]).filter(p=>p.award_confirmed&&p.award).map(p=>events.get(p.event_id)));
 const counted=new Set<string>();
 for(const row of rows){
  if(year!=='all'&&row.d?.slice(0,4)!==year)continue;
  const podium=row.p!=null&&[1,2,3].includes(row.p)&&/^ที่\s*[123](?:\s|$)/.test(row.t.trim());
  if(!podium&&!/เหรียญ(?:ทองแดง|ทอง|เงิน)|ถ้วยรางวัล/.test(row.t))continue;
  const key=eventKey(row.e,row.d);
  if(!recorded.has(key))counted.add(`${key}|${row.t.trim()}`);
 }
 return counted.size;
}
