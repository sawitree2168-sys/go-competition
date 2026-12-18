"use client";
/* eslint-disable @next/next/no-img-element -- existing event posters */
import {useEffect,useState} from 'react';
import Link from 'next/link';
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
 const kinds:[string,string][]=[['all','ทั้งหมด'],['results','สรุปผลการแข่งขัน'],['announcement','ประกาศ'],...(stories.some(s=>s.kind==='article')?[['article','บทความ'] as [string,string]]:[]),['registration','รับสมัคร'],...(albums.length?[['albums','📸 อัลบั้มภาพ'] as [string,string]]:[])];
 function view(v:boolean){setList(v);setShown(PAGE);try{localStorage.setItem(VIEW_KEY,v?'list':'cards')}catch{}}
 const album=(s:Story)=>s.managed?undefined:albumOf.get(eventEditionKey(s.event,s.date));
 const page=rows.slice(0,shown);
 return <><style>{`
 .gt-news-views{display:flex;gap:6px;margin-left:auto}
 .gt-news-views button{display:inline-flex;align-items:center;gap:5px;min-height:40px;padding:4px 12px;border:1px solid #c3d4ed;border-radius:10px;background:#fff;color:#163664;font-weight:600}
 .gt-news-views button[aria-pressed=true]{background:#113671;color:#fff;border-color:#113671}
 .gt-news-pin{position:absolute;top:10px;left:10px;background:linear-gradient(#ffe27a,#ffcf32);color:#0b3a8c;border:1px solid #e3b23c;border-radius:999px;padding:2px 10px;font-size:12px;font-weight:700}
 .gt-news-list{display:flex;flex-direction:column;gap:10px}
 .gt-news-list a{display:grid;grid-template-columns:150px 1fr auto;gap:16px;align-items:center;padding:10px;border:1px solid #cbdcf1;border-radius:14px;background:#fff}
 .gt-news-list a:hover{background:#edf6ff;border-color:#79ace8}
 .gt-news-list img{width:150px;aspect-ratio:16/9;object-fit:cover;border-radius:9px;background:#edf4fe}
 .gt-news-list b{color:#0b2f66;font-size:17px;line-height:1.35}
 .gt-news-list small{color:#536580}
 @media(max-width:767px){.gt-news-list a{grid-template-columns:96px 1fr;gap:10px;padding:8px}.gt-news-list img{width:96px}.gt-news-list a>span:last-child{display:none}.gt-news-list b{font-size:15px}.gt-news-views span{display:none}}
 `}</style>
 <div className="gt-card mb-5 space-y-3 p-4"><input className="min-h-12 w-full border px-4" value={q} onChange={e=>{setQ(e.target.value);setShown(PAGE)}} placeholder="ค้นหาข่าว / รายการแข่งขัน / นักกีฬา" aria-label="ค้นหาข่าวสาร"/><div className="flex flex-wrap items-center gap-2"><div className="site-operation-nav">{kinds.map(([v,t])=><button key={v} aria-pressed={kind===v} onClick={()=>{setKind(v);setShown(PAGE)}}>{t}</button>)}</div>{kind!=='albums'&&<div className="gt-news-views" role="group" aria-label="มุมมองข่าว">{['การ์ด','ลิสต์'].map((v,i)=><button key={v} aria-pressed={list===Boolean(i)} onClick={()=>view(Boolean(i))} title={v}><svg width="18" height="18" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d={i?"M2 3h3v3H2zM7 3h11v3H7zM2 9h3v3H2zM7 9h11v3H7zM2 15h3v3H2zM7 15h11v3H7z":"M2 2h7v7H2zM11 2h7v7h-7zM2 11h7v7H2zM11 11h7v7h-7z"}/></svg><span>{v}</span></button>)}</div>}</div></div>
 {kind==='albums'?<AlbumGrid albums={albums.filter(a=>a.title.toLowerCase().includes(q.toLowerCase()))}/>:list
 ?<div className="gt-news-list">{page.map(s=><Link prefetch={false} key={s.id} href={s.href}><img src={s.poster} alt="" loading="lazy"/><span className="flex min-w-0 flex-col gap-1"><b>{s.pinned&&'📌 '}{s.title}</b><small>{thaiDate(s.date)||''}{s.event&&s.event!=='GO TOURNAMENT'?' · '+s.event:''}</small></span><span aria-hidden="true">›</span></Link>)}</div>
 :<div className="site-news-grid">{page.map(s=><article key={s.id} className="gt-card site-news-card"><span style={{position:'relative',display:'block'}}><img className="site-news-cover" src={s.poster} alt={s.event||s.title} style={eventCover(s.event)||s.managed?{height:"auto",aspectRatio:"16 / 9",objectFit:s.managed?"cover":"contain",background:'#eaf3ff'}:undefined}/>{s.pinned&&<span className="gt-news-pin">📌 ปักหมุด</span>}</span><div><small>{thaiDate(s.date)||''}</small><h2>{s.title}</h2>{!s.managed&&<strong>{s.event}</strong>}{s.kind==='results'&&!s.managed&&<span className={`w-fit rounded-full px-3 py-1 text-xs font-semibold ${s.complete?'bg-green-100 text-green-800':'bg-amber-100 text-amber-900'}`}>{s.complete?'ตรวจสอบแล้ว • ผลครบตามข้อมูลที่บันทึก':'ตรวจสอบแล้ว • ข้อมูลบางส่วน'}</span>}<p>{s.body}</p><Link className="gt-cta-btn" href={s.href} prefetch={false}>อ่านข่าว</Link>{album(s)&&<a className="gt-outline-btn inline-flex min-h-11 items-center justify-center px-4 font-semibold" href={album(s)!.drive_url} target="_blank" rel="noopener noreferrer">📸 ดูรูปภาพและดาวน์โหลด ↗</a>}</div></article>)}</div>}
 {kind!=='albums'&&rows.length>shown&&<div className="mt-5 text-center"><button className="gt-outline-btn inline-flex min-h-12 items-center px-6 font-semibold" onClick={()=>setShown(n=>n+PAGE)}>ดูเพิ่มเติม ({rows.length-shown} ข่าว) ↓</button></div>}
 {kind!=='albums'&&!rows.length&&<p className="gt-card p-8 text-center">ยังไม่มีข่าวที่ตรงกับคำค้น</p>}<div className="gt-card mt-6 flex flex-wrap items-center justify-between gap-4 p-5"><div><strong className="text-xl">ร่วมเติมประวัติการแข่งขันให้ครบยิ่งขึ้น</strong><p>ส่งภาพได้โดยไม่ต้องล็อกอิน • ตรวจสอบก่อนนำข้อมูลไปใช้</p></div><Link href="/results/submit" className="gt-cta-btn inline-flex min-h-12 items-center px-5">ส่งภาพผลการแข่งขัน</Link></div></>;
}
