"use client";
import {useState} from "react";
import AthleteAvatar from "@/components/AthleteAvatar";
import type {TrackedStudent} from "./StudentTracker";

/** One look for round results everywhere (institution tracking + GO FAN). */
export const TONE:Record<string,string>={
  win:"bg-[#e3f5e9] text-[#17643a] border-[#8fcda6]",loss:"bg-[#fdecef] text-[#a2283f] border-[#eba9b7]",both_lost:"bg-[#fdecef] text-[#a2283f] border-[#eba9b7]",
  draw:"bg-[#eef2f7] text-[#41556f] border-[#c6d2e0]",bye:"bg-[#eaf2ff] text-[#1d4f93] border-[#aac5ee]",pending:"bg-[#fff4cc] text-[#6f5200] border-[#e2bd4f]"};
export const LABEL:Record<string,string>={win:"ชนะ",loss:"แพ้",both_lost:"แพ้",draw:"เสมอ",bye:"บาย",pending:"รอผล"};

type Cell={outcome:string;board:number|null}|undefined;
/** A single round: round number on top, result in the middle (largest), table at the bottom. */
export function RoundCell({round,cell,now=false,size="card",resultLabel}:{round:number;cell:Cell;now?:boolean;size?:"card"|"table";resultLabel?:string}){
  const card=size==="card";
  return <div className={`flex flex-col items-center justify-center rounded-xl border-2 text-center leading-tight ${card?"min-h-[64px] px-0.5 py-1.5":"min-h-[50px] px-0 py-1 border-[1.5px]"} ${cell?TONE[cell.outcome]:"border-dashed border-[#cfdae8] bg-white text-[#a3b2c5]"} ${now?"outline outline-[3px] outline-offset-0 outline-[#e2b93b]":""}`}>
    {card&&<span className="text-[11px] font-semibold opacity-75">รอบ {round}</span>}
    <b className={card?"text-[15px]":"text-[13px]"}>{cell?(resultLabel??(card||cell.outcome!=="pending"?LABEL[cell.outcome]:"รอ")):"–"}</b>
    <span className={`${card?"text-[11px]":"text-[12px]"} min-h-[1.25em] font-semibold opacity-80`}>{cell?.board?(card?`โต๊ะ ${cell.board}`:cell.board):cell?.outcome==="bye"?"—":""}</span>
  </div>;
}

/** Name split by word so a line never breaks inside a first name or surname. */
export function Words({text}:{text:string}){return <>{text.split(/\s+/).filter(Boolean).map((w,i)=><span key={i} className="mr-[0.28em] inline-block max-w-full [overflow-wrap:anywhere]">{w}</span>)}</>;}

