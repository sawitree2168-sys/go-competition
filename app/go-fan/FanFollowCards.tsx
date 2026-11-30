"use client";
import {useState} from "react";
import type {FanDivision,FanPerson} from "@/lib/go-fan-data";
import {divisionLabel} from "@/lib/division-display";
import {roundsOf} from "@/lib/competition-day.mjs";
import {trackStudents,type TrackedStudent} from "@/app/institution/_ui/StudentTracker";
import AthleteAvatar from "@/components/AthleteAvatar";

type Item={key:string;person:{name:string;institution?:string;divisionName:string;photo?:string|null};participant?:FanPerson;division?:FanDivision};
const TONE:Record<string,string>={
  win:"bg-[#e3f5e9] text-[#17643a] border-[#9fd5b2]",loss:"bg-[#fdecef] text-[#a2283f] border-[#efb3bf]",both_lost:"bg-[#fdecef] text-[#a2283f] border-[#efb3bf]",
  draw:"bg-[#eef2f7] text-[#41556f] border-[#c6d2e0]",bye:"bg-[#eef4ff] text-[#1d4f93] border-[#b9cff0]",pending:"bg-[#fff6d8] text-[#7a5a0b] border-[#e7c766]"};
const LABEL:Record<string,string>={win:"ชนะ",loss:"แพ้",both_lost:"แพ้",draw:"เสมอ",bye:"บาย",pending:"รอผล"};

