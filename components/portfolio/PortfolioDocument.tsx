'use client';
/* eslint-disable @next/next/no-img-element -- athlete photo, certificate canvases and QR data URLs */
import {useEffect,useMemo,useState} from 'react';
import QRCode from 'qrcode';
import {drawCertificate,certDivision,type Cert} from '@/app/athletes/[id]/certificate-draw';
import {awardOf} from '@/lib/certificate.mjs';
import {athletePhotoSource} from '@/lib/athlete-photo.mjs';
import type {Event} from '@/components/HistoryProfileMobile';
import {PORTFOLIO_ASSETS,assetUrl} from '@/lib/profile-assets';
import {Cup} from '@/components/athlete-profile/ProfileIcons';
import './portfolio.css';

export type Purpose='sports_quota'|'admission'|'scholarship'|'tuition_discount'|'school_representative'|'personal';
export type EduLevel='kindergarten'|'primary'|'lower_secondary'|'upper_secondary'|'vocational_cert'|'vocational_diploma'|'bachelor'|'master'|'doctorate'|'other';
export const PURPOSE_TEXT:Record<Purpose,string>={sports_quota:'ประกอบการสมัครเรียนต่อด้วยโควตานักกีฬา',admission:'ประกอบการสมัครเรียนต่อ',scholarship:'ประกอบการขอทุนการศึกษา',tuition_discount:'ประกอบการขอส่วนลดค่าเล่าเรียน',school_representative:'ประกอบการสมัครเป็นตัวแทนสถานศึกษา',personal:'แฟ้มสะสมผลงานส่วนตัว'};
export const LEVEL_TEXT:Record<EduLevel,string>={kindergarten:'ระดับอนุบาล',primary:'ระดับประถมศึกษา',lower_secondary:'ระดับมัธยมศึกษาตอนต้น',upper_secondary:'ระดับมัธยมศึกษาตอนปลาย',vocational_cert:'ระดับประกาศนียบัตรวิชาชีพ (ปวช.)',vocational_diploma:'ระดับประกาศนียบัตรวิชาชีพชั้นสูง (ปวส.)',bachelor:'ระดับปริญญาตรี',master:'ระดับปริญญาโท',doctorate:'ระดับปริญญาเอก',other:'ระดับอื่น ๆ'};

export type PortfolioSelf={purpose:Purpose;edu_level?:EduLevel|null;target_grade?:string|null;academic_year?:string|null;school_name?:string|null;faculty?:string|null;program?:string|null;
  about?:{education?:string;training?:string;coach?:string;goals?:string;extra?:string};photos?:{src:string;caption?:string}[];certificates?:string[]};
export type Award={key:string;title:string;place:string;tone:'gold'|'silver'|'bronze'|'award';date:string|null;source:'certificate'|'history'};
export type PortfolioData={
  athlete:{name:string;goId:string|null;photo:string|null;institution:string|null;level:string|null;danNumber?:number|null;ranking?:{rank:number}|null};
  stats:{events:number;games:number;wins:number;losses:number;draws:number};
  events:Event[];awards:Award[];certs:Cert[];growth:number|null;levelPath:string[];
  self:PortfolioSelf;verifyUrl:string|null;createdAt:string;fingerprint?:string|null;sample?:boolean;
};

