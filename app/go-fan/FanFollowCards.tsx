"use client";
import type {FanDivision,FanPerson} from "@/lib/go-fan-data";
import {divisionLabel} from "@/lib/division-display";
import {roundsOf} from "@/lib/competition-day.mjs";
import {trackStudents,type TrackedStudent} from "@/app/institution/_ui/StudentTracker";
import RoundCard from "@/app/institution/_ui/RoundCard";

type Item={key:string;person:{name:string;institution?:string;divisionName:string;photo?:string|null};participant?:FanPerson;division?:FanDivision};

function tracked(it:Item):TrackedStudent{
  const p=it.participant;const d=it.division;
  const t=p&&d?trackStudents([d],[p],new Set(p.athleteId?[p.athleteId]:[])).find(s=>(p.athleteId&&s.id===p.athleteId)||s.name===p.name):undefined;
  return t??{key:it.key,id:p?.athleteId??null,name:it.person.name,photo:it.person.photo??null,division:divisionLabel(it.person.divisionName),divisionId:p?.divisionId??"",total:d?roundsOf(d.division):5,rows:[],wins:0,losses:0,status:"not_started",current:null,nextRound:1};
}

/** Every followed athlete at once, same card as the institution tracking page. */
export default function FanFollowCards({items,onSelect,onUnfollow,otherEvents}:{items:Item[];onSelect:(key:string)=>void;onUnfollow:(key:string)=>void;otherEvents:number}){
  return <section className="gf-fan-cards space-y-2" aria-label="นักกีฬาที่ติดตามทั้งหมด">
    <h2 className="text-[17px] font-bold text-[#123b72]">★ นักกีฬาที่ติดตาม ({items.length})</h2>
    <ul className="m-0 grid gap-3 p-0 lg:grid-cols-2">{items.map(it=>{const t=tracked(it);return <RoundCard key={it.key} s={{...t,photo:t.photo??it.person.photo??null}} institution={it.person.institution} onSelect={()=>onSelect(it.key)} onUnfollow={()=>onUnfollow(it.key)}/>;})}</ul>
    {otherEvents>0&&<p className="text-[13px] text-[#5b6f88]">ติดตามในรายการอื่นอีก {otherEvents} คน · เลือกรายการแข่งขันด้านบน</p>}
  </section>;
}
