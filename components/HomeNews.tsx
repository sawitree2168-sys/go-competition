"use client";
/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import {Fragment,useEffect,useRef,useState} from "react";
import DanExaminers,{type NewsExam} from "@/components/DanExaminers";

const colors = {"ทั้งหมด":"#132f67","ดั้งใหม่":"#ffb900","ผลแข่งขัน":"#1263eb","รับสมัคร":"#039455","ประกาศ":"#7936cd"};
type Category = keyof typeof colors;
export type Notice = {title:string; date:string; href:string; label:Exclude<Category,"ทั้งหมด">; image?:string|null; description?:string|null; pinned?:boolean; feature?:boolean; exam?:NewsExam};
const months="มกราคม กุมภาพันธ์ มีนาคม เมษายน พฤษภาคม มิถุนายน กรกฎาคม สิงหาคม กันยายน ตุลาคม พฤศจิกายน ธันวาคม".split(" ");
const fmt=new Intl.DateTimeFormat("th-TH",{day:"numeric",month:"short",year:"2-digit",timeZone:"Asia/Bangkok"});
const key="gt.home.news.view";
export default function HomeNews({items}:{items:Notice[]}) {
 const [list,setList]=useState(false);
 const [photo,setPhoto]=useState<{src:string;title:string}|null>(null);
 useEffect(()=>{if(!photo)return;const close=(e:KeyboardEvent)=>{if(e.key==="Escape")setPhoto(null)};window.addEventListener("keydown",close);return()=>window.removeEventListener("keydown",close)},[photo]);
 const [category,setCategory]=useState<Category>("ทั้งหมด");
 const [year,setYear]=useState("");
 const [month,setMonth]=useState("");
 const [expanded,expand]=useState(false);
 // Keep the examiner panel below the actual row at every breakpoint.
 const [columns,setColumns]=useState(3);
 useEffect(()=>{
   const desktop=window.matchMedia("(min-width:1024px)");
   const twoColumns=window.matchMedia("(min-width:360px)");
   const sync=()=>setColumns(desktop.matches?3:twoColumns.matches?2:1);
   sync();
   desktop.addEventListener("change",sync);
   twoColumns.addEventListener("change",sync);
   return()=>{desktop.removeEventListener("change",sync);twoColumns.removeEventListener("change",sync)};
 },[]);
 /** New dan whose examiners are open: one at a time, below its row. */
 const [openExam,setOpenExam]=useState<string|null>(null);
 const examPanel=useRef<HTMLDivElement>(null);
 useEffect(()=>{if(openExam)examPanel.current?.scrollIntoView({block:"nearest",behavior:"smooth"})},[openExam]);
 useEffect(()=>{try{if(localStorage.getItem(key)==="list")queueMicrotask(()=>setList(true))}catch{}},[]);
 const pageSize=12;
 const years=Array.from(new Set(items.map(n=>n.date.slice(0,4))));
 const rows=items.filter(n=>(category==="ทั้งหมด"||category===n.label)&&(!month||month===n.date.slice(5,7))&&n.date.startsWith(year));
 const examKey=(n:Notice)=>n.href+n.date;
 const shown=expanded?rows:rows.slice(0,pageSize);
 const openAt=openExam?shown.findIndex(n=>n.exam&&examKey(n)===openExam):-1;
 function choose(value:boolean){
   setList(value);
   expand(false);
   try{localStorage.setItem(key,value?"list":"cards")}catch{}
 }
 return <section aria-labelledby="home-news" className="gt-bulletin my-5 overflow-hidden rounded-xl bg-white text-blue-950">
 <style>{`
 .gt-bulletin{border:1px solid #dce5ef}
 .gt-bulletin .news-header{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:48px;padding:2px 14px;border-bottom:2px solid #e9b845;background:#143d78;color:white}
 .gt-bulletin .news-header h2{font-size:18px;line-height:1.4;min-width:0}
 .gt-bulletin .news-header>a{display:flex;align-items:center;min-height:44px;flex:none;font-size:13px}
 .gt-bulletin .controls,.gt-bulletin .grouping{display:flex;align-items:center;gap:6px;flex-wrap:wrap;min-width:0}
 .gt-bulletin .controls{padding:12px;gap:8px}
 .gt-bulletin button,.gt-bulletin select{display:inline-flex;align-items:center;justify-content:center;gap:4px;min-height:44px;cursor:pointer;border:1px solid #cbd7e5;border-radius:8px;padding:4px 10px;color:#163664;background:white;font-size:14px;font-weight:500}
 .gt-bulletin select{font-size:16px;max-width:100%}
 .gt-bulletin button:hover,.gt-bulletin select:hover{border-color:#2164be}
 .gt-bulletin button:focus-visible,.gt-bulletin select:focus-visible,.gt-bulletin a:focus-visible{outline:2px solid #2164be;outline-offset:2px}
 .gt-bulletin button[aria-pressed=true]{background:#113671;color:#fff;border-color:#113671}
 .gt-bulletin .tiles{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px;padding:0 12px 12px;align-items:stretch}
 .gt-bulletin .tiles>:is(a,.dan-card){border:1px solid #e0e7f0;padding:10px;border-radius:10px;display:flex;flex-direction:column;min-width:0;background:#fff}
 .gt-bulletin .thumb{display:block;position:relative;overflow:hidden;border-radius:6px;background:#f1f5fa;aspect-ratio:16/9;width:100%;flex:none}
 .gt-bulletin .tiles .thumb{height:clamp(150px,14vw,210px);aspect-ratio:auto}
 .gt-bulletin .thumb img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
 .gt-bulletin .tiles .full-poster img{object-fit:contain;background:#f1f5fa}
 .gt-bulletin .cover-title,.gt-bulletin .poster-band{display:none}
 .gt-bulletin .signal{position:absolute;top:5px;left:5px;width:9px;height:9px;border-radius:50%;background:currentColor;border:1px solid white;box-shadow:0 0 3px #142b54}
 .gt-bulletin .headline{font-weight:600;line-height:1.5;overflow-wrap:anywhere;color:#102c5d;font-size:15px;text-align:left}
 .gt-bulletin .tiles .headline{display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
 .gt-bulletin .news-copy{display:flex;flex-direction:column;gap:6px;min-width:0}
 .gt-bulletin .tiles .news-copy{margin-top:8px}
 .gt-bulletin time{color:#536580;font-size:12px;white-space:nowrap}
 .gt-bulletin .news-footer{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding-top:2px}
 .gt-bulletin .news-cta{color:#174a87;font-size:12px;font-weight:500}
 .gt-bulletin .news-tag{position:absolute;top:5px;left:5px;background:#7936cd;color:white;border-radius:5px;padding:2px 6px;font-size:10px}
 .gt-bulletin .news-summary{font-size:13px;line-height:1.55;color:#43536a;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
 /* The media area has one height. Athlete portraits remain square inside it. */
 .gt-bulletin .thumb img.face{object-fit:contain;object-position:center}
 .gt-bulletin .tiles .thumb img.face{inset:0 auto 0 50%;width:auto;max-width:100%;height:100%;aspect-ratio:1;transform:translateX(-50%);border-radius:5px}
 .gt-bulletin .dan-level{position:absolute;bottom:5px;right:5px;font-size:10px;font-weight:600;line-height:1.3;padding:2px 5px;border-radius:5px;background:#12376b;color:#ffdf89}
 .gt-bulletin .dan-congrats{color:#80601e;font-size:12px;font-weight:500}
 .gt-bulletin .tiles>a.dan-feature>.headline{margin-top:8px}
 .gt-bulletin .lines>:is(a,.dan-card){display:grid;align-items:center;grid-template-columns:72px minmax(0,1fr) 16px;gap:12px;padding:12px 14px;border-top:1px solid #e5ebf3}
 .gt-bulletin .lines .thumb{aspect-ratio:1}
 .gt-bulletin .lines .news-copy{gap:4px}
 .gt-bulletin .lines .news-footer{justify-content:flex-start;padding:0}
 .gt-bulletin .lines>:is(a,.dan-card):hover,.gt-bulletin .tiles>:is(a,.dan-card):hover{background:#f6f9fd;border-color:#aac4e3}
 .gt-bulletin .dan-card>button{border:0;background:none;padding:0;font:inherit;color:inherit;min-width:0}
 .gt-bulletin .dan-card>.dan-photo{display:block;background:#f1f5fa;cursor:zoom-in}
 .gt-bulletin .dan-card>.dan-open{display:flex;flex-direction:column;align-items:flex-start;justify-content:flex-start;gap:4px;text-align:left;width:100%;min-height:44px}
 .gt-bulletin .tiles .dan-card>.dan-open{margin-top:8px}
 .gt-bulletin .dan-card .dan-more{display:inline-flex;align-items:center;justify-content:center;gap:5px;min-height:28px;padding:3px 9px;border:1px solid #d6e3f2;border-radius:6px;background:#eef4fc;color:#174a87;font-size:12px;font-weight:500;white-space:nowrap}
 .gt-bulletin .dan-card .dan-more i{font-style:normal;transition:transform .15s}
 .gt-bulletin .dan-card.is-open .dan-more{background:#fff0bd;border-color:#d4a634;color:#102c5d}
 .gt-bulletin .dan-card.is-open .dan-more i{transform:rotate(180deg)}
 .gt-bulletin .tiles>.dan-card.is-open{border-color:#d4a634;background:#fffdf5}
 .gt-bulletin .lines>.dan-card{grid-template-columns:72px minmax(0,1fr)}
 .gt-bulletin .dan-panel{position:relative;grid-column:1/-1;scroll-margin:72px 0 88px}
 .gt-bulletin .tiles .dan-panel::before{content:"";position:absolute;top:-7px;left:var(--at);width:14px;height:14px;margin-left:-7px;background:#0b3d91;border:2px solid #d4a634;border-right:0;border-bottom:0;transform:rotate(45deg)}
 .gt-bulletin .lines .dan-panel{padding:0 12px 12px}
 @media(min-width:768px){
 .gt-bulletin .controls button,.gt-bulletin .controls select{min-height:36px;font-size:13px}
 }
 @media(min-width:360px) and (max-width:1023px){
 .gt-bulletin .tiles{grid-template-columns:repeat(2,minmax(0,1fr))}
 .gt-bulletin .tiles .thumb{height:auto;aspect-ratio:16/9}
 }
 @media(min-width:768px) and (max-width:1023px){
 .gt-bulletin .controls{padding-inline:8px}
 .gt-bulletin .views button{width:36px;padding:4px}
 .gt-bulletin .views span{display:none}
 }
 @media(max-width:767px){
 .gt-bulletin .news-header h2{font-size:16px}
 .gt-bulletin .news-header{padding-inline:10px}
 .gt-bulletin .news-header>a{font-size:12px}
 .gt-bulletin .controls{display:grid;grid-template-columns:minmax(0,1fr) auto;padding:8px;gap:6px}
 .gt-bulletin .dates{display:grid;grid-template-columns:minmax(0,1.2fr) minmax(0,1fr)}
 .gt-bulletin .dates select{width:100%;min-width:0;padding-inline:5px}
 .gt-bulletin .tiles{gap:8px;padding:0 8px 8px}
 .gt-bulletin .tiles>:is(a,.dan-card){padding:7px;border-radius:8px}
 .gt-bulletin .tiles .headline{font-size:13px;line-height:1.5}
 .gt-bulletin .tiles .news-copy{margin-top:7px;gap:5px}
 .gt-bulletin .tiles .news-summary{display:none}
 .gt-bulletin .tiles time,.gt-bulletin .tiles .news-cta{font-size:11px}
 .gt-bulletin .types{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));grid-column:1/-1;width:100%;gap:4px}
 .gt-bulletin .types button{min-width:0;padding:3px 2px;font-size:11px;gap:3px;white-space:normal}
 .gt-bulletin .types i{width:6px;height:6px;flex:none}
 .gt-bulletin .views{gap:4px}
 .gt-bulletin .views button{width:44px;padding:4px}
 .gt-bulletin .views span{display:none}
 .gt-bulletin .news-tag,.gt-bulletin .dan-level{font-size:9px;padding:1px 3px}
 .gt-bulletin .dan-congrats{font-size:11px}
 .gt-bulletin .dan-card .dan-more{font-size:11px;min-height:28px;padding:3px 6px}
 .gt-bulletin .lines>:is(a,.dan-card){grid-template-columns:64px minmax(0,1fr) 12px;gap:9px;padding:10px 8px}
 .gt-bulletin .lines>.dan-card{grid-template-columns:64px minmax(0,1fr)}
 .gt-bulletin .lines .headline{font-size:14px}
 .gt-bulletin .lines .dan-panel{padding:0 8px 10px}
 }
 @media(max-width:359px){
 .gt-bulletin .tiles{grid-template-columns:minmax(0,1fr)}
 .gt-bulletin .tiles .thumb{height:150px;aspect-ratio:auto}
 .gt-bulletin select{font-size:14px;padding-inline:5px}
 }
 `}</style>
 <div className="news-header">
 <h2 id="home-news" className="flex items-center gap-2 text-lg font-bold !text-white"><svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#ffdb78" strokeWidth="1.8"><path d="M3 9h5l12-5v16L8 15H3zM8 9v6M5 15l2 6h3l-2-6"/></svg>ประกาศข่าว</h2>
 <Link href="/news" className="text-sm !text-white">ดูข่าวทั้งหมด →</Link></div>
 <div className="controls">
 <div className="grouping types" role="group" aria-label="ประเภทข่าว">{(Object.keys(colors) as Category[]).map(c=><button key={c} aria-pressed={category===c} onClick={()=>{setCategory(c);expand(false)}}>{c!=="ทั้งหมด"&&<i className="size-2 rounded-full" style={{background:colors[c]}}/>}{c}</button>)}</div>
 <div className="grouping dates">
 <select aria-label="เดือนข่าว" value={month} onChange={e=>{setMonth(e.target.value);expand(false)}}><option value="">ทุกเดือน</option>{months.map((m,i)=><option key={m} value={String(i+1).padStart(2,"0")}>{m}</option>)}</select>
 <select aria-label="ปีข่าว" value={year} onChange={e=>{setYear(e.target.value);expand(false)}}><option value="">ทุกปี</option>{years.map(y=><option value={y} key={y}>ปี {Number(y)+543}</option>)}</select></div>
 <div className="grouping views ml-auto" role="group" aria-label="มุมมองข่าว">{["การ์ด","ลิสต์"].map((v,i)=><button key={v} aria-label={v} title={v} aria-pressed={list===Boolean(i)} onClick={()=>choose(Boolean(i))}><svg width="18" height="18" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d={i?"M2 3h3v3H2zM7 3h11v3H7zM2 9h3v3H2zM7 9h11v3H7zM2 15h3v3H2zM7 15h11v3H7z":"M2 2h7v7H2zM11 2h7v7h-7zM2 11h7v7H2zM11 11h7v7h-7z"}/></svg><span>{v}</span></button>)}</div></div>
 <div className={(list?"lines":"tiles")+(expanded?"":" collapsed")}>
 {shown.map((n,i)=>{
  // Insert the panel after the last card in the opened responsive row.
  const rowEnd=openAt>=0&&i===Math.min(shown.length-1,list?openAt:Math.floor(openAt/columns)*columns+columns-1);
  const opened=openAt>=0?shown[openAt]:null;
  return <Fragment key={n.href+n.date+i}>{n.exam?<article className={"dan-card dan-feature"+(i===openAt?" is-open":"")}>
   <button type="button" className="thumb dan-photo" aria-label={"ดูรูปใหญ่ของ "+n.title.split(" · ")[0]} onClick={()=>setPhoto({src:n.image||"/avatars/go-approved-square.svg",title:n.title})}><img src={n.image||"/avatars/go-approved-square.svg"} alt="" loading="lazy" className="face" onError={e=>{if(!e.currentTarget.src.endsWith("/avatars/go-approved-square.svg"))e.currentTarget.src="/avatars/go-approved-square.svg"}}/><span className="dan-level">{n.title.split(" · ").at(-1)?.toUpperCase()}</span></button>
   <button type="button" className="dan-open" aria-expanded={i===openAt} aria-controls={i===openAt?"dan-exam-panel":undefined} onClick={()=>setOpenExam(i===openAt?null:examKey(n))}>
    <span className="headline">{n.title.split(" · ")[0]}</span><span className="dan-congrats">ขอแสดงความยินดี</span><time dateTime={n.date}>{fmt.format(new Date(n.date))}</time>
    <span className="dan-more">ผู้สอบ {n.exam.examiners.length} ท่าน <i aria-hidden="true">▾</i></span></button>
  </article>:<Link prefetch={false} href={n.href} title={n.title} className={(n.feature||n.href==="/elo-rating")?"elo-feature":n.label==="ดั้งใหม่"?"dan-feature":undefined}>
 <span onClick={!list&&n.label==="ดั้งใหม่"&&n.image?e=>{e.preventDefault();e.stopPropagation();setPhoto({src:n.image||"/avatars/go-approved-square.svg",title:n.title})}:undefined} className={n.label!=="ดั้งใหม่" && n.image && !n.image.startsWith("/posters/stock/")?"thumb full-poster":"thumb"}>
 <img src={n.image||"/event-hero-wide.webp"} alt="" loading="lazy" className={n.label==="ดั้งใหม่"?"face":n.image?.startsWith("/posters/stock/")?"stock-news":""} onError={e=>{if(!e.currentTarget.src.endsWith("/event-hero-wide.webp"))e.currentTarget.src="/event-hero-wide.webp"}}/>{n.image?.startsWith("/posters/stock/")?<span className="cover-title" aria-hidden="true">{n.title}</span>:n.label!=="ดั้งใหม่"&&<><span className="poster-band" aria-hidden="true">GO TOURNAMENT</span><span className="poster-band bottom" aria-hidden="true">{n.label==="ผลแข่งขัน"?"ผลการแข่งขัน":n.label}</span></>}
 {!list&&n.label==="ดั้งใหม่"?<><span className="dan-level">{n.title.split(" · ").at(-1)?.toUpperCase()}</span></>:!list&&(n.feature||n.href==="/elo-rating")?<span className="news-tag">● ประกาศ</span>:<i className="signal" style={{color:colors[n.label]}}/>}<span className="sr-only">{n.label}</span></span>
 <span className="news-copy"><span className="headline">{n.pinned&&"📌 "}{!list&&n.label==="ดั้งใหม่"?n.title.split(" · ")[0]:n.title}</span>{!list&&n.label==="ดั้งใหม่"&&<span className="dan-congrats">ขอแสดงความยินดี</span>}{!list&&(n.feature||n.href==="/elo-rating")&&<span className="news-summary">{n.description||"ระบบคะแนนที่ช่วยให้เห็นพัฒนาการและระดับฝีมืออย่างชัดเจน"}</span>}<span className="news-footer"><time dateTime={n.date}>{fmt.format(new Date(n.date))}</time>{!list&&(n.feature||n.href==="/elo-rating")&&<span className="news-cta">ดูเพิ่มเติม →</span>}</span></span>{list&&<b aria-hidden="true">›</b>}</Link>}
  {rowEnd&&opened?.exam&&<div ref={examPanel} id="dan-exam-panel" className="dan-panel" style={{["--at" as string]:list?"50%":`${(openAt%columns+0.5)*100/columns}%`}}><DanExaminers name={opened.title.split(" · ")[0]} date={fmt.format(new Date(opened.date))} exam={opened.exam} onClose={()=>setOpenExam(null)}/></div>}
  </Fragment>})}</div>
 {!rows.length&&<p role="status" className="p-4 text-center">ไม่พบข่าวตามตัวกรองที่เลือก</p>}
 {rows.length>pageSize&&<div className="text-center pb-3"><button aria-expanded={expanded} onClick={()=>expand(!expanded)}>{expanded?"แสดงน้อยลง ↑":"ดูข่าวเพิ่มเติม ↓"}</button></div>}
 {photo&&<div role="dialog" aria-modal="true" aria-label={photo.title} onClick={()=>setPhoto(null)} style={{position:"fixed",inset:0,zIndex:9999,background:"#000c",display:"flex",alignItems:"center",justifyContent:"center",padding:16}}><div onClick={e=>e.stopPropagation()} style={{position:"relative",maxWidth:"92vw",maxHeight:"90vh",background:"white",borderRadius:12,padding:8,textAlign:"center"}}><button autoFocus aria-label="ปิดรูป" onClick={()=>setPhoto(null)} style={{position:"absolute",right:8,top:8,zIndex:1}}>✕</button><img src={photo.src} alt={photo.title} style={{maxWidth:"100%",maxHeight:"76vh",objectFit:"contain",margin:"auto"}}/><p style={{padding:8}}>{photo.title}</p></div></div>}
 </section>
}
