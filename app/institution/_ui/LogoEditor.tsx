"use client";

import {useEffect,useState} from "react";
import {staffDb} from "@/app/organizer/_lib/staff";

export type Branding={logo_path:string|null;shape:"circle"|"square";zoom:number;x:number;y:number};
const DEFAULT:Branding={logo_path:null,shape:"circle",zoom:100,x:50,y:50};

export function LogoDisplay({branding,name,className=""}:{branding:Branding|null;name:string;className?:string}) {
 const db=staffDb();
 const logoUrl=branding?.logo_path?db?.storage.from("gt-institution-logos").getPublicUrl(branding.logo_path).data.publicUrl:null;
 const isMaster = name.trim().toUpperCase() === "GO MASTER";
 const fallbackSquare = !logoUrl && isMaster;
 return <div className={`relative grid shrink-0 place-items-center overflow-hidden border-[4px] border-[#eac166] bg-[#061f49] text-center text-[#f9d88b] shadow-lg ${branding?.shape==="square" || fallbackSquare?"rounded-[20px]":"rounded-full"} ${className}`}>
   {logoUrl?<img src={logoUrl} alt={`โลโก้ ${name}`} className="h-full w-full object-cover" style={{objectPosition:`${branding?.x??50}% ${branding?.y??50}%`,transform:`scale(${(branding?.zoom??100)/100})`}}/>:
   <span className="flex w-full flex-col items-center justify-center gap-1 px-1 text-center font-semibold leading-tight" aria-label={`ป้ายชื่อ ${name} (ยังไม่ได้อัปโหลดโลโก้)`}>
     {isMaster ?
       <svg viewBox="0 0 64 42" aria-hidden="true" className="h-8 w-10 sm:h-10 sm:w-12" fill="none">
         <path d="M6 11 20 21 31 4 44 21 58 11 52 32H12Z" fill="#f7c44e" stroke="#ffe8a2" strokeWidth="2"/>
         <path d="M13 36H51" stroke="#ffe8a2" strokeWidth="4" strokeLinecap="round"/>
         <circle cx="6" cy="9" r="4" fill="#ffdc76"/><circle cx="31" cy="4" r="4" fill="#ffdc76"/><circle cx="58" cy="9" r="4" fill="#ffdc76"/>
       </svg> :
       <span aria-hidden="true" className="text-xl">⚫⚪</span>}
     <span className="block max-w-full break-words text-[11px] sm:text-sm">{name.length>22?name.slice(0,22)+"…":name}</span>
   </span>}
 </div>;
}

const TYPES=["image/png","image/jpeg","image/webp"];

/** Read the picked photo at once (phones drop access to it later) and shrink it, so any size the phone can open is accepted. */
async function prepareLogo(file:File):Promise<Blob>{
 const url=URL.createObjectURL(file);
 try{
  const img=await new Promise<HTMLImageElement>((ok,no)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=()=>no(new Error("decode"));i.src=url;});
  const k=Math.min(1,900/Math.max(img.naturalWidth,img.naturalHeight));
  const canvas=document.createElement("canvas");canvas.width=Math.max(1,Math.round(img.naturalWidth*k));canvas.height=Math.max(1,Math.round(img.naturalHeight*k));
  const ctx=canvas.getContext("2d");if(!ctx)throw new Error("canvas");
  ctx.imageSmoothingQuality="high";ctx.drawImage(img,0,0,canvas.width,canvas.height);
  // keep see-through logos see-through; photos stay small
  const type=file.type==="image/jpeg"||/\.jpe?g$/i.test(file.name)?"image/jpeg":"image/png";
  const blob=await new Promise<Blob|null>(r=>canvas.toBlob(r,type,0.9));
  if(!blob||!TYPES.includes(blob.type))throw new Error("encode");
  return blob;
 }finally{URL.revokeObjectURL(url);}
}

