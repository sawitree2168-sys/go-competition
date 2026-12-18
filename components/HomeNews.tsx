"use client";
/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import {useEffect,useState} from "react";

const colors = {"ทั้งหมด":"#132f67","ดั้งใหม่":"#ffb900","ผลแข่งขัน":"#1263eb","รับสมัคร":"#039455","ประกาศ":"#7936cd"};
type Category = keyof typeof colors;
export type Notice = {title:string; date:string; href:string; label:Exclude<Category,"ทั้งหมด">; image?:string|null; description?:string|null; pinned?:boolean; feature?:boolean};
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
 useEffect(()=>{try{if(localStorage.getItem(key)==="list")queueMicrotask(()=>setList(true))}catch{}},[]);
 const pageSize=12;
 const years=Array.from(new Set(items.map(n=>n.date.slice(0,4))));
 const rows=items.filter(n=>(category==="ทั้งหมด"||category===n.label)&&(!month||month===n.date.slice(5,7))&&n.date.startsWith(year));
 function choose(value:boolean){
   setList(value);
   expand(false);
   try{localStorage.setItem(key,value?"list":"cards")}catch{}
 }
 return <section aria-labelledby="home-news" className="gt-bulletin my-5 overflow-hidden rounded-xl border border-blue-200 bg-white text-blue-950 shadow-sm">
 <style>{`
 .gt-bulletin .news-header{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:52px;padding:6px 12px;border-bottom:2px solid #e9b845;background:#143d78;color:white}
 .gt-bulletin .news-header h2{font-size:18px;line-height:1.4;min-width:0}
 .gt-bulletin .news-header>a{display:flex;align-items:center;min-height:44px;flex:none;font-size:13px}
 .gt-bulletin .controls,.gt-bulletin .grouping{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
 .gt-bulletin .controls{padding:10px 8px;gap:8px}
 .gt-bulletin button,.gt-bulletin select{display:inline-flex;align-items:center;justify-content:center;gap:4px;min-height:44px;cursor:pointer;border:1px solid #c3d4ed;border-radius:9px;padding:4px 10px;color:#163664;background:white;font-size:14px;font-weight:500}
 .gt-bulletin select{font-size:16px}
 .gt-bulletin button:hover,.gt-bulletin select:hover{border-color:#2164be}
 .gt-bulletin button:focus-visible,.gt-bulletin select:focus-visible{outline:2px solid #2164be;outline-offset:2px}
 .gt-bulletin button[aria-pressed=true]{background:#113671;color:#fff;border-color:#113671}
 .gt-bulletin .tiles{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;padding:0 8px 8px;align-items:stretch}
 .gt-bulletin .tiles>a{border:1px solid #cbdcf1;padding:7px;border-radius:10px;display:flex;flex-direction:column;min-width:0}
 .gt-bulletin .thumb{display:block;position:relative;overflow:hidden;border-radius:6px;background:#edf4fe;aspect-ratio:16/9;width:100%;flex:none}
 .gt-bulletin .thumb img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
 .gt-bulletin .tiles .full-poster img{object-fit:contain;background:#123d78}
 .gt-bulletin .cover-title,.gt-bulletin .poster-band{display:none}
 .gt-bulletin .signal{position:absolute;top:5px;left:5px;width:9px;height:9px;border-radius:50%;background:currentColor;border:1px solid white;box-shadow:0 0 3px #142b54}
 .gt-bulletin .headline{font-weight:600;line-height:1.4;overflow-wrap:anywhere;color:#102c5d;font-size:15px;text-align:left}
 .gt-bulletin .tiles .headline{margin:7px 0 4px;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
 .gt-bulletin time{color:#536580;font-size:12px;white-space:nowrap}
 .gt-bulletin .news-footer{display:flex;align-items:center;justify-content:space-between;gap:4px;flex-wrap:wrap;margin-top:auto;padding-top:4px}
 .gt-bulletin .news-cta{background:#ffda55;color:#102c5d;border-radius:8px;padding:3px 5px;font-size:11px;font-weight:600}
 .gt-bulletin .news-tag{position:absolute;top:4px;left:4px;background:#7936cd;color:white;border:1px solid white;border-radius:12px;padding:2px 5px;font-size:10px}
 .gt-bulletin .tiles .elo-feature{border-color:#d6ac4c}
 .gt-bulletin .news-summary{font-size:13px;line-height:1.45;margin:3px 0 8px;color:#334155}
 .gt-bulletin .tiles .dan-feature{border-color:#d6ac4c}
 .gt-bulletin .tiles .dan-feature .thumb{aspect-ratio:1;cursor:zoom-in}
 .gt-bulletin .thumb img.face{object-fit:contain;object-position:center}
 .gt-bulletin .dan-level{position:absolute;bottom:4px;right:4px;font-size:10px;font-weight:600;line-height:1.3;padding:2px 5px;border-radius:6px;background:#12376b;color:#ffdf89}
 .gt-bulletin .dan-congrats{color:#916617;font-size:12px;font-weight:500;margin-bottom:4px}
 .gt-bulletin .lines>a{display:grid;align-items:center;grid-template-columns:86px 1fr auto 16px;gap:12px;padding:8px 12px;border-top:1px solid #d9e6f6}
 .gt-bulletin .lines .thumb{aspect-ratio:1}
 .gt-bulletin .lines>a:hover,.gt-bulletin .tiles>a:hover{background:#edf6ff;border-color:#79ace8}
 @media(max-width:767px){
 .gt-bulletin .news-header h2{font-size:16px}
 .gt-bulletin .news-header{padding-inline:8px}
 .gt-bulletin .news-header>a{font-size:12px}
 .gt-bulletin .tiles{gap:8px}
 .gt-bulletin .tiles>a{padding:4px;border-radius:8px}
 .gt-bulletin .tiles .headline{font-size:clamp(11px,2.8vw,13px);line-height:1.4;margin:5px 0 4px}
 .gt-bulletin .tiles .news-summary{display:none}
 .gt-bulletin .tiles time{font-size:10px}
 .gt-bulletin .tiles .news-cta{font-size:10px;padding:2px 4px}
 .gt-bulletin .types{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));width:100%;gap:4px}
 .gt-bulletin .types button{min-width:0;padding:3px 2px;font-size:11px;gap:3px;white-space:nowrap}
 .gt-bulletin .types i{width:6px;height:6px;flex:none}
 .gt-bulletin .views button{width:44px;padding:4px}
 .gt-bulletin .views span{display:none}
 .gt-bulletin .news-tag,.gt-bulletin .dan-level{font-size:9px;padding:1px 3px}
 .gt-bulletin .dan-congrats{font-size:10px}
 .gt-bulletin .lines>a{grid-template-columns:64px minmax(0,1fr) 12px;gap:2px 9px;padding:8px}
 .gt-bulletin .lines .thumb{grid-row:1/3}
 .gt-bulletin .lines .headline{font-size:14px;align-self:end}
 .gt-bulletin .lines .news-footer{grid-column:2;align-self:start}
 .gt-bulletin .lines b{grid-column:3;grid-row:1/3}
 }
 `}</style>
 <div className="news-header">
 <h2 id="home-news" className="flex items-center gap-2 text-lg font-bold !text-white"><svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#ffdb78" strokeWidth="1.8"><path d="M3 9h5l12-5v16L8 15H3zM8 9v6M5 15l2 6h3l-2-6"/></svg>ประกาศข่าว</h2>
 <Link href="/news" className="text-sm !text-white">ดูข่าวทั้งหมด →</Link></div>
 <div className="controls">
 <div className="grouping types" role="group" aria-label="ประเภทข่าว">{(Object.keys(colors) as Category[]).map(c=><button key={c} aria-pressed={category===c} onClick={()=>{setCategory(c);expand(false)}}>{c!=="ทั้งหมด"&&<i className="size-2 rounded-full" style={{background:colors[c]}}/>}{c}</button>)}</div>
 <div className="grouping">
 <select aria-label="เดือนข่าว" value={month} onChange={e=>{setMonth(e.target.value);expand(false)}}><option value="">ทุกเดือน</option>{months.map((m,i)=><option key={m} value={String(i+1).padStart(2,"0")}>{m}</option>)}</select>
 <select aria-label="ปีข่าว" value={year} onChange={e=>{setYear(e.target.value);expand(false)}}><option value="">ทุกปี</option>{years.map(y=><option value={y} key={y}>ปี {Number(y)+543}</option>)}</select></div>
 <div className="grouping views ml-auto" role="group" aria-label="มุมมองข่าว">{["การ์ด","ลิสต์"].map((v,i)=><button key={v} aria-label={v} title={v} aria-pressed={list===Boolean(i)} onClick={()=>choose(Boolean(i))}><svg width="18" height="18" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d={i?"M2 3h3v3H2zM7 3h11v3H7zM2 9h3v3H2zM7 9h11v3H7zM2 15h3v3H2zM7 15h11v3H7z":"M2 2h7v7H2zM11 2h7v7h-7zM2 11h7v7H2zM11 11h7v7h-7z"}/></svg><span>{v}</span></button>)}</div></div>
 <div className={(list?"lines":"tiles")+(expanded?"":" collapsed")}>
 {(expanded?rows:rows.slice(0,pageSize)).map((n,i)=><Link prefetch={false} key={n.href+n.date+i} href={n.href} title={n.title} className={(n.feature||n.href==="/elo-rating")?"elo-feature":n.label==="ดั้งใหม่"?"dan-feature":undefined}>
 <span onClick={!list&&n.label==="ดั้งใหม่"&&n.image?e=>{e.preventDefault();e.stopPropagation();setPhoto({src:n.image!,title:n.title})}:undefined} className={n.label!=="ดั้งใหม่" && n.image && !n.image.startsWith("/posters/stock/")?"thumb full-poster":"thumb"}>
 <img src={n.image||"/event-hero-wide.webp"} alt="" loading="lazy" className={n.label==="ดั้งใหม่"?"face":n.image?.startsWith("/posters/stock/")?"stock-news":""} onError={e=>{if(!e.currentTarget.src.endsWith("/event-hero-wide.webp"))e.currentTarget.src="/event-hero-wide.webp"}}/>{n.image?.startsWith("/posters/stock/")?<span className="cover-title" aria-hidden="true">{n.title}</span>:n.label!=="ดั้งใหม่"&&<><span className="poster-band" aria-hidden="true">GO TOURNAMENT</span><span className="poster-band bottom" aria-hidden="true">{n.label==="ผลแข่งขัน"?"ผลการแข่งขัน":n.label}</span></>}
 {!list&&n.label==="ดั้งใหม่"?<><span className="dan-level">{n.title.split(" · ").at(-1)?.toUpperCase()}</span></>:!list&&(n.feature||n.href==="/elo-rating")?<span className="news-tag">● ประกาศ</span>:<i className="signal" style={{color:colors[n.label]}}/>}<span className="sr-only">{n.label}</span></span>
 <span className="headline">{n.pinned&&"📌 "}{!list&&n.label==="ดั้งใหม่"?n.title.split(" · ")[0]:n.title}</span>{!list&&n.label==="ดั้งใหม่"&&<span className="dan-congrats">ขอแสดงความยินดี</span>}{!list&&(n.feature||n.href==="/elo-rating")&&<span className="news-summary">{n.description||"ระบบคะแนนที่ช่วยให้เห็นพัฒนาการและระดับฝีมืออย่างชัดเจน"}</span>}<span className="news-footer"><time dateTime={n.date}>{fmt.format(new Date(n.date))}</time>{!list&&(n.feature||n.href==="/elo-rating")&&<span className="news-cta">ดูเพิ่มเติม →</span>}</span>{list&&<b aria-hidden="true">›</b>}</Link>)}</div>
 {!rows.length&&<p role="status" className="p-4 text-center">ไม่พบข่าวตามตัวกรองที่เลือก</p>}
 {rows.length>pageSize&&<div className="text-center pb-3"><button aria-expanded={expanded} onClick={()=>expand(!expanded)}>{expanded?"แสดงน้อยลง ↑":"ดูข่าวเพิ่มเติม ↓"}</button></div>}
 {photo&&<div role="dialog" aria-modal="true" aria-label={photo.title} onClick={()=>setPhoto(null)} style={{position:"fixed",inset:0,zIndex:9999,background:"#000c",display:"flex",alignItems:"center",justifyContent:"center",padding:16}}><div onClick={e=>e.stopPropagation()} style={{position:"relative",maxWidth:"92vw",maxHeight:"90vh",background:"white",borderRadius:12,padding:8,textAlign:"center"}}><button autoFocus aria-label="ปิดรูป" onClick={()=>setPhoto(null)} style={{position:"absolute",right:8,top:8,zIndex:1}}>✕</button><img src={photo.src} alt={photo.title} style={{maxWidth:"100%",maxHeight:"76vh",objectFit:"contain",margin:"auto"}}/><p style={{padding:8}}>{photo.title}</p></div></div>}
 </section>
}
