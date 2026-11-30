"use client";
/* eslint-disable @next/next/no-img-element -- the captured sheet is shown as a plain picture */
import {useEffect,useLayoutEffect,useRef,useState} from "react";
import type {FanDivision,FanPerson} from "@/lib/go-fan-data";
import {divisionLabel} from "@/lib/division-display";
import {roundsOf} from "@/lib/competition-day.mjs";
import {capture} from "./ShareSave";
import {Avatar} from "./bits";

const SHEET_W=1000;
type Row={id:string|null;name:string;institution:string;pos:number|null;score:number|null;wins:number;sos:number|null;sosos:number|null;mine:boolean;photo:string|null;cells:Map<number,{text:string;tone:"win"|"loss"|"other"}>};

function buildRows(d:FanDivision,participants:FanPerson[],members:Set<string>,institution:string):Row[]{
  const people=new Map(d.people);
  const posOf=new Map(d.standings.filter(s=>s.athlete_id).map(s=>[s.athlete_id!,s.pos]));
  const cellsFor=(id:string)=>{
    const cells=new Map<number,{text:string;tone:"win"|"loss"|"other"}>();
    for(const m of d.matches){
      if(m.state==="void"||(m.black_athlete_id!==id&&m.white_athlete_id!==id))continue;
      const opp=m.black_athlete_id===id?m.white_athlete_id:m.black_athlete_id;const n=posOf.get(opp)??"?";
      if(m.state!=="verified")cells.set(m.round_number,{text:"รอ",tone:"other"});
      else if(m.result_code==="draw")cells.set(m.round_number,{text:`${n}=`,tone:"other"});
      else if(m.winner_athlete_id===id)cells.set(m.round_number,{text:`${n}+`,tone:"win"});
      else cells.set(m.round_number,{text:`${n}−`,tone:"loss"});
    }
    for(const b of d.byes)if(b.athlete_id===id&&!cells.has(b.round_number))cells.set(b.round_number,{text:"บาย",tone:"win"});
    return cells;
  };
  const photoOf=(id:string|null,name:string)=>participants.find(p=>(id&&p.athleteId===id)||p.name===name)?.photo??(id?people.get(id)?.photo:null)??null;
  if(d.standings.length){
    return [...d.standings].filter(s=>!s.withdrawn).sort((a,b)=>a.pos-b.pos).map(s=>{const id=s.athlete_id;const name=s.display_name??(id?people.get(id)?.name:null)??"นักกีฬา";return {id,name,institution:s.institution??(id?people.get(id)?.institution:"")??"",pos:s.pos,score:s.score,wins:s.wins,sos:s.sos,sosos:s.sosos,mine:!!id&&members.has(id),photo:photoOf(id,name),cells:id?cellsFor(id):new Map()};});
  }
  // before the first results: the institution's own entrants only
  return participants.filter(p=>p.divisionId===d.division.id).map(p=>({id:p.athleteId,name:p.name,institution:p.institution||institution,pos:null,score:null,wins:0,sos:null,sosos:null,mine:true,photo:p.photo??null,cells:p.athleteId?cellsFor(p.athleteId):new Map()}));
}

