"use client";
import {useState} from 'react';
import {crossTable,standingRows} from '@/lib/competition-day.mjs';
import {EventResults} from '@/components/ResultsPattern';
import {resultStory,type PatternPlayer} from '@/lib/results-pattern';

export type CrossRow={athlete_id:string|null;display_name:string|null;institution?:string|null;current_rank?:string|null;score:number|string;sos:number|string;sosos:number|string;withdrawn?:boolean};
export type CrossMatch={round_number:number;black_athlete_id:string;white_athlete_id:string;winner_athlete_id:string|null;result_code:string|null;state:string};
export type CrossBye={round_number:number;athlete_id:string};
type Cell={round:number;text:string;kind:string;forfeit:boolean;opponentId?:string};
type Row=CrossRow&{no:number;cells:Cell[]};
export function shortRank(label?:string|null){
 if(!label)return null;
 const s=label.toLowerCase().replace(/\s+/g,''),n=s.match(/\d+/)?.[0];
 if(n&&/dan|ดั้ง|\dd$/.test(s))return `${n}d`;
 if(n&&/kyu|คิว|\dk$/.test(s))return `${n}k`;
 return label;
}
/** Keep the established cross-table calculations; only the shared presentation changes. */
export default function CrossTable({title,rows,matches,byes,rounds=5,large=false,medals,photos,opponentNames}:{
 title:string;rows:CrossRow[];matches:CrossMatch[];byes:CrossBye[];rounds?:number;large?:boolean;
 opponentNames?:Record<string,string>;medals?:Record<string,string>;photos?:Record<string,string|null|undefined>;
}){
 const [query,setQuery]=useState('');
 const table=crossTable(standingRows(rows,matches,byes),matches,byes,rounds) as Row[];
 const names = new Map(table.map(row => [row.athlete_id, row.display_name]));
 const needle=query.trim().toLocaleLowerCase('th');
 const shown=table.filter(r=>!needle||`${r.display_name??''} ${r.institution??''}`.toLocaleLowerCase('th').includes(needle));
 const recorded=table.some(r=>r.cells.some(c=>['win','loss','draw','bye'].includes(c.kind)));
 const people:PatternPlayer[]=shown.map(r=>({placing:recorded?r.no:null,go_id:'',full_name:r.display_name??'—',athlete_id:r.athlete_id,institution:r.institution,
  photo:r.athlete_id?photos?.[r.athlete_id]:null,withdrawn:r.withdrawn,award:r.athlete_id?medals?.[r.athlete_id]:null,
  points:Number(r.score),sos:Number(r.sos),sosos:Number(r.sosos),wins:r.cells.filter(c=>c.kind==='win'||c.kind==='bye').length,
  losses:r.cells.filter(c=>c.kind==='loss').length,byes:r.cells.filter(c=>c.kind==='bye').length,
  round_results:r.cells.map(c=>({round:String(c.round),token:c.text,outcome:c.kind,walkover:c.forfeit,
   opponent:c.opponentId ? opponentNames?.[c.opponentId] ?? names.get(c.opponentId) : null,
   opponent_athlete_id:c.opponentId}))}));
 const complete=table.length>0&&table.every(r=>r.withdrawn||r.cells.every(c=>['win','loss','draw','bye'].includes(c.kind)));
 return <section className="min-w-0 space-y-3">
  <label className="block p-2" data-export-ignore="true"><span className="sr-only">ค้นหานักกีฬา</span><input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="ค้นหานักกีฬา…" className="min-h-11 w-full rounded-xl border border-blue-200 bg-white px-3 text-base"/></label>
  <EventResults story={resultStory(title,title,people,complete)} ranked={recorded} roundLabels={Array.from({length:table[0]?.cells.length??rounds},(_,i)=>String(i+1))} {...(large?{view:'wall' as const,showControls:false}:{})}/>
  {!shown.length&&<p role="status">ไม่พบนักกีฬาที่ค้นหา</p>}
 </section>;
}
