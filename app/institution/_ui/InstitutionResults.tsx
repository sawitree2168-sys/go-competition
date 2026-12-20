"use client";
import {useEffect,useMemo,useRef,useState} from "react";
import {saveFile} from "@/lib/save-file";
import {capture} from "./ShareSave";
import type {Rec,Student} from "./bits";
import {DisplayModeToggle} from "./DisplayMode";
import InstitutionWallList,{buildWallRow} from "./InstitutionWallList";
import InstitutionEventResults from "./InstitutionEventResults";
import {staffDb} from "@/app/organizer/_lib/staff";
import type {HistoryWall} from "@/lib/history-walllist";
import type {FanData} from "@/lib/go-fan-data";
import styles from "./InstitutionResults.module.css";
import {PLACE} from "@/lib/certificate.mjs";
import {friendshipAward} from "@/lib/competition-day.mjs";

type PrizeBoard={test:boolean;divisions:{id:string;friendship:boolean;groups:{pool:string|null;confirmed:boolean;places:{place:number;winner:{athlete_id:string}|null}[]}[]}[]};
type WallRowMedal="gold"|"silver"|"bronze"|null;
type Thresholds=Record<string,{award_scheme:string|null;friendship_gold_min_wins:number|null;friendship_silver_min_wins:number|null;friendship_bronze_min_wins:number|null}>;
/** Newest events first, a few at a time: every past event loads its own wall list. */
const PAGE=5;
const MEDAL={gold:"🥇 เหรียญทอง",silver:"🥈 เหรียญเงิน",bronze:"🥉 เหรียญทองแดง"} as const;