function Sheet({d,rows,institution,memberLabel,eventTitle,eventDate,showPhotos,sheetRef}:{d:FanDivision;rows:Row[];institution:string;memberLabel:string;eventTitle:string;eventDate:string|null;showPhotos:boolean;sheetRef?:React.Ref<HTMLDivElement>}){
  const rounds=roundsOf(d.division);const nums=Array.from({length:rounds},(_,i)=>i+1);
  const mine=rows.filter(r=>r.mine);
  const date=eventDate?new Date(`${eventDate}T00:00:00+07:00`).toLocaleDateString("th-TH",{day:"numeric",month:"long",year:"numeric",timeZone:"Asia/Bangkok"}):"";
  return <div ref={sheetRef} style={{width:SHEET_W}} className="bg-white p-8 font-[Prompt,sans-serif] text-[#13315c]">
    <div className="border-l-[5px] border-[#d4a634] pl-4">
      <p className="text-[15px] font-semibold text-[#5e7392]">GO TOURNAMENT · วอลลิสต์ · {institution}</p>
      <h2 className="text-[34px] font-extrabold leading-tight text-[#123a7a]">{eventTitle}</h2>
      <p className="text-[18px] font-semibold">{divisionLabel(d.division.name)}{date&&` · ${date}`} · {rows.length} คน</p>
      <p className="text-[14px] text-[#5e7392]">แถวสีเหลือง = {memberLabel} ({mine.length} คน){!d.standings.length&&" · ยังไม่มีผลการแข่งขัน"}</p>
    </div>
    {showPhotos&&mine.length>0&&<div className="mt-6 grid grid-cols-4 gap-4">{mine.map((r,i)=><div key={r.id??`${r.name}${i}`} className="rounded-2xl border-2 border-[#e2c46a] bg-[#fffbee] p-3">
      <span className={`inline-block rounded-lg px-2.5 py-0.5 text-[15px] font-bold ${r.pos===1?"bg-[#f3c63c] text-[#4d3800]":r.pos===2?"bg-[#e4e9f0] text-[#33445c]":r.pos===3?"bg-[#e8b88a] text-[#4d2a08]":"bg-[#1b4596] text-white"}`}>{r.pos?`อันดับ #${r.pos}`:"รอผล"}</span>
      <div className="mt-2 aspect-[4/5] w-full overflow-hidden rounded-xl"><Avatar src={r.photo} name={r.name} className="h-full w-full"/></div>
      <p className="mt-2 min-h-[48px] text-[17px] font-bold leading-snug">{r.name}</p>
      <p className="border-t border-[#ecdcae] pt-1.5 text-[15px] font-semibold text-[#17643a]">ชนะ {r.wins}{r.score!=null&&` · คะแนน ${r.score}`}</p>
    </div>)}</div>}
    <div className="mt-6 overflow-hidden rounded-2xl border border-[#c9d8ec]"><table className="w-full border-collapse text-[16px]">
      <thead><tr className="bg-[#17448f] text-white"><th className="w-14 py-3 text-center">ที่</th><th className="py-3 pl-2 text-left">นักกีฬา</th><th className="w-20 py-3">คะแนน</th>{nums.map(n=><th key={n} className="w-16 py-3">{n}</th>)}<th className="w-16 py-3">SOS</th><th className="w-20 py-3">SOSOS</th></tr></thead>
      <tbody>{rows.map((r,i)=><tr key={r.id??`${r.name}${i}`} className={`border-b border-[#dfe7f2] ${r.mine?"bg-[#fff4cf]":i%2?"bg-[#f6f9fe]":"bg-white"}`}>
        <td className={`py-2.5 text-center font-bold ${r.mine?"border-l-[5px] border-[#d4a634]":""}`}>{r.pos??"—"}</td>
        <td className="py-2.5 pl-2"><span className="font-bold">{r.name}</span>{r.institution&&<span className="block text-[13px] text-[#6a7f9b]">{r.institution}</span>}</td>
        <td className="py-2.5 text-center"><span className="inline-grid h-9 w-9 place-items-center rounded-full bg-[#e2f4e8] font-bold text-[#17643a]">{r.score??"—"}</span></td>
        {nums.map(n=>{const c=r.cells.get(n);return <td key={n} className={`py-2.5 text-center font-bold ${c?.tone==="win"?"text-[#178046]":c?.tone==="loss"?"text-[#c42d3b]":"text-[#7d8ea6]"}`}>{c?.text??"—"}</td>;})}
        <td className="py-2.5 text-center">{r.sos??"—"}</td><td className="py-2.5 text-center">{r.sosos??"—"}</td>
      </tr>)}</tbody>
    </table></div>
    <p className="mt-3 text-right text-[13px] text-[#8b9bb2]">ตัวเลขในช่องรอบ = อันดับของคู่แข่ง · + ชนะ · − แพ้ · GO TOURNAMENT</p>
  </div>;
}