function Card({item,onSelect,onUnfollow}:{item:Item;onSelect:()=>void;onUnfollow:()=>void}){
  const [open,setOpen]=useState(false);
  const p=item.participant;const d=item.division;
  const t:TrackedStudent|undefined=p&&d?trackStudents([d],[p],new Set(p.athleteId?[p.athleteId]:[])).find(s=>s.id===p.athleteId||s.name===p.name):undefined;
  const total=d?roundsOf(d.division):5;const rows=t?.rows??[];const last=rows.at(-1);
  const wins=t?.wins??0,losses=t?.losses??0;
  // up to 5 rounds per line; 6-7 rounds wrap onto a second line instead of shrinking
  const cols=Math.min(5,Math.max(1,total));
  return <li className={`gf-fan-card overflow-hidden rounded-2xl border-2 bg-white ${t?.status==="playing"?"border-[#e2b93b]":"border-[#bcd1ec]"}`}>
    <div className="flex items-center gap-3 p-3">
      <span className="block h-[60px] w-12 shrink-0 overflow-hidden rounded-xl"><AthleteAvatar src={item.person.photo??null} name={item.person.name} variant="portrait" className="h-full w-full"/></span>
      <button type="button" onClick={onSelect} className="min-w-0 flex-1 text-left">
        <strong className="block text-[16px] font-bold leading-snug text-[#123b72]">{item.person.name.split(/\s+/).filter(Boolean).map((w,i)=><span key={i} className="mr-1 inline-block max-w-full [overflow-wrap:anywhere]">{w}</span>)}</strong>
        <small className="block text-[13px] leading-snug text-[#5b6f88]">{[item.person.institution,divisionLabel(item.person.divisionName)].filter(Boolean).join(" · ")}{rows.length>0&&` · ชนะ ${wins} แพ้ ${losses}`}</small>
      </button>
      <button type="button" onClick={onUnfollow} aria-label={`เลิกติดตาม ${item.person.name}`} className="grid h-11 w-11 shrink-0 place-items-center text-2xl text-[#e0a800]">★</button>
    </div>
    {!p?<p className="px-3 pb-3 text-[13px] text-[#7b8da4]">ไม่พบชื่อในรายชื่อล่าสุดของรายการนี้</p>:<>
      <div className="grid gap-1 px-3 pb-2" style={{gridTemplateColumns:`repeat(${cols},minmax(0,1fr))`}}>{Array.from({length:total},(_,i)=>{const r=rows.find(x=>x.round===i+1);const now=t?.status==="playing"&&r===last;
        return <div key={i} className={`rounded-lg border py-1 text-center leading-tight ${r?TONE[r.outcome]:"border-dashed border-[#cdd8e6] text-[#9aabc0]"} ${now?"ring-2 ring-[#e2b93b]":""}`}>
          <span className="block text-[10px] font-semibold opacity-80">รอบ {i+1}</span><b className="block text-[13px]">{r?LABEL[r.outcome]:"–"}</b><span className="block min-h-[1.2em] text-[10px] opacity-80">{r?.board?`โต๊ะ ${r.board}`:r?.outcome==="bye"?"—":""}</span></div>;})}</div>
      {t?.status==="playing"&&last&&<p className="border-t border-[#f0d98a] bg-[#fff9e6] px-3 py-2 text-[14px] font-bold leading-snug text-[#5a4300]">ตอนนี้: รอบ {last.round} · {last.board?`โต๊ะ ${last.board}`:"รอเลขโต๊ะ"} · ถือ{last.colour==="black"?"ดำ":"ขาว"} · พบ {last.opponent??"—"}</p>}
      {!rows.length&&<p className="border-t border-[#e2ebf6] bg-[#f6f9fe] px-3 py-2 text-[14px] font-semibold text-[#4f6380]">รอประกาศคู่รอบ 1</p>}
      {rows.length>0&&(open?<ol className="divide-y divide-[#e6edf6] border-t border-[#e2ebf6]">{rows.map(r=><li key={r.round} className="flex items-center gap-2 px-3 py-2 text-[14px]">
          <span className="w-[3.6rem] shrink-0 whitespace-nowrap font-semibold text-[#36577f]">รอบ {r.round}</span>
          <span className="min-w-0 flex-1 leading-snug">{r.outcome==="bye"?<span className="text-[#56708e]">ได้บาย</span>:<><b className="text-[#173f73]">{r.colour==="black"?"ดำ":"ขาว"} · {r.board?`โต๊ะ ${r.board}`:"รอเลขโต๊ะ"}</b><span className="block text-[#4b6282] [overflow-wrap:break-word]">พบ {r.opponent??"—"}{r.opponentInstitution&&<span className="text-[#7b8da4]"> · {r.opponentInstitution}</span>}</span></>}</span>
          <span className={`shrink-0 rounded-lg border px-2 py-0.5 font-bold ${TONE[r.outcome]}`}>{LABEL[r.outcome]}</span></li>)}
          <li><button type="button" onClick={()=>setOpen(false)} className="w-full py-2 text-[14px] font-semibold text-[#1357a2]">ย่อ ▴</button></li></ol>
        :<button type="button" onClick={()=>setOpen(true)} className="w-full border-t border-[#e2ebf6] py-2 text-[14px] font-semibold text-[#1357a2]">ดูคู่แข่งทุกรอบ ▾</button>)}
    </>}
  </li>;
}

/** Every followed athlete at once: one card each with every round (result + table) and where they are now. */
export default function FanFollowCards({items,onSelect,onUnfollow,otherEvents}:{items:Item[];onSelect:(key:string)=>void;onUnfollow:(key:string)=>void;otherEvents:number}){
  return <section className="gf-fan-cards space-y-2" aria-label="นักกีฬาที่ติดตามทั้งหมด">
    <h2 className="text-[17px] font-bold text-[#123b72]">★ นักกีฬาที่ติดตาม ({items.length})</h2>
    <ul className="grid gap-3 lg:grid-cols-2">{items.map(it=><Card key={it.key} item={it} onSelect={()=>onSelect(it.key)} onUnfollow={()=>onUnfollow(it.key)}/>)}</ul>
    {otherEvents>0&&<p className="text-[13px] text-[#5b6f88]">ติดตามในรายการอื่นอีก {otherEvents} คน · เลือกรายการแข่งขันด้านบน</p>}
  </section>;
}
