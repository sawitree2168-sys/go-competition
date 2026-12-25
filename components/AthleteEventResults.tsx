'use client';
import {Fragment,useState} from 'react';
import Link from 'next/link';
import type {AthleteHistoryProfile} from '@/lib/central-history';
import {groupResultEvents} from '@/lib/results-statistics';
import {historyWallHref} from '@/lib/history-wall-href';

const wall=(id:string,division:string)=>id.startsWith('web:')?`/tournaments/${encodeURIComponent(id.slice(4))}`:historyWallHref(id,division);
const date=(s:string|null)=>s?new Date(`${s}T00:00:00+07:00`).toLocaleDateString('th-TH',{day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Bangkok'}):'ยังไม่ทราบวันที่';
type Game=AthleteHistoryProfile['games'][number];
export function GameOpponent({game:g,goId}:{game:Game;goId:string}){
 if(g.kind==='bye')return <span>ได้บาย</span>;
 return <span className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
  {g.opponent_go_id?<Link className="font-semibold text-[#1357a2] underline" href={`/athletes/history/${encodeURIComponent(g.opponent_go_id)}`}>{g.opponent_name??'คู่แข่ง'}</Link>:g.opponent_athlete_id?<Link className="font-semibold text-[#1357a2] underline" href={`/athletes/${g.opponent_athlete_id}`}>{g.opponent_name??'คู่แข่ง'}</Link>:<span>{g.opponent_name??'ยังไม่ทราบคู่แข่ง'}</span>}
  {goId&&g.opponent_go_id&&goId!==g.opponent_go_id?<Link className="text-xs font-semibold text-[#1357a2] underline" href={`/head-to-head?a=${encodeURIComponent(goId)}&b=${encodeURIComponent(g.opponent_go_id)}`}>ประวัติการพบกัน</Link>:!g.opponent_go_id&&<span className="text-xs text-[#786330]">ยังไม่เชื่อมประวัติคู่แข่ง</span>}
 </span>;
}
/** Narrow column: break "เหรียญทองแดง" only after "เหรียญ", never inside a word. */
const Award=({text}:{text:string})=>/^เหรียญ./.test(text)?<><span className="inline-block">เหรียญ</span><span className="inline-block">{text.slice(6)}</span></>:<>{text}</>;
const outcome=(g:Game)=>g.kind==='bye'?'ได้บาย':g.kind==='not_played'?'ไม่ได้แข่งขัน':g.kind==='walkover'?(g.outcome==='win'?'ชนะผ่าน':'แพ้ผ่าน'):g.outcome==='win'?'ชนะ':g.outcome==='loss'?'แพ้':g.outcome==='draw'?'เสมอ':'รอผล';
export default function AthleteEventResults({profile,mode}:{profile:AthleteHistoryProfile;mode:'cards'|'table'}){
 const events=groupResultEvents(profile);
 const [open,setOpen]=useState<ReadonlySet<string>>(new Set());
 const toggle=(key:string)=>setOpen(o=>{const n=new Set(o);if(!n.delete(key))n.add(key);return n;});
 return <section aria-labelledby="athlete-event-results" className="space-y-3">
  <h2 id="athlete-event-results" className="text-lg font-bold text-[#0f3570] lg:text-2xl">รายการแข่งขันและอันดับที่ได้รับ</h2>
  {!events.length&&<p className="rounded-xl border-2 border-[#c9daf1] bg-white p-4 text-[#5b6f88]">ยังไม่มีผลการแข่งขันที่ตรวจสอบแล้ว</p>}
  {!events.length?null:mode==='table'?<div className="overflow-hidden rounded-2xl border-2 border-[#2f6fc4] bg-white"><table className="w-full table-fixed border-collapse text-left text-[13px] leading-snug sm:text-sm lg:text-base">
   <colgroup><col className="w-[38%] sm:w-[47%]"/><col className="w-[23%] sm:w-[17%]"/><col className="w-[19%] sm:w-[16%]"/><col className="w-[20%]"/></colgroup>
   <thead className="bg-[#dfedfc] text-[#0f3570]"><tr>{['รายการ / วันที่','รุ่น','อันดับ','กระดาน'].map(t=><th scope="col" key={t} className="border-b border-[#a7c2e2] px-1 py-2 not-last:border-r first:pl-2 first:text-left! lg:p-3">{t}</th>)}</tr></thead>
   <tbody>{events.map((e,i)=><Fragment key={e.id}>{e.divisions.map((d,j)=>{const key=`${e.id}|${d.id}`,isOpen=open.has(key);return <tr key={key} className={`border-b border-[#c9daee] ${i%2?'bg-[#eef5ff]':'bg-white'}`}>
    {j===0&&<td rowSpan={e.divisions.length} className="break-words border-r border-[#c9daee] p-2 text-left! align-top! lg:p-3"><b>{i+1}. {e.title}</b><span className="mt-1 block text-xs text-[#5b6f88]">{date(e.date)}</span></td>}
    <td className="break-words border-r border-[#c9daee] px-0.5 py-2 text-center text-[clamp(10.5px,3.1vw,13px)] sm:px-1 sm:text-sm lg:p-3 lg:text-base">{d.name}</td>
    <td className="break-words border-r border-[#c9daee] px-0.5 py-2 text-center font-bold text-[#765600] sm:px-1 lg:p-3">{d.placings.length?d.placings.map(p=><span key={`${p.pool}|${p.place}`} className="block">{p.pool?`${p.pool}: `:''}{p.place}{p.award&&<span className="block text-[clamp(10px,2.9vw,12px)] font-semibold leading-tight sm:text-xs lg:text-sm"><Award text={p.award}/></span>}</span>):'—'}</td>
    <td className="px-0.5 py-1 text-center lg:p-3"><button type="button" aria-expanded={isOpen} aria-controls={isOpen?`result-detail-${i}-${j}`:undefined} aria-label={`${d.totals.games} กระดาน ${e.title} ${d.name} · ${isOpen?'ซ่อน':'ดู'}ผลรายรอบ`} onClick={()=>toggle(key)} className="min-h-11 w-full font-semibold text-[#1357a2]"><span className="block text-base font-bold leading-tight tabular-nums">{d.totals.games}</span><span className="block text-xs">{isOpen?'ซ่อน ▴':'ดูผล ▾'}</span></button></td>
   </tr>;})}
   {e.divisions.map((d,j)=>open.has(`${e.id}|${d.id}`)&&<tr key={`${d.id}|detail`} id={`result-detail-${i}-${j}`} className="border-b-2 border-[#2f6fc4] bg-[#f7faff]"><td colSpan={4} className="p-3 text-left! lg:p-4">
    <p className="font-bold text-[#0f3570]">{d.name} · ชนะ {d.totals.wins} แพ้ {d.totals.losses} เสมอ {d.totals.draws}</p>
    {!d.games.length?<p className="py-2 text-[#786330]">มีผลสรุปแล้ว ยังไม่มีผลรายรอบ</p>:<ol className="m-0 mt-1 divide-y divide-[#d9e5f4] p-0">{d.games.map(g=><li key={g.id} className="grid list-none grid-cols-[3.5rem_minmax(0,1fr)_auto] items-center gap-2 py-2">
     <span className="text-xs font-bold lg:text-sm">{g.pool_label&&<span className="block">สาย {g.pool_label}</span>}รอบ {g.round_label??'—'}</span>
     <GameOpponent game={g} goId={profile.go_id}/>
     <b className={g.outcome==='win'?'text-[#17643a]':g.outcome==='loss'?'text-[#a2283f]':'text-[#36577f]'}>{outcome(g)}</b>
    </li>)}</ol>}
    <Link className="mt-2 inline-flex min-h-11 items-center rounded-lg border border-[#c9daf1] bg-white px-3 text-sm font-semibold text-[#1357a2]" href={wall(e.id,d.games[0]?.source_division??d.name)}>ดูวอลิสฉบับเต็ม →</Link>
   </td></tr>)}</Fragment>)}</tbody>
  </table></div>:<ol className="m-0 grid items-start gap-3 p-0 lg:grid-cols-2 lg:gap-4">
   {events.map((e,i)=><li key={e.id} className="list-none overflow-hidden rounded-2xl border-[2.5px] border-[#2f6fc4] bg-white shadow-[0_3px_0_#c7d9f2]">
    <header className="border-b-2 border-[#d4a634] bg-gradient-to-r from-[#eef5ff] to-white px-3 py-3 lg:px-5 lg:py-4">
     <h3 className="break-words font-bold leading-snug lg:text-lg text-[#0f3570]">{i+1}. {e.title}</h3>
     <p className="mt-1 text-xs text-[#4f6683] lg:text-sm">{date(e.date)} · {e.divisions.length} รุ่น</p>
    </header>
    <div className="divide-y divide-[#d9e5f4]">
    {e.divisions.map(d=><details key={d.id} className="group">
     <summary className="min-h-14 cursor-pointer list-none px-3 py-3 lg:px-5 lg:py-4 text-[#173f73]">
      <span className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2 lg:p-3">
       <span className="min-w-0"><b className="block break-words text-sm lg:text-base">{d.name}</b><span className="text-xs lg:text-sm">{d.totals.games} กระดาน · ชนะ {d.totals.wins} แพ้ {d.totals.losses} เสมอ {d.totals.draws}</span></span>
       <span className="text-right text-xs"><span className="block font-bold text-[#765600]">{d.placings.length?d.placings.map(p=>`${p.pool?`${p.pool} · `:''}อันดับ ${p.place}${p.award?` · ${p.award}`:''}`).join(' / '):'ยังไม่มีอันดับยืนยัน'}</span><span className="mt-1 block text-[#1357a2]">ดูรายละเอียด ▾</span></span>
      </span>
     </summary>
     <div className="border-t border-[#d9e5f4] px-3 pb-3">
      {!d.games.length?<p className="py-3 text-sm text-[#786330]">มีผลสรุปแล้ว ยังไม่มีผลรายรอบ</p>:<ol className="m-0 divide-y divide-[#e2ebf6] p-0">{d.games.map(g=><li key={g.id} className="grid list-none grid-cols-[3.5rem_minmax(0,1fr)_auto] items-start gap-2 py-3 text-sm">
       <span className="text-xs font-bold">{g.pool_label&&<span className="block">สาย {g.pool_label}</span>}รอบ {g.round_label??'—'}</span>
       <GameOpponent game={g} goId={profile.go_id}/>
       <b className={g.outcome==='win'?'text-[#17643a]':g.outcome==='loss'?'text-[#a2283f]':'text-[#36577f]'}>{outcome(g)}</b>
      </li>)}</ol>}
      <p className="mb-2 text-xs text-[#5b6f88]">ชนะ {d.totals.win_percent==null?'—':`${d.totals.win_percent}%`} {d.totals.byes>0&&` · รวมบาย ${d.totals.byes}`}{d.totals.walkovers>0&&` · รวมชนะผ่าน/แพ้ผ่าน ${d.totals.walkovers}`}</p>
      <Link href={wall(e.id,d.games[0]?.source_division??d.name)} className="inline-flex min-h-10 items-center rounded-lg border border-[#c9daf1] px-3 text-sm font-semibold text-[#1357a2]">ดูวอลิสฉบับเต็ม →</Link>
     </div>
    </details>)}
    </div>
   </li>)}
  </ol>}
 </section>;
}