export default function InstitutionResults({name,academyId,students,records,onBack,sample=false}:{name:string;academyId?:string|null;students:Student[];records:Rec[];onBack:()=>void;sample?:boolean}) {
 const page=useRef<HTMLElement>(null);const content=useRef<HTMLDivElement>(null);
 const [mode,setMode]=useState<"cards"|"table">("table");const [query,setQuery]=useState("");const [event,setEvent]=useState("");const [year,setYear]=useState("");const [busy,setBusy]=useState("");const [note,setNote]=useState("");
 const [division,setDivision]=useState("");
 const [scope,setScope]=useState<"all"|"mine">(sample?"all":"mine");
 const [panel,setPanel]=useState<""|"filter"|"share">("");
 const [limit,setLimit]=useState(PAGE);
 const [photos,setPhotos]=useState(true);
 const [publicData,setPublicData]=useState<Record<string,FanData>>({});
 const [loadNote,setLoadNote]=useState("");
 const [prizes,setPrizes]=useState<Record<string,{board:PrizeBoard|null;limits:Thresholds}>>({});
 const [historyData,setHistoryData]=useState<Record<string,HistoryWall>>({});
 const byId=useMemo(()=>new Map(students.map(s=>[s.id,s])),[students]);
 const events=useMemo(()=>Array.from(new Map([...records].sort((a,b)=>String(b.date??"").localeCompare(String(a.date??""))).map(r=>[r.tournament_id,r.title])).entries()),[records]);
 const years=useMemo(()=>Array.from(new Set(records.filter(r=>r.date).map(r=>r.date!.slice(0,4)))).sort().reverse(),[records]);
 const divisions=useMemo(()=>Array.from(new Set(records.filter(r=>(!event||r.tournament_id===event)&&(!year||r.date?.startsWith(year))).map(r=>r.division))).sort(),[records,event,year]);
 const allRows=useMemo(()=>records.filter(r=>(!event||r.tournament_id===event)&&(!year||r.date?.startsWith(year))&&(!division||r.division===division)&&`${byId.get(r.athlete_id)?.name??""} ${r.title} ${r.division}`.toLowerCase().includes(query.trim().toLowerCase())).sort((a,b)=>String(b.date??"").localeCompare(String(a.date??""))),[records,event,year,query,byId,division]);
 const eventOrder=useMemo(()=>events.map(([id])=>id).filter(id=>allRows.some(r=>r.tournament_id===id)),[events,allRows]);
 const rows=useMemo(()=>{const on=new Set(sample?eventOrder:eventOrder.slice(0,limit));return allRows.filter(r=>on.has(r.tournament_id));},[allRows,eventOrder,limit,sample]);
 const more=sample?0:Math.max(0,eventOrder.length-limit);
 const liveIds=JSON.stringify(sample?[]:Array.from(new Set(rows.filter(r=>r.source!=="history"&&/^[0-9a-f-]{36}$/i.test(r.tournament_id)).map(r=>r.tournament_id))));
 useEffect(()=>{
  const abort=new AbortController();const ids=JSON.parse(liveIds) as string[];
  void Promise.all(ids.map(async id=>{try{const response=await fetch(`/api/go-fan?event=${encodeURIComponent(id)}`,{cache:"no-store",signal:abort.signal});const data=await response.json() as FanData;if(!response.ok||data.error)throw new Error();if(!abort.signal.aborted){setPublicData(prev=>({...prev,[id]:data}));}}catch{if(!abort.signal.aborted)setLoadNote("ยังโหลดข้อมูลรายรอบไม่ได้ · แสดงโครงสร้างตารางและข้อมูลที่มีอยู่");}}));
  return()=>abort.abort();
 },[liveIds]);
 // รางวัลของแต่ละรายการ (เหมือนหน้ารางวัล): แสดงเฉพาะรุ่นที่ผู้จัดยืนยันผลแล้ว
 useEffect(()=>{
  let cancelled=false;const ids=JSON.parse(liveIds) as string[];const db=staffDb();
  if(!db||!ids.length)return;
  void Promise.all(ids.map(async id=>{try{
   const [b,d]=await Promise.all([db.rpc("gt_public_prizes_v1",{p_tournament:id}),db.from("gt_divisions").select("id,award_scheme,friendship_gold_min_wins,friendship_silver_min_wins,friendship_bronze_min_wins").eq("tournament_id",id)]);
   const limits:Thresholds={};for(const x of (d.data??[]) as ({id:string}&Thresholds[string])[])limits[x.id]=x;
   if(!cancelled)setPrizes(prev=>({...prev,[id]:{board:b.error?null:b.data as PrizeBoard|null,limits}}));
  }catch{/* ไม่มีข้อมูลรางวัล = ไม่แสดงรางวัล */}}));
  return()=>{cancelled=true;};
 },[liveIds]);
 const historyRequests=JSON.stringify(sample?[]:Array.from(new Map(rows.filter(r=>r.source==="history"&&r.tournament_id.startsWith("h:")).map(r=>[r.division_id,{key:r.division_id,event:r.tournament_id.slice(2),division:r.division_id.slice(r.division_id.indexOf("|")+1)}])).values()));
 useEffect(()=>{
  let cancelled=false;
  const queue=JSON.parse(historyRequests) as {key:string;event:string;division:string}[];
  const db=staffDb();
  if(!db)return;
  const worker=async()=>{while(queue.length&&!cancelled){const request=queue.shift()!;try{
   const {data,error}=await db.rpc("gt_history_walllist_v1",{p_event_id:request.event,p_division:request.division||null});
   if(error||!data)throw new Error("history");
   if(!cancelled)setHistoryData(prev=>({...prev,[request.key]:data as HistoryWall}));
  }catch{if(!cancelled)setLoadNote("โหลดผลย้อนหลังบางรายการไม่สำเร็จ กรุณาลองเปิดหน้านี้อีกครั้ง");}}};
  void Promise.all(Array.from({length:Math.min(4,queue.length)},()=>worker()));
  return()=>{cancelled=true;};
 },[historyRequests]);
 const wallRows=useMemo(()=>{
  const list=rows.map(r=>{
   const row=buildWallRow(r,byId.get(r.athlete_id),publicData[r.tournament_id],historyData[r.division_id]);
   const standing=publicData[r.tournament_id]?.divisions.find(d=>d.division.id===r.division_id)?.standings.find(s=>s.athlete_id===r.athlete_id);
   if(standing)row.wins=(standing.wins??0)+(standing.byes??0);
   const prize=prizes[r.tournament_id];const division=prize?.board&&!prize.board.test?prize.board.divisions.find(d=>d.id===r.division_id):undefined;
   if(division){
    const group=division.groups.find(g=>(g.pool??"")===(standing?.pool_label??""))??(division.groups.length===1?division.groups[0]:undefined);
    if(group?.confirmed){
     if(division.friendship){const medal=standing&&!standing.withdrawn?friendshipAward((standing.wins??0)+(standing.byes??0),prize.limits[r.division_id]??{award_scheme:"friendship_wins"}) as WallRowMedal:null;row.medal=medal;row.award=medal?MEDAL[medal]:null;}
     else{const won=group.places.find(p=>p.winner?.athlete_id===r.athlete_id);row.award=won?`🏆 ${(PLACE as Record<number,string>)[won.place]??`อันดับ ${won.place}`}`:null;}
    }
   }
   return row;
  });
  if(list.length||records.length||event||year||division)return list;
  return students.filter(s=>s.name.toLowerCase().includes(query.trim().toLowerCase())).map(s=>buildWallRow({athlete_id:s.id,tournament_id:"",title:"รอข้อมูลรายการแข่งขัน",date:null,division_id:"",division:"—",games:0,wins:0,losses:0,draws:0,pos:null,field:null},s));
 },[rows,records,students,byId,publicData,historyData,prizes,event,year,division,query]);
 // รางวัลของทุกคนในรุ่น (เกณฑ์เดียวกับหน้ารางวัล) — เฉพาะรุ่น/สายที่ยืนยันผลแล้ว
 const awards=(tid:string,did:string)=>{
  const out=new Map<string,string>();const prize=prizes[tid];
  const division=prize?.board&&!prize.board.test?prize.board.divisions.find(d=>d.id===did):undefined;
  if(!division)return out;
  const standings=publicData[tid]?.divisions.find(d=>d.division.id===did)?.standings??[];
  for(const g of division.groups){
   if(!g.confirmed)continue;
   if(division.friendship){for(const st of standings)if(st.athlete_id&&!st.withdrawn&&(division.groups.length===1||(st.pool_label??"")===(g.pool??""))){const medal=friendshipAward((st.wins??0)+(st.byes??0),prize.limits[did]??{award_scheme:"friendship_wins"}) as WallRowMedal;if(medal)out.set(st.athlete_id,MEDAL[medal]);}}
   else for(const p of g.places)if(p.winner)out.set(p.winner.athlete_id,`🏆 ${(PLACE as Record<number,string>)[p.place]??`อันดับ ${p.place}`}`);
  }
  return out;
 };
 const renderPng=async()=>{
  const source=content.current!;const clone=source.cloneNode(true) as HTMLDivElement;
  // Export copies sit outside the viewport: lazy images must load before capture waits for decode.
  clone.querySelectorAll<HTMLImageElement>("img").forEach(img=>{img.loading="eager";});
  // Tables shrunk to a phone screen are exported at their real size.
  clone.classList.add("cd-exporting");
  clone.style.width=`${Math.max(source.clientWidth,...Array.from(source.querySelectorAll("table")).map(t=>t.scrollWidth+80))}px`;
  const host=document.createElement("div");host.style.position="fixed";host.style.left="-100000px";host.style.top="0";host.appendChild(clone);
  clone.querySelectorAll<HTMLElement>("[data-wall-scroll]").forEach(el=>{el.style.overflow="visible";});
  document.body.appendChild(host);try{return await capture(clone);}finally{host.remove();}
 };
 const fileName=`ผลการแข่งขัน-${name.replace(/[<>:"/\\|?*]/g,"-")}${scope==="mine"?"-นักเรียนสถาบัน":""}`;
 // แชร์ไป Facebook: ส่งรูปผลการแข่งขันผ่านเมนูแชร์ของมือถือ (เลือก Facebook ได้) · คอมพิวเตอร์: บันทึกรูปแล้วเปิดหน้าแชร์ Facebook พร้อมลิงก์หน้าสถาบันสาธารณะ
 const shareFacebook=async()=>{if(busy||!content.current)return;setBusy("share");setNote("");
  const link=academyId?`${window.location.origin}/institutions/${academyId}`:window.location.origin;
  const text=`ผลการแข่งขันของ ${name}`;
  try{
   const file=new File([await renderPng()],`${fileName}.png`,{type:"image/png"});
   if(navigator.canShare?.({files:[file]})){await navigator.share({files:[file],title:text,text:`${text}\n${link}`});}
   else{saveFile(file,file.name);window.open(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(link)}`,"_blank","noopener");setNote("บันทึกรูปแล้ว · แนบรูปในโพสต์ Facebook ที่เปิดขึ้นได้เลย");}
  }catch(e){if(!(e instanceof DOMException&&e.name==="AbortError"))setNote("แชร์ไม่สำเร็จ กรุณาลองใหม่");}finally{setBusy("");}};
 const download=async(kind:"png"|"pdf")=>{if(busy||!content.current)return;setBusy(kind);setNote("");try{
  const blob=await renderPng();let output:Blob=blob;
  if(kind==="pdf"){
   const image=await new Promise<HTMLImageElement>((resolve,reject)=>{const img=new Image();const url=URL.createObjectURL(blob);img.onload=()=>{URL.revokeObjectURL(url);resolve(img);};img.onerror=()=>{URL.revokeObjectURL(url);reject(new Error("image"));};img.src=url;});
   const {jsPDF}=await import("jspdf");const pdf=new jsPDF({orientation:"landscape",unit:"mm",format:"a4"});const margin=10;const width=pdf.internal.pageSize.getWidth()-margin*2;const height=pdf.internal.pageSize.getHeight()-margin*2;const pixelsPerPage=Math.max(1,Math.floor(height*image.naturalWidth/width));
   const canvas=document.createElement("canvas");canvas.width=image.naturalWidth;const ctx=canvas.getContext("2d");if(!ctx)throw new Error("canvas");
   for(let top=0,index=0;top<image.naturalHeight;top+=pixelsPerPage,index++){
    const slice=Math.min(pixelsPerPage,image.naturalHeight-top);canvas.height=slice;ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,slice);ctx.drawImage(image,0,top,image.naturalWidth,slice,0,0,canvas.width,slice);if(index)pdf.addPage();pdf.addImage(canvas.toDataURL("image/png"),"PNG",margin,margin,width,slice*width/image.naturalWidth);
   }output=pdf.output("blob");
  }
  saveFile(output,`${fileName}.${kind}`);setNote(`ดาวน์โหลด ${kind.toUpperCase()} แล้ว`);
 }catch{setNote("ดาวน์โหลดไม่สำเร็จ กรุณาลองใหม่");}finally{setBusy("");}};

 return <section ref={page} className={styles.page} aria-label="ผลการแข่งขันเต็มหน้า">
  <div className={styles.toolbar} data-export-ignore="true"><button type="button" onClick={onBack}>← กลับหน้าสถาบัน</button><div><button type="button" onClick={async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await page.current?.requestFullscreen();}catch{setNote("อุปกรณ์นี้ไม่รองรับเต็มจอ สามารถดูเต็มหน้าได้ตามปกติ");}}}>เต็มจอ</button></div></div>
  <div className={styles.controls} data-export-ignore="true">
   <select aria-label="รายการผลการแข่งขัน" value={event} onChange={e=>{setEvent(e.target.value);setDivision("");}}><option value="">ทุกรายการ</option>{events.map(([id,title])=><option key={id} value={id}>{title}</option>)}</select>
   <div className={styles.switches}><DisplayModeToggle results mode={mode} onChange={setMode}/>{!sample&&<div role="group" aria-label="แสดงนักกีฬา" className={styles.scope}><button type="button" aria-pressed={scope==="all"} onClick={()=>setScope("all")}>ทั้งรุ่น</button><button type="button" aria-pressed={scope==="mine"} onClick={()=>setScope("mine")}>เฉพาะนักเรียนสถาบัน</button></div>}</div>
   <div className={styles.more}>
    <button type="button" aria-expanded={panel==="filter"} onClick={()=>setPanel(p=>p==="filter"?"":"filter")}>🔍 ค้นหา / กรอง{query||year||division?" •":""}</button>
    <button type="button" aria-expanded={panel==="share"} onClick={()=>setPanel(p=>p==="share"?"":"share")}>⬇ ดาวน์โหลด / แชร์</button>
   </div>
   {panel==="filter"&&<div className={styles.drawer}><input type="search" aria-label="ค้นหาผลการแข่งขัน" placeholder="ค้นหานักกีฬา / รายการ / รุ่น" value={query} onChange={e=>setQuery(e.target.value)}/><select aria-label="ปีผลการแข่งขัน" value={year} onChange={e=>{setYear(e.target.value);setEvent("");setDivision("");}}><option value="">ทุกปี</option>{years.map(y=><option key={y} value={y}>ปี {Number(y)+543}</option>)}</select><select aria-label="รุ่นผลการแข่งขัน" value={division} onChange={e=>setDivision(e.target.value)}><option value="">ทุกรุ่น</option>{divisions.map(d=><option key={d} value={d}>{d}</option>)}</select></div>}
   {panel==="share"&&<div className={styles.drawer} data-kind="share"><button type="button" aria-pressed={!photos} onClick={()=>setPhotos(v=>!v)}>{photos?"ซ่อนรูป":"แสดงรูป"}</button><button type="button" disabled={!!busy} onClick={()=>void download("png")}>{busy==="png"?"กำลังสร้างรูป…":"ดาวน์โหลด PNG"}</button><button type="button" disabled={!!busy} onClick={()=>void download("pdf")}>{busy==="pdf"?"กำลังสร้าง PDF…":"ดาวน์โหลด PDF"}</button><button type="button" disabled={!!busy} onClick={()=>void shareFacebook()} style={{background:"#1877f2",color:"#fff",borderColor:"#1877f2"}}>{busy==="share"?"กำลังเตรียมรูป…":"แชร์ Facebook"}</button></div>}
  </div>
  {note&&<p role="status">{note}</p>}
  {loadNote&&<p role="status">{loadNote}</p>}
  <div className={styles.scroll}><div ref={content} className={`${styles.content} ${photos?"":"gt-hide-photos"}`}>
   <header><p>GO TOURNAMENT{sample?" · ข้อมูลตัวอย่าง":""}</p><h1>ผลการแข่งขัน · วอลิส · {name}</h1><p>{year?`ปี ${Number(year)+543}`:"ทุกปี"} · {events.find(([id])=>id===event)?.[1]??"ทุกรายการ"}{query?` · ค้นหา: ${query}`:""} · {more?`${limit} จาก ${eventOrder.length} รายการล่าสุด`:`${allRows.length} ผลการแข่งขัน`}{scope==="mine"?" · เฉพาะนักเรียนสถาบัน":" · ทั้งรุ่น (นักเรียนสถาบันมีกรอบสีเขียว)"}</p></header>
   {sample?<InstitutionWallList rows={wallRows} mode={mode}/>:<InstitutionEventResults rows={rows} students={students} publicData={publicData} historyData={historyData} awards={awards} mode={mode} scope={scope}/>}
   {more>0&&<button type="button" data-export-ignore="true" className={styles.moreEvents} onClick={()=>setLimit(n=>n+PAGE)}>ดูเพิ่มอีก {Math.min(PAGE,more)} รายการ (เหลือ {more})</button>}
  </div></div>
 </section>;
}
