"use client";

import {useEffect,useMemo,useState} from "react";
import {startAdaptivePoll} from "@/lib/adaptive-poll";
import PairingsBoard from "@/app/tournaments/[id]/_ui/PairingsBoard";
import type {FanData} from "@/lib/go-fan-data";
import {scopeFanData,type InstitutionFanScope} from "@/lib/institution-fan";
import {divisionLabel} from "@/lib/division-display";
import {roundsOf} from "@/lib/competition-day.mjs";
import {fanName} from "@/lib/go-fan.mjs";
import PairingsPlaceholder from "./PairingsPlaceholder";
import StudentTracker,{trackStudents} from "./StudentTracker";
import TrackingWall from "./TrackingWall";
import {Empty,selectCls} from "./bits";
import "@/app/competition/competition.css";

/** Same published board as the public division page; only visible tables are scoped. */
export default function InstitutionPairings({initial,scope,sample=false}:{initial:FanData;scope:InstitutionFanScope;sample?:boolean}) {
 const [data,setData]=useState(initial);
 const [eventId,setEventId]=useState(initial.event?.id??"");
 const [divisionId,setDivisionId]=useState("");
 const [error,setError]=useState("");
 const [loading,setLoading]=useState(false);
 const [retry,setRetry]=useState(0);
 const [view,setView]=useState<"wall"|"cards"|"tables">("wall");
 useEffect(()=>{
   if(!eventId)return;
   const abort=new AbortController();let last:string|null=null,eventDate:string|null=null,halt=()=>{};
   async function refresh(){
     setLoading(true);
     try{
       const response=await fetch(`/api/go-fan?event=${encodeURIComponent(eventId)}`,{cache:"no-store",signal:abort.signal});
       const fresh=await response.json() as FanData;
       if(!response.ok||fresh.error)throw new Error();
       if(abort.signal.aborted)return false;
       setData(fresh);setError("");eventDate=fresh.event?.event_date ?? null;
       const sig=JSON.stringify(fresh.divisions.map(d=>[d.division.id,d.matches.length,d.byes.length,d.matches.filter(m=>m.state==="verified").length]));
       const moved=last!==null&&sig!==last;last=sig;return moved;
     }catch{if(!abort.signal.aborted)setError("โหลดข้อมูลจับคู่สาธารณะไม่สำเร็จ กรุณาลองใหม่");return false;}
     finally{if(!abort.signal.aborted)setLoading(false);}
   }
   // Load once, then keep checking only while the event can still change (slows down while nothing changes).
   void refresh().then(()=>{if(!abort.signal.aborted)halt=startAdaptivePoll(refresh,{base:15000,immediate:false,until:eventDate});});
   return()=>{abort.abort();halt();};
 },[eventId,retry]);
 const scoped=useMemo(()=>scopeFanData(data,scope),[data,scope]);
 const memberIds=useMemo(()=>[...new Set([...scope.students.map(s=>s.id),...scoped.participants.flatMap(p=>p.athleteId?[p.athleteId]:[])])],[scope.students,scoped.participants]);
 const members=useMemo(()=>new Set(memberIds),[memberIds]);
 const divisions=useMemo(()=>data.divisions.filter(d=>scoped.participants.some(p=>p.divisionId===d.division.id)||d.matches.some(m=>members.has(m.black_athlete_id)||members.has(m.white_athlete_id))||d.byes.some(b=>members.has(b.athlete_id))),[data.divisions,scoped.participants,members]);
 const visible=useMemo(()=>divisionId?divisions.filter(d=>d.division.id===divisionId):divisions,[divisions,divisionId]);
 const withdrawn=useMemo(()=>new Set(data.divisions.flatMap(d=>d.standings.filter(x=>x.withdrawn).map(x=>`${d.division.id}:${x.athlete_id}`))),[data.divisions]);
 const current=data.event?.id===eventId;
 const tracked=useMemo(()=>trackStudents(visible,scoped.participants,members),[visible,scoped.participants,members]);
 return <div className="competition-page cd-dashboard space-y-4">
   <p className="rounded-xl border-2 border-[#d5ad42] bg-white p-4 text-sm text-[#164779]">เฉพาะนักกีฬาของ {scope.name} · ผลทุกรอบจากหน้าแข่งขันจริง · อัปเดตทุก 15 วินาทีระหว่างแข่ง</p>
   {sample&&<p className="rounded-xl bg-[#fff4cf] p-3 text-sm">หน้านี้เป็นตัวอย่างสถาบัน รายชื่อสมมติจะไม่ถูกนำไปแทนที่นักกีฬาจริงหรือสร้างผลจับคู่</p>}
   <div className="flex flex-wrap gap-3 rounded-xl border-2 border-[#b5cdec] bg-white p-3">
     <label className="flex min-w-0 flex-1 flex-col gap-1 text-sm font-semibold">รายการแข่งขัน<select className={`${selectCls} w-full min-w-0 max-w-full`} value={eventId} onChange={e=>{setEventId(e.target.value);setDivisionId("");}}>{data.events.map(e=><option value={e.id} key={e.id}>{e.title}</option>)}</select></label>
     <label className="flex min-w-0 flex-1 flex-col gap-1 text-sm font-semibold">รุ่นแข่งขัน<select className={`${selectCls} w-full min-w-0 max-w-full`} value={divisionId} onChange={e=>setDivisionId(e.target.value)} disabled={!current}><option value="">ทุกรุ่นที่มีนักกีฬาในสังกัด</option>{divisions.map(d=><option value={d.division.id} key={d.division.id}>{divisionLabel(d.division.name)}</option>)}</select></label>
   </div>
   {error&&<p role="alert" className="rounded-xl border border-[#d5ad42] bg-white p-3">{error}<button type="button" className="ml-3 min-h-11 rounded-lg border px-3" onClick={()=>setRetry(n=>n+1)}>ลองใหม่</button></p>}
   {!current?<p role="status">{loading?"กำลังโหลดรายการแข่งขัน…":"รอโหลดข้อมูลรายการแข่งขันที่เลือก"}</p>:<>
     <p className="text-sm text-[#496989]">{data.event?.title} · {sample?"รายชื่อสำหรับโครงสร้างตัวอย่าง":"นักกีฬาในสังกัดที่มีรายชื่อ"} {sample?scope.students.length:new Set(scoped.participants.filter(p=>!withdrawn.has(`${p.divisionId}:${p.athleteId}`)).map(p=>p.athleteId??fanName(p.name))).size} คน · {divisions.length} รุ่น · ตรวจข้อมูล {new Date(data.checkedAt).toLocaleTimeString("th-TH",{timeZone:"Asia/Bangkok",hour:"2-digit",minute:"2-digit"})} น.</p>
     {!sample&&visible.length>0&&<div role="group" aria-label="มุมมองการติดตาม" className="grid grid-cols-3 gap-1 rounded-xl border-2 border-[#b8d0ed] bg-white p-1">
       {([["wall","☷ ตารางวอลิส"],["cards","▦ แบบการ์ด"],["tables","โต๊ะและคู่แข่ง"]] as const).map(([v,label])=><button key={v} type="button" aria-pressed={view===v} onClick={()=>setView(v)} className={`min-h-12 rounded-lg px-1 text-sm font-semibold sm:text-base ${view===v?"bg-[#0b60c3] text-white":"text-[#235080] hover:bg-[#e8f2ff]"}`}>{label}</button>)}
     </div>}
     {!sample&&visible.length>0&&view!=="tables"&&<TrackingWall data={data} divisions={visible} participants={scoped.participants} members={members} institution={scope.name} view={view}/>}
     {!sample&&view==="tables"&&<StudentTracker students={tracked}/>}
     {(sample||view==="tables")&&visible.map(d=><details key={`${eventId}:${d.division.id}`} open={sample||!tracked.length} className="rounded-2xl border-2 border-[#2264bf] bg-white p-3 sm:p-5">
       <summary className="cursor-pointer text-lg font-bold text-[#1550ad]">ผังคู่ทั้งรุ่น · {divisionLabel(d.division.name)}</summary>
       {!d.available&&<Empty>ยังโหลดข้อมูลจับคู่ของรุ่นนี้ไม่ได้ · แสดงโครงสร้างรอไว้และระบบจะลองใหม่อัตโนมัติ</Empty>}
       {d.available&&(d.matches.some(m=>m.state!=="void"&&(members.has(m.black_athlete_id)||members.has(m.white_athlete_id)))||d.byes.some(b=>members.has(b.athlete_id)))?<PairingsBoard matches={d.matches.filter(m=>m.state!=="void")} byes={d.byes} people={Object.fromEntries(d.people)} tournamentId={eventId} divisionId={d.division.id} eventTitle={`${data.event?.title??""} · ${scope.name}`} divisionName={divisionLabel(d.division.name)} visibleAthleteIds={memberIds} readOnly/>:<PairingsPlaceholder eventTitle={data.event?.title??"รอข้อมูลรายการแข่งขัน"} institution={scope.name} divisionName={divisionLabel(d.division.name)} rounds={roundsOf(d.division)} roster={scoped.participants.filter(p=>p.divisionId===d.division.id).map(p=>({name:p.name,photo:p.photo}))}/>}
     </details>)}
     {!visible.length&&<PairingsPlaceholder key={eventId} eventTitle={data.event?.title??"รอข้อมูลรายการแข่งขัน"} institution={scope.name} roster={scope.students.map(s=>({name:s.name}))}/>}
   </>}
 </div>;
}
