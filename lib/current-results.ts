import type {SupabaseClient} from '@supabase/supabase-js';
import type {ResultEvent} from './public-site';
import type {BoardRow} from '@/app/tournaments/[id]/_ui/data';
import {divisionProgress} from './competition-dashboard.mjs';

/** Use the public board RPC: raw match tables deliberately deny anonymous SELECT. */
export async function loadCurrentResults(db:SupabaseClient|null):Promise<ResultEvent[]>{
 if(!db)return [];
 type D={id:string;name:string;total_rounds:number|null;pool_total_rounds:Record<string,number>|null;gt_tournaments:{id:string;title:string;event_date:string|null;published:boolean}};
 const dv=await db.from('gt_divisions').select('id,name,total_rounds,pool_total_rounds,gt_tournaments!inner(id,title,event_date,published,pairing_preview)').eq('gt_tournaments.published',true).eq('gt_tournaments.pairing_preview',false).limit(500);
 if(dv.error||!dv.data?.length)return [];
 const out=new Map<string,ResultEvent>();
 // Bound concurrency: do not fan out hundreds of standings requests on a busy database.
 for(const d of dv.data as unknown as D[]){
  const board=await db.rpc('gt_division_board_v2',{p_division:d.id});
  if(board.error)continue;
  const rows=(board.data??[]) as BoardRow[];
  const matches=rows.filter(r=>r.kind==='match'&&r.state!=='void');
  const byes=rows.filter(r=>r.kind==='bye');
  if(!matches.some(m=>m.state==='verified'))continue;
  const photoResult=await db.rpc('gt_division_photos_v1',{p_division:d.id});
  const photos=new Map<string,string>((photoResult.error?[]:photoResult.data??[]).filter((p:{photo:string|null})=>p.photo?.trim()).map((p:{athlete_id:string;photo:string})=>[p.athlete_id,p.photo.trim()]));
  const pools=[...new Set([...matches,...byes].map(r=>r.pool_label??''))];
  for(const pool of pools){
   const rounds=d.pool_total_rounds?.[pool]??d.total_rounds??5;
   if(!divisionProgress(matches.filter(m=>(m.pool_label??'')===pool),byes.filter(b=>(b.pool_label??'')===pool),rounds).complete)continue;
   const st=await db.rpc('gt_division_standings_v3',{p_division:d.id,p_pool:pool||null});
   type S={athlete_id:string|null;pos:number;display_name:string;institution:string|null;wins:number;losses:number;draws:number;byes:number;score:number;sos:number;sosos:number;withdrawn:boolean};
   const standings=(st.data??[]) as S[];
   if(st.error||!standings.length||!standings.every(s=>s.withdrawn||Number(s.wins)+Number(s.losses)+Number(s.draws||0)+Number(s.byes)>=rounds))continue;
   const ev=d.gt_tournaments;let event=out.get(ev.id);
   if(!event){event={title:ev.title,date:ev.event_date,complete:true,divisions:[]};out.set(ev.id,event);}
   event.divisions.push({division:pool?`${d.name} ${pool}`:d.name,people:standings.map(s=>({placing:s.pos,go_id:'',full_name:s.display_name,institution:s.institution,athlete_id:s.athlete_id,photo:s.athlete_id?photos.get(s.athlete_id)??null:null,wins:s.wins,losses:s.losses,byes:s.byes,points:s.score,sos:s.sos,sosos:s.sosos}))});
  }
 }
 return [...out.values()];
}