/** Choosing a picture uploads and saves it straight away; the sliders only adjust the crop of a saved picture. */
export default function LogoEditor({academyId,branding,onSaved}:{academyId:string;branding:Branding|null;onSaved:(value:Branding)=>void}){
 const [shape,setShape]=useState<"circle"|"square">("circle");
 const [zoom,setZoom]=useState(100);
 const [x,setX]=useState(50);
 const [y,setY]=useState(50);
 const [preview,setPreview]=useState<string|null>(null);
 const [busy,setBusy]=useState<""|"upload"|"crop">("");
 const [message,setMessage]=useState<{ok:boolean;text:string}|null>(null);
 useEffect(()=>{setShape(branding?.shape??"circle");setZoom(branding?.zoom??100);setX(branding?.x??50);setY(branding?.y??50);},[branding]);
 useEffect(()=>()=>{if(preview)URL.revokeObjectURL(preview);},[preview]);
 const db=staffDb();
 const path=branding?.logo_path??null;
 const savedUrl=path?db?.storage.from("gt-institution-logos").getPublicUrl(path).data.publicUrl:null;
 const shown=preview||savedUrl;
 const saveBranding=async(value:Branding)=>{
  const client=staffDb();if(!client)return "ระบบไม่พร้อมใช้งาน กรุณาลองใหม่";
  const {data,error}=await client.rpc("gt_academy_save_branding_v1",{p_academy:academyId,p_logo_path:value.logo_path,p_shape:value.shape,p_zoom:value.zoom,p_x:value.x,p_y:value.y});
  if(error||!data?.ok)return data?.error==="NOT_ALLOWED"?"บัญชีนี้ไม่มีสิทธิ์เปลี่ยนโลโก้ของสถาบันนี้":"บันทึกไม่สำเร็จ กรุณาลองใหม่";
  onSaved(value);return "";
 };
 const pick=async(file:File|undefined)=>{
  if(!file||busy)return;
  setBusy("upload");setMessage(null);
  let blob:Blob;
  try{blob=await prepareLogo(file);}catch{setMessage({ok:false,text:"เปิดรูปนี้ไม่ได้ กรุณาเลือกรูป JPG หรือ PNG"});setBusy("");return;}
  setPreview(URL.createObjectURL(blob));setZoom(100);setX(50);setY(50);
  const client=staffDb();
  if(!client){setMessage({ok:false,text:"ระบบไม่พร้อมใช้งาน กรุณาลองใหม่"});setPreview(null);setBusy("");return;}
  const next=`${academyId}/${crypto.randomUUID()}.${blob.type==="image/png"?"png":blob.type==="image/webp"?"webp":"jpg"}`;
  const {error}=await client.storage.from("gt-institution-logos").upload(next,blob,{contentType:blob.type,upsert:false});
  const problem=error?"ส่งรูปไม่สำเร็จ กรุณาตรวจอินเทอร์เน็ตแล้วลองใหม่":await saveBranding({logo_path:next,shape,zoom:100,x:50,y:50});
  setPreview(null);setBusy("");
  setMessage(problem?{ok:false,text:problem}:{ok:true,text:"บันทึกรูปสถาบันแล้ว ปรับซูมหรือตำแหน่งต่อได้ด้านล่าง"});
 };
 const saveCrop=async()=>{
  if(busy||!path)return;
  setBusy("crop");setMessage(null);
  const problem=await saveBranding({logo_path:path,shape,zoom,x,y});
  setBusy("");setMessage(problem?{ok:false,text:problem}:{ok:true,text:"บันทึกตำแหน่งรูปแล้ว"});
 };
 const changed=!!branding&&(shape!==branding.shape||zoom!==branding.zoom||x!==branding.x||y!==branding.y);
 return <section id="institution-logo" className="space-y-4 rounded-2xl border-[3px] border-[#bcd2ee] bg-white p-4 sm:p-5" style={{scrollMarginTop:100}} aria-busy={!!busy}>
  <h3 className="text-xl font-black text-[#0e3975]">รูป / โลโก้สถาบัน</h3>
  <div className="flex flex-wrap items-center gap-5">
   <label className={`relative grid h-32 w-32 shrink-0 cursor-pointer place-items-center overflow-hidden border-[4px] border-[#e7b74e] bg-[#061e49] ${shape==="circle"?"rounded-full":"rounded-[20px]"}`}>
    {shown?<img alt="รูปสถาบันปัจจุบัน" src={shown} className="h-full w-full object-cover" style={{objectPosition:`${x}% ${y}%`,transform:`scale(${zoom/100})`}}/>:<span className="px-2 text-center text-sm font-bold text-[#f4d078]">ยังไม่มีรูป</span>}
    <input type="file" accept="image/*" aria-label="เปลี่ยนรูปสถาบัน" className="sr-only" disabled={!!busy} onChange={e=>{const f=e.target.files?.[0];e.target.value="";void pick(f);}}/>
   </label>
   <div className="min-w-[200px] flex-1 space-y-2">
    <label className={`flex min-h-14 w-full cursor-pointer items-center justify-center rounded-xl border-b-4 border-[#d69d33] bg-[#0b60bf] px-5 text-center text-base font-black text-white focus-within:outline focus-within:outline-[3px] focus-within:outline-offset-2 focus-within:outline-[#db9e16] ${busy?"opacity-60":""}`}>
     {busy==="upload"?"กำลังบันทึกรูป…":path?"เปลี่ยนรูป":"เลือกรูปจากเครื่อง"}
     <input type="file" accept="image/*" aria-label="เลือกรูปสถาบันจากเครื่อง" className="sr-only" disabled={!!busy} onChange={e=>{const f=e.target.files?.[0];e.target.value="";void pick(f);}}/>
    </label>
    <p className="text-sm text-[#537090]">เลือกรูปแล้วระบบบันทึกให้ทันที</p>
   </div>
  </div>
  {message&&<p role={message.ok?"status":"alert"} className={`rounded-xl border-2 p-3 text-base font-semibold ${message.ok?"border-[#9fd5b2] bg-[#e9f7ee] text-[#17643a]":"border-[#e7a3ad] bg-[#fff3f4] text-[#a2283f]"}`}>{message.text}</p>}
  {path&&<>
   <div role="group" aria-label="รูปร่างโลโก้" className="flex flex-wrap gap-2">
    <button type="button" aria-pressed={shape==="circle"} onClick={()=>setShape("circle")} className={`min-h-11 rounded-xl border-2 px-4 py-2 font-bold ${shape==="circle"?"border-[#e4b64e] bg-[#0a59b9] text-white":"border-[#bacfeb]"}`}>◯ วงกลม</button>
    <button type="button" aria-pressed={shape==="square"} onClick={()=>setShape("square")} className={`min-h-11 rounded-xl border-2 px-4 py-2 font-bold ${shape==="square"?"border-[#e4b64e] bg-[#0a59b9] text-white":"border-[#bacfeb]"}`}>▢ สี่เหลี่ยม</button>
   </div>
   <div className="grid gap-3 sm:grid-cols-3">
    {([["ซูม",zoom,setZoom,60,220],["เลื่อนซ้าย–ขวา",x,setX,0,100],["เลื่อนขึ้น–ลง",y,setY,0,100]] as [string,number,(v:number)=>void,number,number][]).map(([label,value,set,min,max])=>
     <label key={label} className="text-sm font-semibold">{label} ({value})<input type="range" min={min} max={max} value={value} onChange={e=>set(Number(e.target.value))} className="mt-2 block h-8 w-full accent-[#0a60c8]"/></label>
    )}
   </div>
   <button type="button" onClick={()=>void saveCrop()} disabled={!!busy||!changed} className="min-h-12 w-full rounded-xl border-2 border-[#0b60bf] bg-white px-5 font-black text-[#0b60bf] disabled:opacity-50">{busy==="crop"?"กำลังบันทึก…":"บันทึกตำแหน่งรูป"}</button>
  </>}
 </section>;
}
