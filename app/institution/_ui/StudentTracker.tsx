"use client";

import {useMemo,useState} from "react";
import {DisplayModeToggle,type DisplayMode} from "./DisplayMode";
import type {FanDivision,FanPerson} from "@/lib/go-fan-data";
import {divisionLabel} from "@/lib/division-display";
import {roundsOf} from "@/lib/competition-day.mjs";
import {Avatar} from "./bits";

type Outcome="win"|"loss"|"draw"|"bye"|"pending"|"both_lost";
type RoundRow={round:number;board:number|null;colour:"black"|"white"|null;opponent:string|null;opponentInstitution:string|null;outcome:Outcome};
type Status="playing"|"waiting"|"finished"|"not_started";
export type TrackedStudent={key:string;id:string|null;name:string;photo:string|null;division:string;divisionId:string;total:number;rows:RoundRow[];wins:number;losses:number;status:Status;current:RoundRow|null;nextRound:number|null};

const OUT:Record<Outcome,{label:string;cls:string}>={
  win:{label:"ชนะ",cls:"bg-[#e3f5e9] text-[#17643a] border-[#9fd5b2]"},
  loss:{label:"แพ้",cls:"bg-[#fdecef] text-[#a2283f] border-[#efb3bf]"},
  both_lost:{label:"แพ้ทั้งคู่",cls:"bg-[#fdecef] text-[#a2283f] border-[#efb3bf]"},
  draw:{label:"เสมอ",cls:"bg-[#eef2f7] text-[#41556f] border-[#c6d2e0]"},
  bye:{label:"บาย",cls:"bg-[#eef4ff] text-[#1d4f93] border-[#b9cff0]"},
  pending:{label:"รอผล",cls:"bg-[#fff6d8] text-[#7a5a0b] border-[#e7c766]"},
};
const STATUS:Record<Status,{label:string;cls:string;order:number}>={
  playing:{label:"กำลังแข่ง",cls:"bg-[#fff1c2] text-[#6d4f00] border-[#e2b93b]",order:0},
  waiting:{label:"รอจับคู่รอบถัดไป",cls:"bg-[#e8f1ff] text-[#16488c] border-[#a9c6ee]",order:1},
  not_started:{label:"รอประกาศคู่",cls:"bg-[#f1f4f8] text-[#4f6380] border-[#cfd9e6]",order:2},
  finished:{label:"แข่งครบแล้ว",cls:"bg-[#e3f5e9] text-[#17643a] border-[#9fd5b2]",order:3},
};

/** One card per student per division: where they are now and every round so far. */
export function trackStudents(divisions:FanDivision[],participants:FanPerson[],members:Set<string>):TrackedStudent[]{
  const out:TrackedStudent[]=[];
  for(const d of divisions){
    const people=new Map(d.people);
    const total=roundsOf(d.division);
    const ids=new Set<string>();
    for(const p of participants)if(p.divisionId===d.division.id&&p.athleteId)ids.add(p.athleteId);
    for(const m of d.matches)for(const id of [m.black_athlete_id,m.white_athlete_id])if(members.has(id))ids.add(id);
    for(const b of d.byes)if(members.has(b.athlete_id))ids.add(b.athlete_id);
    for(const p of participants)if(p.divisionId===d.division.id&&!p.athleteId&&!out.some(o=>o.divisionId===d.division.id&&o.name===p.name))
      out.push({key:`${d.division.id}:${p.key}`,id:null,name:p.name,photo:p.photo??null,division:divisionLabel(d.division.name),divisionId:d.division.id,total,rows:[],wins:0,losses:0,status:"not_started",current:null,nextRound:1});
    for(const id of ids){
      const rows:RoundRow[]=[];
      for(const m of d.matches){
        if(m.state==="void"||(m.black_athlete_id!==id&&m.white_athlete_id!==id))continue;
        const black=m.black_athlete_id===id;const opp=black?m.white_athlete_id:m.black_athlete_id;const o=people.get(opp);
        const done=m.state==="verified";
        const outcome:Outcome=!done?"pending":m.result_code==="draw"?"draw":m.winner_athlete_id===id?"win":!m.winner_athlete_id&&/double|both/i.test(m.result_code??"")?"both_lost":"loss";
        rows.push({round:m.round_number,board:m.board_number,colour:black?"black":"white",opponent:o?.name??null,opponentInstitution:o?.institution||null,outcome});
      }
      for(const b of d.byes)if(b.athlete_id===id&&!rows.some(r=>r.round===b.round_number))rows.push({round:b.round_number,board:null,colour:null,opponent:null,opponentInstitution:null,outcome:"bye"});
      rows.sort((a,b)=>a.round-b.round);
      const last=rows.at(-1)??null;
      const status:Status=!last?"not_started":last.outcome==="pending"?"playing":last.round>=total?"finished":"waiting";
      const p=participants.find(x=>x.athleteId===id&&x.divisionId===d.division.id);const person=people.get(id);
      out.push({key:`${d.division.id}:${id}`,id,name:p?.name??person?.name??"นักกีฬา",photo:p?.photo??person?.photo??null,division:divisionLabel(d.division.name),divisionId:d.division.id,total,rows,
        wins:rows.filter(r=>r.outcome==="win"||r.outcome==="bye").length,losses:rows.filter(r=>r.outcome==="loss"||r.outcome==="both_lost").length,
        status,current:status==="playing"?last:null,nextRound:status==="waiting"?(last?.round??0)+1:status==="not_started"?1:null});
    }
  }
  return out.sort((a,b)=>STATUS[a.status].order-STATUS[b.status].order||a.division.localeCompare(b.division,"th")||a.name.localeCompare(b.name,"th"));
}

