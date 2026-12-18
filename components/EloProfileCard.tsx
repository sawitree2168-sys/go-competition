"use client";
import {useEffect,useState} from "react";
import Link from "next/link";
import {publicDb} from "@/app/tournaments/[id]/_ui/data";
import {bandStatus,kyuBand} from "@/lib/elo-admin.mjs";

type EventScore={event_id:string;title:string;event_date:string;before_q:number;delta_q:number;floor_adjustment_q:number;after_q:number;wins:number;losses:number};
type Level={label:string;dan:boolean;kyu:number|null;source:string;event_date:string|null;move_up:{place:number;division:string}|null};
type Game={division:string;round:string;opponent:string;opponent_before_q:number;won:boolean;points_q:number};
type Snapshot={go_id:string;published_at:string;score_q:number;seed_q:number;events:EventScore[]};
const points=(q:number)=>new Intl.NumberFormat("en-US",{maximumFractionDigits:2}).format(q/4);
const signed=(q:number)=>q>0?"+"+points(q):q<0?"−"+points(-q):"0";
const date=(s:string)=>{const d=new Date(s.length===10?s+"T00:00:00+07:00":s);return Number.isNaN(d.getTime())?"—":d.toLocaleDateString("th-TH",{day:"numeric",month:"short",year:"numeric",timeZone:"Asia/Bangkok"});};
/** An event can hold two divisions (9×9 and 13×13): name them all, in the order played. */
const divisionsOf=(games?:Game[])=>[...new Set((games??[]).map(g=>g.division))];
const integer=(x:unknown)=>typeof x==="number"&&Number.isSafeInteger(x);
function valid(x:Snapshot|null):x is Snapshot{return !!x&&integer(x.score_q)&&x.score_q>=0&&integer(x.seed_q)&&x.seed_q>=0&&Array.isArray(x.events)&&x.events.every(e=>typeof e.event_id==="string"&&typeof e.title==="string"&&typeof e.event_date==="string"&&[e.before_q,e.delta_q,e.floor_adjustment_q,e.after_q,e.wins,e.losses].every(integer)&&e.before_q+e.delta_q+e.floor_adjustment_q===e.after_q);}
export default function EloProfileCard({goId,isDan=false}:{goId:string|null;isDan?:boolean}){
 const [loaded,setLoaded]=useState<{id:string;data:Snapshot|null;level:Level|null;games:Record<string,Game[]>}|null>(null);
 const [expanded,setExpanded]=useState(false);
 const [open,setOpen]=useState(false);
 useEffect(()=>{
  if(!goId||isDan)return;
  let alive=true;
  const db=publicDb();if(!db)return;
  // Current level comes from real records (dan directory / latest kyu division played), never from the ELO score.
  void Promise.all([
   Promise.resolve(db.from("gt_elo_published_profiles_v1").select("go_id,published_at,score_q,seed_q,events").eq("go_id",goId).maybeSingle()),
   Promise.resolve(db.rpc("gt_public_elo_level_v1",{p_go_id:goId})).catch(()=>({data:null,error:true})),
   // Board-by-board points of the published set only (never the unpublished draft).
   Promise.resolve(db.rpc("gt_public_elo_games_v1",{p_go_id:goId})).catch(()=>({data:null,error:true})),
  ]).then(([{data,error},lv,gm])=>{
   const level=!lv.error&&lv.data&&typeof (lv.data as Level).label==="string"?lv.data as Level:null;
   const games:Record<string,Game[]>={};
   if(!gm.error&&Array.isArray(gm.data))for(const x of gm.data as {event_id:string;games:Game[]|null}[])if(typeof x?.event_id==="string"&&Array.isArray(x.games))games[x.event_id]=x.games.filter(g=>typeof g.opponent==="string"&&Number.isSafeInteger(g.points_q));
   if(alive)setLoaded({id:goId,data:!error&&valid(data as Snapshot|null)?data as Snapshot:null,level,games});
  }).catch(()=>{if(alive)setLoaded({id:goId,data:null,level:null,games:{}});});
  return()=>{alive=false;};
 },[goId,isDan]);
 if(isDan||!goId)return null;
 const data=loaded?.id===goId?loaded.data:null;
 const lvl=loaded?.id===goId?loaded.level:null;
 const gamesBy=loaded?.id===goId?loaded.games:{};
 if(!data)return null; // No draft score, no invented zero, no misleading unavailable status.
 const events=[...data.events].sort((a,b)=>b.event_date.localeCompare(a.event_date)||b.event_id.localeCompare(a.event_id));
 const latest=events[0],change=latest?latest.after_q-latest.before_q:null;
 const band=lvl&&!lvl.dan?kyuBand(lvl.kyu):null,status=band?bandStatus(data.score_q/4,band):null;
 const total=events.reduce((s,e)=>({wins:s.wins+e.wins,losses:s.losses+e.losses}),{wins:0,losses:0});
 return <section aria-label="คะแนน ELO Rating" className="overflow-hidden rounded-2xl border-[2.5px] border-[#caa34f] bg-white text-[#12376b] shadow-[0_3px_0_#e5d4aa]">
 <div className="bg-gradient-to-br from-[#0b2e65] to-[#1768bd] p-4 text-white sm:p-6">
 <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-bold text-[#ffe08a]">ELO RATING</h2><Link href="/elo-rating" className="text-sm text-white underline">วิธีคิดคะแนน</Link></div>
 <div className="py-4 text-center"><p className="text-sm">คะแนน ELO ปัจจุบัน</p><p className="text-4xl font-bold tabular-nums sm:text-5xl">{points(data.score_q)}</p>{change!==null&&<p className={change>=0?"font-bold text-[#b9f6c7]":"font-bold text-[#ffd0d0]"}>{signed(change)} คะแนน จากรายการล่าสุด</p>}</div>
 <div className="grid grid-cols-2 gap-2 text-center"><div className="rounded-xl bg-white p-3 text-[#12376b]"><p className="text-xs">ระดับปัจจุบัน</p><b className="break-words text-lg">{lvl?.label||"ไม่ระบุ"}</b>{lvl&&<p className="mt-1 break-words text-[11px] leading-snug text-[#52677f]">{lvl.source}{lvl.event_date?" · "+date(lvl.event_date):""}</p>}</div><div className="rounded-xl bg-[#fff3d3] p-3 text-[#765600]">{band?<><p className="text-xs">เกณฑ์คะแนน {lvl!.kyu} คิว</p><b className="text-lg tabular-nums">{band.hi===null?points(band.lo*4)+" ขึ้นไป":points(band.lo*4)+" – ต่ำกว่า "+points(band.hi*4)}</b>{status&&<p className={"mt-1 text-xs font-bold "+(status.key==="within"?"text-[#17643a]":status.key==="below"?"text-[#a2283f]":"text-[#12376b]")}>ตอนนี้ {points(data.score_q)} · {status.label}{status.gap>0?" "+points(status.gap*4)+" คะแนน":""}</p>}</>:<><p className="text-xs">เกณฑ์คะแนน</p><b className="text-base">ยังไม่มีระดับคิวให้เทียบ</b></>}</div></div>
 {lvl?.move_up&&<p className="mt-2 rounded-xl border border-[#ffe08a] bg-white/10 p-2 text-center text-sm font-semibold text-[#ffe08a]">ได้ที่ {lvl.move_up.place} รุ่น {lvl.move_up.division} → รายการถัดไปต้องลงรุ่นสูงขึ้น</p>}
 </div>
 <div className="space-y-3 p-3 sm:p-5">
 <div className="grid grid-cols-3 gap-2 text-center">{([["รายการ",events.length,"border-[#c9daee] bg-[#f0f6ff] text-[#12376b]"],["ชนะ",total.wins,"border-[#9fd8b0] bg-[#dcf5e3] text-[#17723a]"],["แพ้",total.losses,"border-[#f3b3c0] bg-[#fde2e6] text-[#b4233c]"]] as const).map(([label,n,tone])=><div key={label} className={"rounded-lg border-2 p-2 "+tone}><b className="block text-xl tabular-nums">{n}</b><span className="text-xs font-semibold">{label}</span></div>)}</div>
 <button type="button" aria-expanded={open} onClick={()=>setOpen(v=>!v)} className="min-h-11 w-full rounded-lg border-2 border-[#1550ad] px-3 font-bold text-[#1550ad]">{open?"ย่อกราฟและประวัติคะแนน ▴":"ดูกราฟและประวัติคะแนน ELO ▾"}</button>
 {open&&<>
 <EloProgressChart events={events} seed={data.seed_q}/>
 <div className="flex flex-wrap justify-between gap-2"><h3 className="font-bold">ประวัติคะแนน ELO</h3><p className="text-xs text-[#52677f]">อัปเดต {date(data.published_at)}</p></div>
 {(expanded?events:events.slice(0,3)).map(e=><article key={e.event_id} className="rounded-xl border border-[#c9daee] p-3"><h4 className="break-words font-semibold">{e.title}</h4><p className="text-xs text-[#52677f]">{date(e.event_date)}{divisionsOf(gamesBy[e.event_id]).length?" · รุ่น "+divisionsOf(gamesBy[e.event_id]).join(" และ "):""} · แข่ง {e.wins+e.losses} กระดาน</p>
 {(gamesBy[e.event_id]?.length??0)>0&&<ol className="mt-2 space-y-1" aria-label={"คะแนนรายรอบ "+e.title}>{gamesBy[e.event_id].map((g,i)=><li key={i} className={"grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 rounded-lg border px-2 py-1.5 text-sm "+(g.won?"border-[#9fd8b0] bg-[#dcf5e3] text-[#17723a]":"border-[#f3b3c0] bg-[#fde2e6] text-[#b4233c]")}><span className="whitespace-nowrap text-xs font-bold">รอบ {g.round}</span><span className="min-w-0 break-words text-[#12376b]">{divisionsOf(gamesBy[e.event_id]).length>1&&<span className="block text-xs text-[#52677f]">{g.division}</span>}พบ {g.opponent} <span className="text-xs text-[#52677f]">({points(g.opponent_before_q)})</span> · <b className={g.won?"text-[#17723a]":"text-[#b4233c]"}>{g.won?"ชนะ":"แพ้"}</b></span><b className="tabular-nums">{signed(g.points_q)}</b></li>)}</ol>}
 <div className="mt-2 rounded-lg bg-[#eef5ff] p-2"><p className="text-sm font-bold">สรุปรายการนี้: ชนะ {e.wins} แพ้ {e.losses} · <span className={e.after_q>=e.before_q?"text-[#17643a]":"text-[#a2283f]"}>{signed(e.after_q-e.before_q)} คะแนน</span></p><div className="mt-1 grid grid-cols-3 gap-1 text-center tabular-nums"><div><p className="text-xs">ก่อนแข่ง</p><b>{points(e.before_q)}</b></div><div><p className="text-xs">เพิ่ม/ลดสุทธิ</p><b className={e.after_q>=e.before_q?"text-[#17643a]":"text-[#a2283f]"}>{signed(e.after_q-e.before_q)}</b></div><div><p className="text-xs">หลังแข่ง</p><b>{points(e.after_q)}</b></div></div></div>{e.floor_adjustment_q>0&&<p className="mt-1 text-xs text-[#765600]">รวมรอบได้ {signed(e.delta_q)} · ปรับฐานขั้นต่ำ +{points(e.floor_adjustment_q)} คะแนน (ไม่ต่ำกว่า 10)</p>}</article>)}
 {events.length>3&&<button type="button" onClick={()=>setExpanded(v=>!v)} aria-expanded={expanded} className="min-h-11 w-full rounded-lg border border-[#b7cbe4] font-semibold">{expanded?"แสดงน้อยลง":"ดูประวัติทั้งหมด ("+events.length+" รายการ)"}</button>}
 </>}
 <p className="text-xs leading-relaxed text-[#52677f]">{open&&"คะแนนในวงเล็บ = คะแนนคู่แข่งก่อนรายการ · กระดานบายไม่คิดคะแนน · "}คะแนนยังไม่ครบทุกรายการ ใช้ดูพัฒนาการ ไม่ใช้กำหนดรุ่น · ขึ้นระดับเมื่อได้ที่ 1–3 หรือสอบวัดระดับฝีมือผ่าน เท่านั้น</p>
 </div></section>;
}

function EloProgressChart({events,seed}:{events:EventScore[];seed:number}){
 const [show,setShow]=useState(false);
 if(!events.length)return null;
 const asc=[...events].reverse();
 const values=[seed,...asc.map(e=>e.after_q)];
 const lo=Math.max(0,Math.floor((Math.min(...values)-20)/40)*40),hi=Math.max(lo+40,Math.ceil((Math.max(...values)+20)/40)*40);
 const x=(i:number)=>48+i*300/(values.length-1),y=(q:number)=>132-(q-lo)*108/(hi-lo);
 const coords=values.map((q,i)=>x(i)+","+y(q)).join(" ");
 return <section className="rounded-xl border border-[#c9daee] p-3" aria-label="กราฟพัฒนาการคะแนน ELO">
 <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-bold">พัฒนาการคะแนน ELO</h3><b className={values.at(-1)!>=seed?"text-[#17643a]":"text-[#a2283f]"}>{signed(values.at(-1)!-seed)} คะแนนสะสม</b></div>
 <svg viewBox="0 0 368 164" role="img" aria-label="กราฟคะแนนเริ่มต้นถึงรายการล่าสุด" className="mt-2 h-auto w-full max-h-72">
 {[lo,(lo+hi)/2,hi].map(q=><g key={q}><line x1="48" x2="348" y1={y(q)} y2={y(q)} stroke="#d4e3f6"/><text x="43" y={y(q)+4} textAnchor="end" fontSize="10" fill="#52677f">{points(q)}</text></g>)}
 <polyline points={coords} fill="none" stroke="#1550ad" strokeWidth="2.5" strokeLinejoin="round"/>
 {values.map((q,i)=><circle key={i} cx={x(i)} cy={y(q)} r={values.length>15?2:4} fill={i===values.length-1?"#d4a634":"#1550ad"} stroke="white" strokeWidth="1"><title>{i===0?"เริ่มต้น":asc[i-1].title}: {points(q)}</title></circle>)}
 <text x="48" y="151" fontSize="10" fill="#52677f">เริ่มต้น</text><text x="348" y="151" textAnchor="end" fontSize="10" fill="#52677f">ล่าสุด</text>
 </svg><p className="text-xs text-[#52677f]">แกนนอนเรียงตามรายการแข่งขัน · ไม่ใช่ช่วงเวลาที่ห่างเท่ากัน</p>
 <button type="button" aria-expanded={show} onClick={()=>setShow(v=>!v)} className="mt-2 min-h-11 rounded-lg border border-[#b7cbe4] px-3 text-sm font-semibold">{show?"ซ่อนข้อมูลกราฟ":"ดูตัวเลขในกราฟ"}</button>
 {show&&<ol className="mt-2 divide-y divide-[#c9daee]"><li className="flex justify-between py-2"><span>คะแนนเริ่มต้น</span><b>{points(seed)}</b></li>{asc.map(e=><li key={e.event_id} className="flex justify-between gap-2 py-2 text-sm"><span>{e.title} · {date(e.event_date)}</span><b>{points(e.after_q)}</b></li>)}</ol>}
 </section>;
}
