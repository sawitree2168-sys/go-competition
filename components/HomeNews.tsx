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
 .gt-bulletin .controls,.gt-bulletin .grouping{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
 .gt-bulletin .controls{padding:12px;gap:10px}
 .gt-bulletin button,.gt-bulletin select{display:inline-flex;align-items:center;justify-content:center;gap:5px;min-height:38px;cursor:pointer;border:1px solid #c3d4ed;border-radius:9px;padding:4px 10px;color:#163664;background:white;font-size:14px;font-weight:600}
 .gt-bulletin button:hover,.gt-bulletin select:hover{border-color:#2164be}
 .gt-bulletin button[aria-pressed=true]{background:#113671;color:#fff;border-color:#113671}
 .gt-bulletin .tiles{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;padding:0 12px 12px}
 .gt-bulletin .tiles a{border:1px solid #cbdcf1;padding:7px;border-radius:13px;box-shadow:0 2px 5px #1237640e;display:flex;flex-direction:column;min-width:0}
 .gt-bulletin .thumb{display:block;position:relative;overflow:hidden;border-radius:9px;background:#edf4fe;aspect-ratio:16/9;width:100%}
 .gt-bulletin .thumb img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
 .gt-bulletin .cover-title,.gt-bulletin .poster-band{display:none}
 .gt-bulletin .tiles .cover-title{display:none;position:absolute;inset:0 0 auto;padding:28px 8px 24px;color:#0b3269;background:linear-gradient(#fffffff7,#ffffffdb 70%,transparent);font-size:clamp(15px,1.23vw,19px);font-weight:700;line-height:1.3;text-align:center;text-wrap:balance;overflow-wrap:anywhere}
 .gt-bulletin .tiles .full-poster{background:linear-gradient(135deg,#0a2759,#1459a8);box-shadow:inset 0 0 0 1px #bda05a}
 .gt-bulletin .tiles .poster-band{display:none;position:absolute;inset:0 0 auto;align-items:center;justify-content:center;height:22%;color:#ffdf89;font-weight:600;font-size:13px;letter-spacing:.08em}
 .gt-bulletin .tiles .poster-band.bottom{inset:auto 0 0;color:white;font-size:14px}
 @media(max-width:970px){.gt-bulletin .tiles .poster-band{display:none}.gt-bulletin .tiles .cover-title{padding:17px 2px 5px;font-size:clamp(9px,2.4vw,12px);max-height:76%;overflow:hidden;background:#ffffffe0;display:none;-webkit-box-orient:vertical;-webkit-line-clamp:3}}
 
 .gt-bulletin .thumb img.stock-news{object-fit:cover}
 .gt-bulletin .thumb img.face{object-fit:cover;object-position:center 24%}
 .gt-bulletin .tiles .thumb:has(img.face){aspect-ratio:16/9}
 .gt-bulletin .tiles .full-poster img{object-fit:cover}
 .gt-bulletin .tiles .full-poster img[src*='elo-rating-cover']{object-fit:contain;background:#123d78}
 .gt-bulletin .tiles a:has(img[src*='elo-rating-cover']) .headline{font-weight:800;-webkit-line-clamp:unset}
 .gt-bulletin .signal{position:absolute;top:8px;left:8px;width:12px;height:12px;border-radius:50%;background:currentColor;border:2px solid white;box-shadow:0 0 4px #142b54}
 @media(prefers-reduced-motion:no-preference){.gt-bulletin .signal:after{content:"";position:absolute;inset:-2px;border-radius:50%;background:currentColor;animation:gtNewsPulse 2s infinite ease-out}}
 @keyframes gtNewsPulse{from{transform:scale(1);opacity:.5}to{transform:scale(2.2);opacity:0}}
 .gt-bulletin .headline{font-weight:600;line-height:1.4;overflow-wrap:anywhere;color:#102c5d;font-size:16px}
 .gt-bulletin .tiles .headline{margin:7px 0 3px;display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden}
 .gt-bulletin time{color:#536580;font-size:13px;white-space:nowrap}
 .gt-bulletin .tiles time{margin-top:auto}
 .gt-bulletin .lines a{display:grid;align-items:center;grid-template-columns:86px 1fr auto 16px;gap:14px;padding:9px 16px;border-top:1px solid #d9e6f6}
 .gt-bulletin .lines .thumb{aspect-ratio:5/4}
 .gt-bulletin .lines a:hover,.gt-bulletin .tiles a:hover{background:#edf6ff;border-color:#79ace8}
 @media(max-width:760px){
 .gt-bulletin .tiles{grid-template-columns:repeat(3,minmax(0,1fr));padding:0 5px 7px;gap:5px}
 .gt-bulletin .tiles a{padding:3px;border-radius:8px}
 .gt-bulletin .thumb{border-radius:6px}
 .gt-bulletin .signal{top:5px;left:5px;width:9px;height:9px;border-width:1px}
 .gt-bulletin .tiles .headline{font-size:13px;margin:6px 0 4px}
 .gt-bulletin .tiles time{font-size:clamp(9px,2.7vw,12px)}
 .gt-bulletin .controls{padding:8px 5px;gap:6px}
 .gt-bulletin .grouping{gap:3px}
 .gt-bulletin .types{width:100%}
 .gt-bulletin .types button{flex:auto}
 .gt-bulletin button,.gt-bulletin select{font-size:clamp(11px,3vw,14px);padding:3px;gap:2px;min-height:35px}
 .gt-bulletin .views button{width:36px}
 .gt-bulletin .views span{display:none}
 .gt-bulletin .lines a{grid-template-columns:64px 1fr 12px;gap:2px 9px;padding:8px}
 .gt-bulletin .lines .thumb{grid-row:1/3;aspect-ratio:1}
 .gt-bulletin .lines .headline{font-size:14px;align-self:end}
 .gt-bulletin .lines time{grid-column:2;align-self:start;font-size:12px}
 .gt-bulletin .lines b{grid-column:3;grid-row:1/3}
 }
 .gt-bulletin .tiles .elo-feature{border:2px solid #eab308;box-shadow:0 2px 7px #d6a90030}
 .gt-bulletin .tiles .elo-feature .thumb{aspect-ratio:4/3}
 .gt-bulletin .tiles .elo-feature .headline{font-weight:800;-webkit-line-clamp:unset}
 .gt-bulletin .news-summary{font-size:13px;line-height:1.45;margin:3px 0 8px;color:#334155}
 .gt-bulletin .news-footer{display:flex;align-items:center;justify-content:space-between;gap:5px;flex-wrap:wrap;margin-top:auto}
 .gt-bulletin .news-cta{background:#ffda55;color:#102c5d;border-radius:20px;padding:5px 10px;font-size:13px;font-weight:700}
 .gt-bulletin .news-tag{position:absolute;top:5px;left:5px;background:#7936cd;color:white;border:1px solid white;border-radius:20px;padding:2px 6px;font-size:11px;font-weight:700}
 @media(max-width:760px){.gt-bulletin .news-summary{font-size:11px}.gt-bulletin .news-cta{font-size:10px;padding:3px 5px}.gt-bulletin .lines .news-footer{grid-column:2;align-self:start}.gt-bulletin .news-tag{font-size:9px}}

 .gt-bulletin .tiles .dan-feature{border:1.5px solid #d6ac4c}
 .gt-bulletin .tiles .dan-feature .thumb{aspect-ratio:4/3;background:#eaf2fc}
 .gt-bulletin .tiles .dan-feature .thumb img.face{object-fit:contain;object-position:center}
 .gt-bulletin .dan-tag,.gt-bulletin .dan-level{position:absolute;z-index:1;font-size:12px;font-weight:700;line-height:1.3;padding:3px 7px;border-radius:6px}
 .gt-bulletin .dan-tag{top:5px;left:5px;background:#ffdc72;color:#163664;border:1px solid #c99a30}
 .gt-bulletin .dan-level{bottom:5px;right:5px;background:#12376b;color:#ffdf89}
 .gt-bulletin .tiles .dan-feature .headline{text-align:center}
 .gt-bulletin .dan-congrats{text-align:center;color:#916617;font-size:12px;font-weight:600;margin-bottom:5px}
 @media(max-width:760px){
 .gt-bulletin .tiles{gap:5px;align-items:stretch}
 .gt-bulletin .tiles a{padding:3px;min-height:0}
 .gt-bulletin .tiles .thumb,.gt-bulletin .tiles .elo-feature .thumb,.gt-bulletin .tiles .dan-feature .thumb{aspect-ratio:4/3}
 .gt-bulletin .tiles .headline,.gt-bulletin .tiles .elo-feature .headline,.gt-bulletin .tiles a:has(img[src*='elo-rating-cover']) .headline{font-size:clamp(10px,2.75vw,13px)!important;line-height:1.35;margin:4px 0;display:block;overflow:visible;overflow-wrap:anywhere}
 .gt-bulletin .tiles .news-summary{display:none}
 .gt-bulletin .tiles .news-footer{gap:3px;flex-wrap:wrap;padding-top:3px}
 .gt-bulletin .tiles time{font-size:clamp(9px,2.3vw,11px)!important}
 .gt-bulletin .tiles .news-cta{font-size:9px;padding:2px 4px}
 .gt-bulletin .dan-tag,.gt-bulletin .dan-level{font-size:9px;padding:2px 4px}
 .gt-bulletin .dan-congrats{font-size:9px;margin-bottom:2px}
 }

 .gt-bulletin .tiles .dan-feature .thumb{aspect-ratio:16/9}
 .gt-bulletin .tiles .dan-feature .thumb img.face{object-fit:cover;object-position:center 18%}
 .gt-bulletin .tiles .dan-feature .thumb{cursor:zoom-in}
 .gt-bulletin .tiles .dan-tag,.gt-bulletin .tiles .dan-level{font-size:10px;padding:2px 5px}
 .gt-bulletin .tiles .news-footer{align-items:center}
 @media(max-width:760px){
 .gt-bulletin .tiles .thumb,.gt-bulletin .tiles .elo-feature .thumb,.gt-bulletin .tiles .dan-feature .thumb{aspect-ratio:16/9}
 .gt-bulletin .tiles .headline,.gt-bulletin .tiles .elo-feature .headline,.gt-bulletin .tiles a:has(img[src*='elo-rating-cover']) .headline{font-size:clamp(10px,2.65vw,13px)!important;line-height:1.3;margin:4px 0 2px}
 .gt-bulletin .tiles .dan-feature .headline{font-size:clamp(9px,2.5vw,12px)!important}
 .gt-bulletin .tiles .dan-tag,.gt-bulletin .tiles .dan-level{font-size:8px!important;padding:1px 3px;line-height:1.2}
 .gt-bulletin .tiles .dan-tag{top:3px;left:3px}
 .gt-bulletin .tiles .dan-level{bottom:3px;right:3px}
 .gt-bulletin .tiles .news-footer{flex-wrap:nowrap;gap:2px;padding-top:2px}
 .gt-bulletin .tiles .news-cta{font-size:8px!important;padding:2px 3px;white-space:nowrap}
 .gt-bulletin .tiles .elo-feature .news-footer time{font-size:9px!important}
 .gt-bulletin .tiles .dan-congrats{font-size:9px!important}
 }

 .gt-bulletin .tiles .dan-feature .thumb{aspect-ratio:1/1!important}
 .gt-bulletin .tiles .dan-feature .thumb img.face{object-fit:cover;object-position:center 20%}
 `}</style>
 <div className="flex items-center justify-between gap-2 border-b-2 border-amber-400 bg-gradient-to-r from-blue-800 to-blue-950 px-4 py-2.5">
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