/** Whole wall list shrunk to the phone width like a picture; one tap opens it full size with PNG / PDF download. */
export default function WallSheet({d,participants,members,institution,memberLabel,eventTitle,eventDate}:{d:FanDivision;participants:FanPerson[];members:Set<string>;institution:string;memberLabel?:string;eventTitle:string;eventDate:string|null}){
  const [showPhotos,setShowPhotos]=useState(true);
  const [open,setOpen]=useState(false);const [zoom,setZoom]=useState(false);
  const [shot,setShot]=useState<{sig:string;url:string}|null>(null);const [busy,setBusy]=useState("");const [note,setNote]=useState("");
  const box=useRef<HTMLDivElement>(null);const sheet=useRef<HTMLDivElement>(null);
  const [scale,setScale]=useState(0.36);const [height,setHeight]=useState(0);
  const rows=buildRows(d,participants,members,institution);
  const sig=`${showPhotos}|${rows.map(r=>`${r.id}${r.pos}${r.score}${[...r.cells.values()].map(c=>c.text).join()}`).join(";")}`;
  useLayoutEffect(()=>{
    const measure=()=>{const w=box.current?.clientWidth??0;const h=sheet.current?.offsetHeight??0;if(w){setScale(Math.min(1,w/SHEET_W));setHeight(h);}};
    measure();const ro=new ResizeObserver(measure);if(box.current)ro.observe(box.current);if(sheet.current)ro.observe(sheet.current);return()=>ro.disconnect();
  },[sig]);
  const png=shot?.sig===sig?shot.url:null;
  useEffect(()=>()=>{if(shot)URL.revokeObjectURL(shot.url);},[shot]);
  useEffect(()=>{if(!open)return;const o=document.body.style.overflow;document.body.style.overflow="hidden";return()=>{document.body.style.overflow=o;};},[open]);
  const file=`วอลลิสต์-${eventTitle}-${divisionLabel(d.division.name)}`.replace(/[<>:"/\\|?*\u0000-\u001f]/g,"-").slice(0,120);
  const makePng=async()=>{if(png)return png;if(!sheet.current)throw new Error("sheet");const blob=await capture(sheet.current);const url=URL.createObjectURL(blob);setShot({sig,url});return url;};
  const openFull=async()=>{setOpen(true);setZoom(false);setNote("");if(!png){setBusy("open");try{await makePng();}catch{setNote("สร้างรูปไม่สำเร็จ กรุณาลองใหม่");}finally{setBusy("");}}};
  const save=async(kind:"png"|"pdf")=>{if(busy)return;setBusy(kind);setNote("");try{
    const url=await makePng();let href=url;let temp:string|null=null;
    if(kind==="pdf"){
      const img=await new Promise<HTMLImageElement>((res,rej)=>{const i=new Image();i.onload=()=>res(i);i.onerror=rej;i.src=url;});
      const {jsPDF}=await import("jspdf");const w=img.naturalWidth,h=img.naturalHeight;
      // JPEG keeps the PDF small enough to send in LINE (PNG pages are ~20 MB)
      const c=document.createElement("canvas");c.width=w;c.height=h;const ctx=c.getContext("2d");if(!ctx)throw new Error("canvas");ctx.fillStyle="#fff";ctx.fillRect(0,0,w,h);ctx.drawImage(img,0,0);
      const pdf=new jsPDF({orientation:w>h?"landscape":"portrait",unit:"px",format:[w,h],hotfixes:["px_scaling"],compress:true});pdf.addImage(c.toDataURL("image/jpeg",0.9),"JPEG",0,0,w,h);
      temp=href=URL.createObjectURL(pdf.output("blob"));
    }
    const a=document.createElement("a");a.href=href;a.download=`${file}.${kind}`;a.click();if(temp)setTimeout(()=>URL.revokeObjectURL(temp!),60000);setNote(`ดาวน์โหลด ${kind.toUpperCase()} แล้ว`);
  }catch{setNote("ดาวน์โหลดไม่สำเร็จ กรุณาลองใหม่");}finally{setBusy("");}};
  return <section className="space-y-2 rounded-2xl border-2 border-[#2264bf] bg-white p-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="text-lg font-bold text-[#1550ad]">วอลลิสต์ · {divisionLabel(d.division.name)}</h3>
      <label className="flex items-center gap-2 text-sm font-semibold text-[#2a4a74]"><input type="checkbox" className="h-5 w-5" checked={showPhotos} onChange={e=>setShowPhotos(e.target.checked)}/>แสดงรูปนักกีฬา</label>
    </div>
    <button type="button" onClick={()=>void openFull()} aria-label={`ดูวอลลิสต์ ${divisionLabel(d.division.name)} แบบเต็ม`} className="block w-full overflow-hidden rounded-xl border border-[#cddcf0] text-left">
      <div ref={box} style={{height:height?height*scale:undefined}} className="relative w-full overflow-hidden">
        <div style={{transform:`scale(${scale})`,transformOrigin:"top left",width:SHEET_W}} className="pointer-events-none absolute left-0 top-0">
          <Sheet d={d} rows={rows} institution={institution} memberLabel={memberLabel??`นักเรียน ${institution}`} eventTitle={eventTitle} eventDate={eventDate} showPhotos={showPhotos} sheetRef={sheet}/>
        </div>
      </div>
    </button>
    <div className="flex flex-wrap items-center gap-2">
      <span className="mr-auto text-sm text-[#5b6f88]">แตะรูปเพื่อดูเต็ม</span>
      <button type="button" disabled={!!busy} onClick={()=>void save("png")} className="min-h-11 rounded-xl border-2 border-[#bcd1ec] bg-white px-4 font-bold text-[#17643a]">{busy==="png"?"กำลังสร้าง…":"⬇ PNG"}</button>
      <button type="button" disabled={!!busy} onClick={()=>void save("pdf")} className="min-h-11 rounded-xl border-2 border-[#bcd1ec] bg-white px-4 font-bold text-[#a2283f]">{busy==="pdf"?"กำลังสร้าง…":"⬇ PDF"}</button>
    </div>
    {note&&!open&&<p role="status" className="text-sm text-[#2a4a74]">{note}</p>}
    {open&&<div role="dialog" aria-modal="true" aria-label="วอลลิสต์แบบเต็ม" className="fixed inset-0 z-[100] flex flex-col bg-[#0d1f3c]">
      <div className="flex flex-wrap items-center gap-2 bg-white p-2">
        <button type="button" autoFocus onClick={()=>setOpen(false)} className="min-h-11 rounded-xl border-2 border-[#bcd1ec] px-4 font-bold text-[#1550ad]">✕ ปิด</button>
        <span className="mr-auto"/>
        <button type="button" disabled={!!busy} onClick={()=>void save("png")} className="min-h-11 rounded-xl border-2 border-[#bcd1ec] px-4 font-bold text-[#17643a]">{busy==="png"?"…":"⬇ PNG"}</button>
        <button type="button" disabled={!!busy} onClick={()=>void save("pdf")} className="min-h-11 rounded-xl border-2 border-[#bcd1ec] px-4 font-bold text-[#a2283f]">{busy==="pdf"?"…":"⬇ PDF"}</button>
      </div>
      {note&&<p role="status" className="bg-[#fff6d8] px-3 py-1 text-sm">{note}</p>}
      <div className="flex-1 overflow-auto" style={{touchAction:"pan-x pan-y pinch-zoom"}}>
        {png?<img src={png} alt={`วอลลิสต์ ${eventTitle} ${divisionLabel(d.division.name)}`} onClick={()=>setZoom(z=>!z)} style={{width:zoom?"250%":"100%",maxWidth:"none"}} className="block bg-white"/>
          :<p className="p-6 text-center text-white">{busy==="open"?"กำลังเตรียมรูป…":note}</p>}
      </div>
      <p className="bg-white px-3 py-1.5 text-center text-xs text-[#5b6f88]">แตะรูปเพื่อขยาย / ย่อ · ใช้สองนิ้วซูมได้</p>
    </div>}
  </section>;
}