const thai=(d:string|null|undefined)=>d?new Date(`${d.slice(0,10)}T00:00:00+07:00`).toLocaleDateString('th-TH',{day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Bangkok'}):'—';
const ROWS_PER_PAGE=16;
const chunk=<T,>(a:T[],n:number)=>a.length?Array.from({length:Math.ceil(a.length/n)},(_,i)=>a.slice(i*n,i*n+n)):[];
const certKey=(c:Cert)=>`${c.tournament_id}|${c.division_id}`;
/** importance: certificate awards first by place, then imported placings by place, newest first */
const rankAward=(a:Award)=>(a.tone==='gold'?1:a.tone==='silver'?2:a.tone==='bronze'?3:Number(/\d+/.exec(a.place)?.[0]??9)+1)*10+(a.source==='certificate'?0:5);

/* ---------- vector decoration (print sharp at any size) ---------- */
function CoverArt(){return <svg className="pf-art" viewBox="0 0 210 297" preserveAspectRatio="none" aria-hidden="true">
  <defs><radialGradient id="pf-cg" cx="50%" cy="35%" r="75%"><stop offset="0" stopColor="#3f86e8"/><stop offset=".55" stopColor="#0754b8"/><stop offset="1" stopColor="#0b2558"/></radialGradient>
  <linearGradient id="pf-gold" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#b88a1f"/><stop offset=".5" stopColor="#ffe08a"/><stop offset="1" stopColor="#c99a1d"/></linearGradient>
  <linearGradient id="pf-board" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#f3d79b"/><stop offset="1" stopColor="#c9963f"/></linearGradient></defs>
  <rect width="210" height="297" fill="url(#pf-cg)"/>
  <path d="M-10 40 C 60 10 120 0 230 18 L230 30 C 120 14 60 24 -10 54Z" fill="url(#pf-gold)" opacity=".9"/>
  <path d="M-10 58 C 70 30 140 22 230 34 L230 38 C 140 28 70 38 -10 64Z" fill="#fff" opacity=".25"/>
  <path d="M120 297 L210 230 L210 297Z" fill="url(#pf-board)"/>
  {Array.from({length:7},(_,i)=><line key={i} x1={130+i*12} y1={297} x2={210} y2={234+i*9} stroke="#8a6420" strokeWidth=".35" opacity=".6"/>)}
  <path d="M-10 262 C 60 236 140 236 230 214 L230 222 C 140 246 60 248 -10 274Z" fill="url(#pf-gold)"/>
  <circle cx="170" cy="268" r="7" fill="#111"/><circle cx="183" cy="275" r="7" fill="#f5f5f5" stroke="#bbb" strokeWidth=".4"/><circle cx="160" cy="280" r="6.5" fill="#f5f5f5" stroke="#bbb" strokeWidth=".4"/><circle cx="193" cy="260" r="6.5" fill="#111"/>
</svg>;}
function InnerArt(){return <svg className="pf-art" viewBox="0 0 210 297" preserveAspectRatio="none" aria-hidden="true">
  <defs><linearGradient id="pf-ig" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#b88a1f"/><stop offset=".5" stopColor="#ffe08a"/><stop offset="1" stopColor="#c99a1d"/></linearGradient></defs>
  <rect width="210" height="297" fill="#fff"/>
  <path d="M0 0 L58 0 C 38 8 18 18 0 34Z" fill="#0754b8"/><path d="M0 34 C 18 18 38 8 58 0 L66 0 C 42 10 20 22 0 40Z" fill="url(#pf-ig)"/>
  <rect x="7" y="7" width="196" height="283" fill="none" stroke="#efbf35" strokeWidth=".6"/>
  <path d="M210 297 L150 297 C 175 288 195 276 210 260Z" fill="#0754b8"/><path d="M210 260 C 195 276 175 288 150 297 L142 297 C 168 286 192 272 210 254Z" fill="url(#pf-ig)"/>
</svg>;}
function Laurel({side}:{side:'l'|'r'}){return <svg viewBox="0 0 40 90" className={`pf-laurel pf-laurel-${side}`} aria-hidden="true"><g fill="#efbf35" stroke="#b88a1f" strokeWidth=".6">
  <path d="M30 88 C 10 70 6 40 18 6" fill="none" strokeWidth="2"/>
  {Array.from({length:7},(_,i)=>{const y=80-i*11;const x=24-i*1.6;return <ellipse key={i} cx={x-6} cy={y} rx="7" ry="3.2" transform={`rotate(-35 ${x-6} ${y})`}/>;})}
  {Array.from({length:6},(_,i)=>{const y=76-i*11;const x=24-i*1.6;return <ellipse key={i} cx={x+5} cy={y-4} rx="6" ry="2.8" transform={`rotate(35 ${x+5} ${y-4})`}/>;})}
</g></svg>;}

function Header({title}:{title:string}){const bg=assetUrl(PORTFOLIO_ASSETS.sectionHeader);return <h2 className="pf-section" style={bg?{backgroundImage:`url(${bg})`}:undefined}>{title}</h2>;}
function Page({n,total,created,children,fp}:{n:number;total:number;created:string;children:React.ReactNode;fp?:string|null}){
  const inner=assetUrl(PORTFOLIO_ASSETS.inner);
  return <section className="pf-page pf-inner" style={inner?{backgroundImage:`url(${inner})`}:undefined}>{!inner&&<InnerArt/>}
    <div className="pf-body">{children}</div>
    <footer className="pf-footer"><span>GO TOURNAMENT · Athlete Portfolio</span><span>สร้างเมื่อ {thai(created)}{fp?` · ${fp.slice(0,8)}`:''}</span><span>หน้า {n}/{total}</span></footer>
  </section>;
}

/** A4 portfolio (210×297 mm). Real text (searchable), vector decoration, one table row / certificate never split across pages. */
export default function PortfolioDocument({d}:{d:PortfolioData}){
  const s=d.self;
  const [qr,setQr]=useState<string|null>(null);
  const [certImgs,setCertImgs]=useState<Record<string,string>>({});
  const chosen=useMemo(()=>d.certs.filter(c=>awardOf(c).ready&&(!s.certificates||s.certificates.includes(certKey(c)))),[d.certs,s.certificates]);
  useEffect(()=>{if(d.verifyUrl)void QRCode.toDataURL(d.verifyUrl,{margin:1,width:420,errorCorrectionLevel:'M',color:{dark:'#102c69',light:'#ffffff'}}).then(setQr);},[d.verifyUrl]);
  useEffect(()=>{let live=true;(async()=>{for(const c of chosen){const cv=document.createElement('canvas');await drawCertificate(cv,c,d.athlete.name,d.verifyUrl??'',0.6);if(!live)return;const u=cv.toDataURL('image/jpeg',0.92);setCertImgs(m=>({...m,[certKey(c)]:u}));}})();return()=>{live=false;};},[chosen,d.athlete.name,d.verifyUrl]);

  const level=s.edu_level??null;
  const highlightsFirst=level==='vocational_cert'||level==='vocational_diploma'||level==='bachelor'||level==='master'||level==='doctorate';
  const awards=[...d.awards].sort((a,b)=>rankAward(a)-rankAward(b)||String(b.date??'').localeCompare(String(a.date??'')));
  const rate=d.stats.games?Math.round(d.stats.wins/d.stats.games*1000)/10:null;
  const histPages=chunk(d.events,ROWS_PER_PAGE);
  // this site's events: the confirmed certificate gives the place / medal (imported events use their placings)
  const siteAward=(e:Event)=>{const c=d.certs.find(x=>x.title===e.title&&(x.division===e.division||certDivision(x).includes(e.division)));const a=c?awardOf(c):null;return a?.ready&&a.template==='award'?a.award:'—';};
  const certPages=chunk(chosen,2);
  const photos=(s.photos??[]).slice(0,6);
  const coverLine=[PURPOSE_TEXT[s.purpose],s.target_grade?`${level?LEVEL_TEXT[level]+' ':''}${s.target_grade}`:level?LEVEL_TEXT[level]:null].filter(Boolean).join(' ');

  const pages:React.ReactNode[]=[];
  const about=s.about??{};
  pages.push(<div key="about"><Header title="ข้อมูลนักกีฬา"/>
    <div className="pf-profile"><span className="pf-photo-sm">{d.athlete.photo?<img src={athletePhotoSource(d.athlete.photo)} alt=""/>:null}</span>
      <dl><dt>ชื่อ–นามสกุล</dt><dd>{d.athlete.name}</dd><dt>รหัส GO</dt><dd>{d.athlete.goId??'—'}</dd><dt>สังกัด</dt><dd>{d.athlete.institution??'—'}</dd><dt>ระดับฝีมือ</dt><dd>{d.athlete.level??'ยังไม่ระบุ'}{d.athlete.danNumber?` (เลขดั้ง ${d.athlete.danNumber})`:''}</dd>
      {s.school_name&&<><dt>สถานศึกษาเป้าหมาย</dt><dd>{s.school_name}{s.faculty?` · ${s.faculty}`:''}{s.program?` · ${s.program}`:''}</dd></>}</dl></div>
    <p className="pf-self-note">ข้อมูลส่วนนี้ผู้สมัครกรอกเอง (ไม่ใช่ข้อมูลที่ระบบตรวจสอบ)</p>
    {([['การศึกษา',about.education],['การฝึกซ้อม',about.training],['ผู้ฝึกสอน',about.coach],['เป้าหมาย',about.goals],['ข้อมูลเพิ่มเติม',about.extra]] as const).map(([t,v])=><div key={t} className="pf-box"><h3>{t}</h3><p>{v||'—'}</p></div>)}
  </div>);
  const statsPage=<div key="stats"><Header title="สถิติการแข่งขัน"/>
    <div className="pf-stats">{[['เข้าร่วม',`${d.stats.events}`,'รายการ'],['ชนะ',`${d.stats.wins}`,'กระดาน'],['แพ้',`${d.stats.losses}`,'กระดาน'],['อัตราชนะ',rate==null?'—':`${rate}%`,''],['รางวัล',`${d.awards.length}`,'รายการ']].map(([t,v,u])=><div key={t}><span>{t}</span><b>{v}</b><small>{u}</small></div>)}</div>
    <div className="pf-level"><div><span>ระดับฝีมือปัจจุบัน</span><b>{d.athlete.level??'ยังไม่ระบุ'}</b></div>{d.athlete.ranking&&<div><span>อันดับประเทศ</span><b>#{d.athlete.ranking.rank}</b></div>}<div><span>จำนวนกระดานที่บันทึก</span><b>{d.stats.games}</b></div></div>
    {(level==='primary'||level==='kindergarten'||level==='lower_secondary')&&<div className="pf-box"><h3>พัฒนาการ</h3><p>{d.growth==null?'ต้องมีอย่างน้อย 2 รายการจึงคำนวณได้':`อัตราชนะจากรายการแรกถึงรายการล่าสุด ${d.growth>0?'+':''}${d.growth}%`}{d.levelPath.length>1?` · ระดับระหว่างปี ${d.levelPath.join(' → ')}`:''}</p></div>}
    {(level==='lower_secondary'||level==='upper_secondary')&&<div className="pf-box"><h3>ความต่อเนื่องในการแข่งขัน</h3><p>{Object.entries(d.events.reduce<Record<string,number>>((m,e)=>{const y=String((e.date??'').slice(0,4)||e.year);m[y]=(m[y]??0)+1;return m;},{})).sort().map(([y,n])=>`ปี ${Number(y)+543}: ${n} รายการ`).join(' · ')||'—'}</p></div>}
    <p className="pf-note">นับเฉพาะผลที่ตรวจสอบแล้วในระบบ GO TOURNAMENT ทุกปีที่มีข้อมูล · อัตราชนะ = ชนะ ÷ กระดานที่แข่งจริง (ไม่รวมบาย)</p>
  </div>;
  const highlightPage=<div key="hl"><Header title="ผลงานเด่น"/>
    {awards.length?<ul className="pf-awards">{awards.slice(0,12).map(a=><li key={a.key}><span className="pf-cup">{a.tone==='award'?<Cup tone="gold" className="h-full w-full"/>:<Cup tone={a.tone} className="h-full w-full"/>}</span><div><b>{a.place}</b><span>{a.title}</span><small>{thai(a.date)} · {a.source==='certificate'?'ใบประกาศจากระบบ':'ผลอันดับจากข้อมูลการแข่งขัน'}</small></div></li>)}</ul>
      :<p className="pf-empty">ยังไม่มีรางวัลที่บันทึกในระบบ</p>}
  </div>;
  if(highlightsFirst){pages.push(highlightPage,statsPage);}else{pages.push(statsPage,highlightPage);}
  histPages.forEach((rows,i)=>pages.push(<div key={`h${i}`}><Header title={`ประวัติการแข่งขัน${histPages.length>1?` (${i+1}/${histPages.length})`:''}`}/>
    <table className="pf-table"><thead><tr><th>วันที่</th><th>รายการ</th><th>รุ่น</th><th>ชนะ–แพ้</th><th>อันดับ / รางวัล</th></tr></thead>
    <tbody>{rows.map(e=><tr key={`${e.id}|${e.division}`}><td>{thai(e.date)}</td><td>{e.title}</td><td>{e.division}</td><td>{e.wins}–{e.losses}</td><td>{e.placing?`${e.placing.place}/${e.placing.players}`:siteAward(e)}</td></tr>)}</tbody></table></div>));
  if(!histPages.length)pages.push(<div key="h0"><Header title="ประวัติการแข่งขัน"/><p className="pf-empty">ยังไม่มีผลที่ตรวจสอบแล้ว</p></div>);
  if(photos.length)pages.push(<div key="ph"><Header title="ภาพกิจกรรม"/><div className="pf-photos">{photos.map((p,i)=><figure key={i}><img src={p.src} alt=""/>{p.caption&&<figcaption>{p.caption}</figcaption>}</figure>)}</div><p className="pf-note">ภาพที่เจ้าของบัญชีเลือกและอนุญาตให้ใช้</p></div>);
  certPages.forEach((cs,i)=>pages.push(<div key={`c${i}`}><Header title="ใบประกาศนียบัตร"/><div className="pf-certs">{cs.map(c=><figure key={certKey(c)}>{certImgs[certKey(c)]?<img src={certImgs[certKey(c)]} alt={`ใบประกาศ ${c.title}`}/>:<div className="pf-cert-wait">กำลังเตรียมภาพใบประกาศ…</div>}<figcaption>{c.title} · {certDivision(c)} · {awardOf(c).type}{c.number?` · เลขที่ ${c.number}`:''}</figcaption></figure>)}</div></div>));
  pages.push(<div key="qr"><Header title="ตรวจสอบผลงาน"/>
    <div className="pf-verify">{qr?<img src={qr} alt="QR ตรวจสอบผลงาน"/>:<div className="pf-qr-wait">{d.verifyUrl?'กำลังสร้าง QR…':'QR จะสร้างเมื่อเปิดลิงก์ตรวจสอบ'}</div>}
      <div><p>สแกนเพื่อดูผลการแข่งขันที่ระบบตรวจสอบแล้ว ซึ่งเจ้าของเอกสารอนุญาตให้เผยแพร่</p>{d.verifyUrl&&<p className="pf-url">{d.verifyUrl}</p>}<p>รหัสตรวจสอบเอกสาร: {d.fingerprint?d.fingerprint.slice(0,12):'—'}</p></div></div>
    <p className="pf-note">เอกสารนี้สร้างจากข้อมูลในระบบ GO TOURNAMENT ณ วันที่สร้าง ข้อมูลส่วนที่ผู้สมัครกรอกเองระบุไว้ชัดเจน · ไม่ใช่การรับรองจากสถานศึกษา และไม่รับประกันสิทธิ์โควตา ทุน หรือส่วนลด · เกณฑ์รับสมัครขึ้นกับแต่ละสถานศึกษา · เจ้าของเอกสารยกเลิกลิงก์ได้ทุกเมื่อ</p>
  </div>);

  const total=pages.length+1;
  const cover=assetUrl(PORTFOLIO_ASSETS.cover);
  return <div className="pf-doc">
    {d.sample&&<p className="pf-sample-banner" data-print-hide="true">ตัวอย่างเอกสาร · ข้อมูลการแข่งขันจริงจากระบบ · ข้อความส่วนที่ผู้สมัครกรอกเป็นข้อความตัวอย่าง</p>}
    <section className="pf-page pf-cover" style={cover?{backgroundImage:`url(${cover})`}:undefined}>{!cover&&<CoverArt/>}
      <div className="pf-cover-top"><b>GO TOURNAMENT</b><h1>Athlete Portfolio</h1><p>แฟ้มสะสมผลงานนักกีฬา หมากล้อม (GO)</p></div>
      <div className="pf-cover-photo"><Laurel side="l"/><span className="pf-frame">{d.athlete.photo?<img src={athletePhotoSource(d.athlete.photo)} alt=""/>:<span className="pf-noimg">GO</span>}</span><Laurel side="r"/></div>
      <div className="pf-name">{d.athlete.name}</div>
      <p className="pf-cover-meta">ระดับฝีมือ : <b>{d.athlete.level??'ยังไม่ระบุ'}</b><br/>สังกัด : {d.athlete.institution??'—'}</p>
      <div className="pf-cover-purpose"><b>{coverLine}</b>{s.school_name&&<span>{s.school_name}{s.faculty?` · ${s.faculty}`:''}</span>}{s.academic_year&&<span>ปีการศึกษา {s.academic_year}</span>}</div>
    </section>
    {pages.map((p,i)=><Page key={i} n={i+2} total={total} created={d.createdAt} fp={d.fingerprint}>{p}</Page>)}
  </div>;
}
