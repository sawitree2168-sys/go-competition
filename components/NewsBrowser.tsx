"use client";
/* eslint-disable @next/next/no-img-element -- existing event posters */
import {useEffect,useState,type CSSProperties} from 'react';
import Link from 'next/link';
import MenuIcon,{type MenuIconName} from './MenuIcon';
import type {Story} from '@/lib/site-news';
import {groupNewsEvents} from '@/lib/news-events.mjs';
import {eventCover} from '@/lib/event-organizers';
import {thaiDate} from '@/lib/division-display';
import {AlbumGrid} from './AlbumCard';
import type {Album} from '@/lib/photo-albums-shared';
import {eventEditionKey} from '@/lib/tournament-posters';
const PAGE=12, VIEW_KEY='gt.news.view';
export default function NewsBrowser({stories,albums=[]}:{stories:Story[];albums?:Album[]}){
 const albumOf=new Map(albums.map(a=>[eventEditionKey(a.title,a.event_date),a]));
 const [q,setQ]=useState(''),[kind,setKind]=useState('all'),[list,setList]=useState(false),[shown,setShown]=useState(PAGE);
 useEffect(()=>{try{if(localStorage.getItem(VIEW_KEY)==='list')queueMicrotask(()=>setList(true))}catch{}},[]);
 const rows=(groupNewsEvents(stories) as Story[]).filter(s=>(kind==='all'||s.kind===kind)&&`${s.title} ${s.event} ${s.body} ${s.people.map(p=>p.full_name).join(' ')}`.toLowerCase().includes(q.toLowerCase()));
 const kinds:[string,string,MenuIconName][]=[['all','ทั้งหมด','menu'],['results','สรุปผล','results'],['announcement','ประกาศ','news'],...(stories.some(s=>s.kind==='article')?[['article','บทความ','documents'] as [string,string,MenuIconName]]:[]),['registration','รับสมัคร','register'],...(albums.length?[['albums','อัลบั้มภาพ','gallery'] as [string,string,MenuIconName]]:[])];
 const shownAlbums=albums.filter(a=>a.title.toLowerCase().includes(q.toLowerCase()));
 function view(v:boolean){setList(v);setShown(PAGE);try{localStorage.setItem(VIEW_KEY,v?'list':'cards')}catch{}}
 const album=(s:Story)=>s.managed?undefined:albumOf.get(eventEditionKey(s.event,s.date));
 const page=rows.slice(0,shown);
 return <><style>{`
 .gt-news-tools{border:2px solid #8fb4e1;border-radius:16px;overflow:hidden;background:#fff;color:#0b2d66;margin-bottom:18px}
 .gt-news-tools>header{display:flex;align-items:center;justify-content:space-between;gap:10px;min-height:60px;padding:8px 12px 8px 16px;background:#113671;border-bottom:3px solid #e3b23c}
 .gt-news-tools h2{margin:0;color:#fff;font-size:18px;line-height:1.4;font-weight:600}
 .gt-news-tools h2 small{margin-left:8px;color:#ffe27a;font-size:14px;font-weight:500;white-space:nowrap}
 .gt-news-views{display:flex;border:1px solid #ffffff80;border-radius:10px;overflow:hidden;flex:none}
 .gt-news-views button{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-width:44px;min-height:44px;padding:0 12px;background:transparent;color:#fff;font-size:15px;font-weight:600}
 .gt-news-views button[aria-pressed=true]{background:#fff;color:#113671}
 .gt-news-find{position:relative;display:block;margin:14px 14px 12px}
 .gt-news-find svg{position:absolute;left:14px;top:50%;width:20px;height:20px;transform:translateY(-50%);color:#4d6a94;pointer-events:none}
 .gt-news-find input{display:block;width:100%;min-height:48px;padding:8px 14px 8px 44px!important;border:1.5px solid #9ebfe7;border-radius:12px;background:#f7faff;color:#0b2d66;font-size:16px;text-overflow:ellipsis}
 .gt-news-kinds{display:grid;grid-template-columns:repeat(var(--n),minmax(0,1fr));border-top:1px solid #d5e3f4}
 .gt-news-kinds button{position:relative;display:flex;align-items:center;justify-content:center;gap:8px;min-height:54px;padding:6px 4px;background:#fff;color:#3b5680;font-size:15px;line-height:1.35;font-weight:500}
 .gt-news-kinds button+button{border-left:1px solid #e4edf8}
 .gt-news-kinds svg{width:22px;height:22px;flex:none}
 .gt-news-kinds button:hover{background:#f1f7ff}
 .gt-news-kinds button[aria-pressed=true]{background:#fff6d6;color:#0b3a8c;font-weight:700}
 .gt-news-kinds button[aria-pressed=true]::after{content:"";position:absolute;inset:auto 0 0;height:4px;background:#e3b23c}
 .gt-news-tools button:focus-visible,.gt-news-find input:focus-visible{outline:3px solid #db9e16;outline-offset:-3px}
 .gt-news-pin{position:absolute;top:10px;left:10px;background:linear-gradient(#ffe27a,#ffcf32);color:#0b3a8c;border:1px solid #e3b23c;border-radius:999px;padding:2px 10px;font-size:12px;font-weight:700}
 .gt-news-list{display:flex;flex-direction:column;gap:10px}
 .gt-news-list a{display:grid;grid-template-columns:150px 1fr auto;gap:16px;align-items:center;padding:10px;border:1px solid #cbdcf1;border-radius:14px;background:#fff}
 .gt-news-list a:hover{background:#edf6ff;border-color:#79ace8}
 .gt-news-list img{width:150px;aspect-ratio:16/9;object-fit:cover;border-radius:9px;background:#edf4fe}
 .gt-news-list b{color:#0b2f66;font-size:17px;line-height:1.35}
 .gt-news-list small{color:#536580}
 @media(max-width:767px){.gt-news-list a{grid-template-columns:96px 1fr;gap:10px;padding:8px}.gt-news-list img{width:96px}.gt-news-list a>span:last-child{display:none}.gt-news-list b{font-size:15px}.gt-news-views span{display:none}.gt-news-kinds button{flex-direction:column;gap:3px;min-height:66px;font-size:13px;padding:7px 1px 9px}.gt-news-tools h2{font-size:17px}}
 @media(max-width:349px){.gt-news-kinds button{font-size:12px}}
 `}</style>
 <section className="gt-news-tools" aria-label="ค้นหาและเลือกข่าว">
  <header><h2>{kind==='all'?'ข่าวล่าสุด':kinds.find(k=>k[0]===kind)?.[1]}<small role="status">{kind==='albums'?`${shownAlbums.length} อัลบั้ม`:`${rows.length} ข่าว`}</small></h2>
   {kind!=='albums'&&<div className="gt-news-views" role="group" aria-label="มุมมองข่าว">{['การ์ด','ลิสต์'].map((v,i)=><button key={v} type="button" aria-label={v} aria-pressed={list===Boolean(i)} onClick={()=>view(Boolean(i))} title={v}><svg width="18" height="18" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d={i?"M2 3h3v3H2zM7 3h11v3H7zM2 9h3v3H2zM7 9h11v3H7zM2 15h3v3H2zM7 15h11v3H7z":"M2 2h7v7H2zM11 2h7v7h-7zM2 11h7v7H2zM11 11h7v7h-7z"}/></svg><span>{v}</span></button>)}</div>}</header>
  <label className="gt-news-find"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m16.5 16.5 4.5 4.5"/></svg><input type="search" value={q} onChange={e=>{setQ(e.target.value);setShown(PAGE)}} placeholder="ค้นหาข่าว งานแข่ง หรือชื่อนักกีฬา" aria-label="ค้นหาข่าวสาร"/></label>
  <div className="gt-news-kinds" role="group" aria-label="ประเภทข่าว" style={{'--n':kinds.length} as CSSProperties}>{kinds.map(([v,t,icon])=><button key={v} type="button" aria-pressed={kind===v} onClick={()=>{setKind(v);setShown(PAGE)}}><MenuIcon name={icon}/>{t}</button>)}</div>
 </section>
 {kind==='albums'?<AlbumGrid albums={shownAlbums}/>:list
 ?<div className="gt-news-list">{page.map(s=><Link prefetch={false} key={s.id} href={s.href}><img src={s.poster} alt="" loading="lazy"/><span className="flex min-w-0 flex-col gap-1"><b>{s.pinned&&'📌 '}{s.kind==='results'&&!s.managed?s.event:s.title}</b><small>{thaiDate(s.date)||''}{s.managed?'':s.kind==='results'?' · '+s.title:s.event&&s.event!=='GO TOURNAMENT'?' · '+s.event:''}</small></span><span aria-hidden="true">›</span></Link>)}</div>
 :<div className="site-news-grid">{page.map(s=><article key={s.id} className="gt-card site-news-card"><span style={{position:'relative',display:'block'}}><img className="site-news-cover" src={s.poster} alt={s.event||s.title} style={eventCover(s.event)||s.managed?{height:"auto",aspectRatio:"16 / 9",objectFit:s.managed?"cover":"contain",background:'#eaf3ff'}:undefined}/>{s.pinned&&<span className="gt-news-pin">📌 ปักหมุด</span>}</span><div><small>{thaiDate(s.date)||''}</small><h2>{s.title}</h2>{!s.managed&&<strong>{s.event}</strong>}{s.kind==='results'&&!s.managed&&<span className={`w-fit rounded-full px-3 py-1 text-xs font-semibold ${s.complete?'bg-green-100 text-green-800':'bg-amber-100 text-amber-900'}`}>{s.complete?'ตรวจสอบแล้ว • ผลครบตามข้อมูลที่บันทึก':'ตรวจสอบแล้ว • ข้อมูลบางส่วน'}</span>}<p>{s.body}</p><Link className="gt-cta-btn" href={s.href} prefetch={false}>อ่านข่าว</Link>{album(s)&&<a className="gt-outline-btn inline-flex min-h-11 items-center justify-center px-4 font-semibold" href={album(s)!.drive_url} target="_blank" rel="noopener noreferrer">📸 ดูรูปภาพและดาวน์โหลด ↗</a>}</div></article>)}</div>}
 {kind!=='albums'&&rows.length>shown&&<div className="mt-5 text-center"><button className="gt-outline-btn inline-flex min-h-12 items-center px-6 font-semibold" onClick={()=>setShown(n=>n+PAGE)}>ดูเพิ่มเติม ({rows.length-shown} ข่าว) ↓</button></div>}
 {kind!=='albums'&&!rows.length&&<p className="gt-card p-8 text-center">ยังไม่มีข่าวที่ตรงกับคำค้น</p>}<div className="gt-card mt-6 flex flex-wrap items-center justify-between gap-4 p-5"><div><strong className="text-xl">ร่วมเติมประวัติการแข่งขันให้ครบยิ่งขึ้น</strong><p>ส่งภาพได้โดยไม่ต้องล็อกอิน • ตรวจสอบก่อนนำข้อมูลไปใช้</p></div><Link href="/results/submit" className="gt-cta-btn inline-flex min-h-12 items-center px-5">ส่งภาพผลการแข่งขัน</Link></div></>;
}