function Stone({colour}:{colour:"black"|"white"|null}){
  if(!colour)return null;
  return <span aria-label={colour==="black"?"ถือดำ":"ถือขาว"} className={`inline-block h-3.5 w-3.5 shrink-0 rounded-full border ${colour==="black"?"border-black bg-[#111]":"border-[#8a99ad] bg-white"}`}/>;
}

function Now({s}:{s:TrackedStudent}){
  if(s.status==="playing"&&s.current)return <p className="text-[15px] font-bold leading-snug text-[#5a4300]">รอบ {s.current.round} · {s.current.board?`โต๊ะ ${s.current.board}`:"รอเลขโต๊ะ"}<span className="block text-sm font-normal text-[#6d5a20]">{s.current.colour==="black"?"ถือดำ":"ถือขาว"} · พบ {s.current.opponent??"—"}</span></p>;
  if(s.status==="waiting")return <p className="text-[15px] font-semibold leading-snug text-[#16488c]">จบรอบ {s.rows.at(-1)?.round} แล้ว · รอจับคู่รอบ {s.nextRound}</p>;
  if(s.status==="finished")return <p className="text-[15px] font-semibold leading-snug text-[#17643a]">แข่งครบ {s.total} รอบแล้ว</p>;
  return <p className="text-[15px] font-semibold leading-snug text-[#4f6380]">รอประกาศคู่รอบ 1</p>;
}