export default function RoundCard({s,institution,onSelect,onUnfollow}:{s:TrackedStudent;institution?:string;onSelect?:()=>void;onUnfollow?:()=>void}){
  const [open,setOpen]=useState(false);
  const rows=s.rows;const last=rows.at(-1);const playing=s.status==="playing";
  const cols=Math.min(5,Math.max(1,s.total));
  const Name=onSelect?"button":"div";
  return <li className={`list-none overflow-hidden rounded-2xl border-2 bg-white ${playing?"border-[#e2b93b]":"border-[#bcd1ec]"}`}>
    <div className="flex items-center gap-3 p-3">
      <span className="block h-[64px] w-[52px] shrink-0 overflow-hidden rounded-xl"><AthleteAvatar src={s.photo} name={s.name} variant="portrait" zoom className="h-full w-full"/></span>
      <Name {...(onSelect?{type:"button" as const,onClick:onSelect}:{})} className="min-w-0 flex-1 text-left">
        <strong className="block text-[17px] font-bold leading-snug text-[#123b72]"><Words text={s.name}/></strong>
        <small className="block text-[13px] leading-snug text-[#5b6f88]">{[institution,s.division,rows.length>0?`ชนะ ${s.wins} แพ้ ${s.losses}`:null].filter(Boolean).map((t,i)=><span key={i} className="inline-block whitespace-nowrap">{i>0&&<span className="px-1">·</span>}{t}</span>)}</small>
      </Name>
      {onUnfollow&&<button type="button" onClick={onUnfollow} aria-label={`เลิกติดตาม ${s.name}`} className="grid h-11 w-11 shrink-0 place-items-center text-2xl text-[#e0a800]">★</button>}
    </div>
    <div className="grid gap-1.5 px-3 pb-3" style={{gridTemplateColumns:`repeat(${cols},minmax(0,1fr))`}}>
      {Array.from({length:Math.max(1,s.total)},(_,i)=>{const r=rows.find(x=>x.round===i+1);return <RoundCell key={i} round={i+1} cell={r} now={playing&&r===last}/>;})}
    </div>
    {playing&&last&&<p className="border-t border-[#f0d98a] bg-[#fff9e6] px-3 py-2.5 text-[15px] font-bold leading-snug text-[#5a4300]">ตอนนี้: รอบ {last.round} · {last.board?`โต๊ะ ${last.board}`:"รอเลขโต๊ะ"} · ถือ{last.colour==="black"?"ดำ":"ขาว"}<span className="block text-[14px] font-semibold">พบ <Words text={last.opponent??"—"}/></span></p>}
    {s.status==="waiting"&&<p className="border-t border-[#d8e6f7] bg-[#f3f8ff] px-3 py-2.5 text-[15px] font-semibold text-[#16488c]">จบรอบ {last?.round} แล้ว · รอจับคู่รอบ {s.nextRound}</p>}
    {s.status==="finished"&&<p className="border-t border-[#cde9d7] bg-[#f1faf4] px-3 py-2.5 text-[15px] font-semibold text-[#17643a]">แข่งครบ {s.total} รอบแล้ว</p>}
    {s.status==="not_started"&&<p className="border-t border-[#e2ebf6] bg-[#f6f9fe] px-3 py-2.5 text-[15px] font-semibold text-[#4f6380]">รอประกาศคู่รอบ 1</p>}
    {rows.length>0&&(open?<ol className="divide-y divide-[#e6edf6] border-t border-[#e2ebf6]">{rows.map(r=><li key={r.round} className="flex items-center gap-2.5 px-3 py-2.5 text-[14px]">
        <span className="w-[3.8rem] shrink-0 whitespace-nowrap font-bold text-[#36577f]">รอบ {r.round}</span>
        <span className="min-w-0 flex-1 leading-snug">{r.outcome==="bye"?<span className="text-[#56708e]">ได้บาย (ไม่มีคู่แข่ง)</span>:<><b className="flex items-center gap-1.5 text-[#173f73]"><span aria-hidden className={`inline-block h-3.5 w-3.5 rounded-full border ${r.colour==="black"?"border-black bg-[#111]":"border-[#8a99ad] bg-white"}`}/>{r.colour==="black"?"ดำ":"ขาว"} · {r.board?`โต๊ะ ${r.board}`:"รอเลขโต๊ะ"}</b><span className="block text-[#4b6282]">พบ <Words text={r.opponent??"—"}/>{r.opponentInstitution&&<span className="text-[#7b8da4]"> · {r.opponentInstitution}</span>}</span></>}</span>
        <span className={`min-w-[3.2rem] shrink-0 rounded-lg border-2 px-2 py-1 text-center font-bold ${TONE[r.outcome]}`}>{LABEL[r.outcome]}</span></li>)}
        <li><button type="button" onClick={()=>setOpen(false)} className="min-h-11 w-full text-[14px] font-semibold text-[#1357a2]">ย่อ ▴</button></li></ol>
      :<button type="button" onClick={()=>setOpen(true)} className="min-h-11 w-full border-t border-[#e2ebf6] text-[14px] font-semibold text-[#1357a2]">ดูคู่แข่งทุกรอบ ▾</button>)}
  </li>;
}
