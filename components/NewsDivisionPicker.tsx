"use client";
import {useEffect,useState} from 'react';
import CompetitionPanel from './CompetitionPanel';
import {ResultsContent} from './ResultsPattern';
import type {Story} from '@/lib/site-news';
import type {WallGame} from '@/lib/news-wall';
import {wallDivisionKey} from '@/lib/wall-division';
import type {PatternPlayer} from '@/lib/results-pattern';

/**
 * News article results: pick one division, then read it as the approved cards or the fitted wall list, and download
 * exactly what is on screen as PNG or PDF (with or without athlete photos). Owner request, 6 Dec 2026.
 * The choice is kept in ?division= so a shared link opens the same division; it is read in the browser so the
 * article itself stays cacheable.
 */
export default function NewsDivisionPicker({divisions,games,unavailable}:{divisions:Story[];games:WallGame[];unavailable:boolean}){
 const [index,setIndex]=useState(0);
 const [view,setView]=useState<'cards'|'wall'>('cards');
 useEffect(()=>{
  const wanted=new URLSearchParams(window.location.search).get('division');
  const found=wanted?divisions.findIndex(d=>d.division===wanted):-1;
  if(found<=0)return;
  const t=window.setTimeout(()=>setIndex(found)); // after hydration, so the server HTML (first division) matches
  return()=>window.clearTimeout(t);
 },[divisions]);
 const choose=(i:number)=>{
  setIndex(i);
  try{const url=new URL(window.location.href);url.searchParams.set('division',divisions[i]?.division??'');window.history.replaceState(null,'',url);}catch{/* keep the selection on screen */}
 };
 const story=divisions[index]??divisions[0];
 if(!story)return null;
 const own=games.filter(g=>g.division===wallDivisionKey(story.division??''));
 const rounds=new Set([...own.map(g=>String(g.round)),...(story.people as PatternPlayer[]).flatMap(p=>(p.round_results??[]).map(c=>c.round))]).size;
 const sources=[...new Set(own.flatMap(g=>g.sourceUrl?[g.sourceUrl]:[]))];
 return <div className="space-y-3">
  {divisions.length>1&&<nav aria-label="เลือกรุ่น" className="rounded-2xl border-2 border-[#bcd1eb] bg-[#f4f8fe] p-3">
   <p className="mb-2 font-bold text-[#0a1f4d]">เลือกรุ่น <span className="font-normal text-[#4c6283]">({divisions.length} รุ่น)</span></p>
   <div className="flex flex-wrap gap-2">
    {divisions.map((d,i)=><button key={d.id} type="button" aria-pressed={i===index} onClick={()=>choose(i)}
     className={`min-h-11 rounded-xl border-2 px-3 text-sm font-bold ${i===index?'border-[#0b53ad] bg-[#0b53ad] text-white':'border-[#94b2d7] bg-white text-[#12335e]'}`}>
     {d.division} <span className={i===index?'text-white/80':'text-[#5b6f8c]'}>· {d.people.length} คน</span>
    </button>)}
   </div>
  </nav>}
  <CompetitionPanel key={story.id} actionsAtTop title={`ผลการแข่งขัน ${story.division??''}`} context={`${story.event} · ${story.division??''}`}
   exportWidth={view==='wall'?Math.max(1200,600+rounds*75):1000}>
   {unavailable&&<p role="status" className="m-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">โหลดผลรายรอบบางส่วนไม่สำเร็จ กรุณาลองใหม่</p>}
   <ResultsContent story={story} games={games} view={view} onViewChange={setView}/>
   {!!sources.length&&<p className="p-3 text-xs text-blue-800" data-export-ignore="true">อ้างอิงต้นทาง: {sources.map((url,i)=><a key={url} href={url} target="_blank" rel="noreferrer" className="mr-3 underline">ตารางผล {i+1}</a>)}</p>}
  </CompetitionPanel>
 </div>;
}