function Card({s}:{s:TrackedStudent}){
  const played=new Set(s.rows.map(r=>r.round));
  const rest=Array.from({length:Math.max(0,s.total)},(_,i)=>i+1).filter(r=>!played.has(r));
  return <article className={`overflow-hidden rounded-2xl border-2 bg-white ${s.status==="playing"?"border-[#e2b93b]":"border-[#bcd1ec]"}`}>
    <div className="flex gap-3 p-3">
      <span className="block h-[68px] w-[54px] shrink-0 overflow-hidden rounded-xl"><Avatar src={s.photo} name={s.name} zoom className="h-full w-full"/></span>
      <div className="min-w-0 flex-1 space-y-1">
        <h3 className="text-[17px] font-bold leading-snug text-[#123b72] [overflow-wrap:break-word]">{s.name}</h3>
        <p className="text-sm text-[#5b6f88]">{s.division} · ชนะ {s.wins} แพ้ {s.losses}</p>
        <span className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-semibold ${STATUS[s.status].cls}`}>{STATUS[s.status].label}</span>
      </div>
    </div>
    <div className={`border-y px-3 py-2 ${s.status==="playing"?"border-[#f0d98a] bg-[#fff9e6]":"border-[#e2ebf6] bg-[#f6f9fe]"}`}><Now s={s}/></div>
    <ol className="divide-y divide-[#e6edf6]">
      {s.rows.map(r=><li key={r.round} className="flex items-center gap-2 px-3 py-2">
        <span className="w-[3.6rem] shrink-0 whitespace-nowrap text-sm font-semibold text-[#36577f]">รอบ {r.round}</span>
        <div className="min-w-0 flex-1 text-sm leading-snug">
          {r.outcome==="bye"?<span className="text-[#56708e]">ได้บาย (ไม่มีคู่แข่ง)</span>:<>
            <span className="flex items-center gap-1.5 font-semibold text-[#173f73]"><Stone colour={r.colour}/>{r.colour==="black"?"ดำ":"ขาว"} · {r.board?`โต๊ะ ${r.board}`:"รอเลขโต๊ะ"}</span>
            <span className="block text-[#4b6282] [overflow-wrap:break-word]">พบ {r.opponent??"—"}{r.opponentInstitution&&<span className="text-[#7b8da4]"> · {r.opponentInstitution}</span>}</span>
          </>}
        </div>
        <span className={`shrink-0 rounded-lg border px-2.5 py-1 text-sm font-bold ${OUT[r.outcome].cls}`}>{OUT[r.outcome].label}</span>
      </li>)}
      {rest.length>0&&<li className="px-3 py-2 text-sm text-[#7b8da4]">รอบ {rest.length===1?rest[0]:`${rest[0]}–${rest.at(-1)}`} · ยังไม่จับคู่</li>}
    </ol>
  </article>;
}

const SHORT:Record<Outcome,string>={win:"ชนะ",loss:"แพ้",both_lost:"แพ้",draw:"เสมอ",bye:"บาย",pending:"รอผล"};

/** All students on one screen: one row each, one small cell per round (result + table), no sideways scrolling. */
function Table({students}:{students:TrackedStudent[]}){
  const rounds=Math.max(1,...students.map(s=>s.total));
  return <div className="overflow-hidden rounded-2xl border-2 border-[#bcd1ec] bg-white">
    <table className="w-full table-fixed border-collapse text-left">
      <colgroup><col/>{Array.from({length:rounds},(_,i)=><col key={i} style={{width:`${Math.min(13,46/rounds)}%`}}/>)}</colgroup>
      <thead className="bg-[#1550ad] text-white"><tr><th className="px-2 py-2 text-sm font-semibold">นักเรียน</th>{Array.from({length:rounds},(_,i)=><th key={i} className="px-0 py-2 text-center text-xs font-semibold">ร.{i+1}</th>)}</tr></thead>
      <tbody className="divide-y divide-[#e2eaf5]">{students.map(s=>{const by=new Map(s.rows.map(r=>[r.round,r]));return <tr key={s.key} className={s.status==="playing"?"bg-[#fffaea]":""}>
        <td className="px-2 py-2 align-middle">
          <span className="block text-[13px] font-bold leading-snug text-[#123b72]">{s.name.split(/\s+/).filter(Boolean).map((w,i)=><span key={i} className="mr-1 inline-block max-w-full [overflow-wrap:anywhere]">{w}</span>)}</span>
          <span className="block text-[11px] leading-snug text-[#5b6f88]">{s.division} · {s.wins}–{s.losses}</span>
        </td>
        {Array.from({length:rounds},(_,i)=>{const r=by.get(i+1);const off=i+1>s.total;const now=s.current?.round===i+1;
          return <td key={i} className="px-[1px] py-1 text-center align-middle">{off?null:r?<span title={r.opponent?`พบ ${r.opponent}`:undefined} className={`mx-auto flex max-w-[3.4rem] flex-col items-center rounded-md border px-0.5 py-1 leading-tight ${OUT[r.outcome].cls} ${now?"ring-2 ring-[#e2b93b]":""}`}>
            <b className="text-[11px]">{SHORT[r.outcome]}</b><span className="text-[11px] font-semibold opacity-80">{r.outcome==="bye"?"—":r.board??"—"}</span></span>
            :<span className="text-xs text-[#b3c1d3]">·</span>}</td>;})}
      </tr>;})}</tbody>
    </table>
    <p className="border-t border-[#e2eaf5] px-2 py-1.5 text-[11px] text-[#5b6f88]">ร. = รอบ · ตัวเลขในช่อง = โต๊ะ · กรอบเหลือง = กำลังแข่งอยู่ · แตะ “การ์ด” เพื่อดูชื่อคู่แข่งและสีหมาก</p>
  </div>;
}

export default function StudentTracker({students}:{students:TrackedStudent[]}){
  const [filter,setFilter]=useState<Status|"all">("all");
  const [mode,setModeState]=useState<DisplayMode>(()=>{try{const v=typeof window==="undefined"?null:window.localStorage.getItem("gt-institution-display-tracker");return v==="cards"?"cards":"table";}catch{return "table";}});
  const setMode=(v:DisplayMode)=>{setModeState(v);try{window.localStorage.setItem("gt-institution-display-tracker",v);}catch{}};
  const counts=useMemo(()=>{const c:Record<Status,number>={playing:0,waiting:0,not_started:0,finished:0};for(const s of students)c[s.status]++;return c;},[students]);
  const list=filter==="all"?students:students.filter(s=>s.status===filter);
  const chips:[Status|"all",string,number][]=[["all","ทั้งหมด",students.length],["playing","กำลังแข่ง",counts.playing],["waiting","รอจับคู่",counts.waiting],["not_started","รอประกาศคู่",counts.not_started],["finished","แข่งครบ",counts.finished]];
  if(!students.length)return null;
  return <section aria-label="สถานะนักเรียนแต่ละคน" className="space-y-3">
    <div className="flex justify-end"><DisplayModeToggle mode={mode} onChange={setMode}/></div>
    <div className="flex flex-wrap gap-2" role="group" aria-label="กรองตามสถานะ">
      {chips.filter(([k,,n])=>k==="all"||n>0).map(([k,label,n])=><button key={k} type="button" aria-pressed={filter===k} onClick={()=>setFilter(k)}
        className={`min-h-10 rounded-full border-2 px-3.5 text-sm font-semibold ${filter===k?"border-[#1550ad] bg-[#1550ad] text-white":"border-[#bcd1ec] bg-white text-[#1d4f93]"}`}>{label} {n}</button>)}
    </div>
    {mode==="table"?<Table students={list}/>:<div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{list.map(s=><Card key={s.key} s={s}/>)}</div>}
  </section>;
}
