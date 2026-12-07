'use client';
/* eslint-disable @next/next/no-img-element -- athlete photo, certificate canvases and QR data URLs */
/**
 * Athlete Portfolio — presentation only. Renders a PortfolioModel (lib/portfolio/model.ts) as A4 pages.
 * No business rules here: replacing this file (new design) does not change what the portfolio contains.
 */
import {useEffect,useState} from 'react';
import QRCode from 'qrcode';
import {drawCertificate,certDivision,type Cert} from '@/app/athletes/[id]/certificate-draw';
import {awardOf} from '@/lib/certificate.mjs';
import {athletePhotoSource} from '@/lib/athlete-photo.mjs';
import {certKey,siteAward,type PortfolioModel,type ModelPage} from '@/lib/portfolio/model';
import {PORTFOLIO_ASSETS,assetUrl} from '@/lib/profile-assets';
import {Cup} from '@/components/athlete-profile/ProfileIcons';
import './portfolio.css';

const thai=(d:string|null|undefined)=>d?new Date(`${d.slice(0,10)}T00:00:00+07:00`).toLocaleDateString('th-TH',{day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Bangkok'}):'—';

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
  {Array.from({length:7},(_,i)=>{const y=80-i*11,x=24-i*1.6;return <ellipse key={i} cx={x-6} cy={y} rx="7" ry="3.2" transform={`rotate(-35 ${x-6} ${y})`}/>;})}
  {Array.from({length:6},(_,i)=>{const y=76-i*11,x=24-i*1.6;return <ellipse key={i} cx={x+5} cy={y-4} rx="6" ry="2.8" transform={`rotate(35 ${x+5} ${y-4})`}/>;})}
</g></svg>;}
function Header({title}:{title:string}){const bg=assetUrl(PORTFOLIO_ASSETS.sectionHeader);return <h2 className="pf-section" style={bg?{backgroundImage:`url(${bg})`}:undefined}>{title}</h2>;}

export type DocumentProps={model:PortfolioModel;certs:Cert[];verifyUrl:string|null;createdAt:string;fingerprint?:string|null;sample?:boolean;
  /** called once QR and certificate images are drawn (the server PDF waits for this) */ onReady?:()=>void};

export default function PortfolioDocument({model:m,certs,verifyUrl,createdAt,fingerprint,sample,onReady}:DocumentProps){
  const [qr,setQr]=useState<string|null>(null);
  const [imgs,setImgs]=useState<Record<string,string>>({});
  const [done,setDone]=useState(false);
  const shown=m.pages.flatMap(p=>p.kind==='certificates'?p.certs:[]);
  const shownKey=shown.map(certKey).join(',');
  useEffect(()=>{if(verifyUrl)void QRCode.toDataURL(verifyUrl,{margin:1,width:420,errorCorrectionLevel:'M',color:{dark:'#102c69',light:'#ffffff'}}).then(setQr);},[verifyUrl]);
  useEffect(()=>{let live=true;(async()=>{for(const c of shown){const cv=document.createElement('canvas');await drawCertificate(cv,c,m.athlete.name,verifyUrl??'',0.6);if(!live)return;const u=cv.toDataURL('image/jpeg',0.92);setImgs(x=>({...x,[certKey(c)]:u}));}if(live)setDone(true);})();return()=>{live=false;};
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[shownKey,m.athlete.name,verifyUrl]);
  useEffect(()=>{if(done&&(qr||!verifyUrl))onReady?.();},[done,qr,verifyUrl,onReady]);
  const total=m.pages.length,cover=assetUrl(PORTFOLIO_ASSETS.cover),inner=assetUrl(PORTFOLIO_ASSETS.inner);
  const r=m.record,about=r.settings.about??{};
  const body=(p:ModelPage)=>{switch(p.kind){
    case 'about':return <><Header title="ข้อมูลนักกีฬา"/>
      <div className="pf-profile"><span className="pf-photo-sm">{m.athlete.photo?<img src={athletePhotoSource(m.athlete.photo)} alt=""/>:null}</span>
        <dl><dt>ชื่อ–นามสกุล</dt><dd>{m.athlete.name}</dd><dt>รหัส GO</dt><dd>{m.athlete.goId??'—'}</dd><dt>สังกัด</dt><dd>{m.athlete.institution??'—'}</dd><dt>ระดับฝีมือ</dt><dd>{m.athlete.level??'ยังไม่ระบุ'}{m.athlete.danNumber?` (เลขดั้ง ${m.athlete.danNumber})`:''}</dd>
        {m.school&&<><dt>สถานศึกษาเป้าหมาย</dt><dd>{m.school}</dd></>}</dl></div>
      <p className="pf-self-note">ข้อมูลส่วนนี้ผู้สมัครกรอกเอง (ไม่ใช่ข้อมูลที่ระบบตรวจสอบ)</p>
      {([['การศึกษา',about.education],['การฝึกซ้อม',about.training],['ผู้ฝึกสอน',about.coach],['เป้าหมาย',about.goals],['ข้อมูลเพิ่มเติม',about.extra]] as const).filter(([,v])=>v).map(([t,v])=><div key={t} className="pf-box"><h3>{t}</h3><p>{v}</p></div>)}</>;
    case 'stats':return <><Header title="สถิติการแข่งขัน"/>
      <div className="pf-stats">{[['เข้าร่วม',`${m.stats.events}`,'รายการ'],['ชนะ',`${m.stats.wins}`,'กระดาน'],['แพ้',`${m.stats.losses}`,'กระดาน'],['อัตราชนะ',m.stats.rate==null?'—':`${m.stats.rate}%`,''],['รางวัล',`${m.stats.awards}`,'รายการ']].map(([t,v,u])=><div key={t}><span>{t}</span><b>{v}</b><small>{u}</small></div>)}</div>
      <div className="pf-level"><div><span>ระดับฝีมือปัจจุบัน</span><b>{m.athlete.level??'ยังไม่ระบุ'}</b></div><div><span>จำนวนกระดานที่บันทึก</span><b>{m.stats.games}</b></div>{m.stats.draws>0&&<div><span>เสมอ</span><b>{m.stats.draws}</b></div>}</div>
      {m.emphasis.development&&<div className="pf-box"><h3>พัฒนาการ</h3><p>{m.growth==null?'ต้องมีอย่างน้อย 2 รายการจึงคำนวณได้':`อัตราชนะจากรายการแรกถึงรายการล่าสุด ${m.growth>0?'+':''}${m.growth}%`}</p></div>}
      {m.emphasis.continuity&&<div className="pf-box"><h3>ความต่อเนื่องในการแข่งขัน</h3><p>{m.perYear.map(y=>`ปี ${y.year+543}: ${y.events} รายการ`).join(' · ')||'—'}</p></div>}
      <p className="pf-note">นับเฉพาะผลที่ตรวจสอบแล้วในระบบ GO TOURNAMENT ทุกปีที่มีข้อมูล · อัตราชนะ = ชนะ ÷ กระดานที่แข่งจริง (ไม่รวมบาย)</p></>;
    case 'highlights':return <><Header title={`ผลงานเด่น${p.parts>1?` (${p.part}/${p.parts})`:''}`}/>
      {p.awards.length?<ul className="pf-awards">{p.awards.map(a=><li key={a.key}><span className="pf-cup"><Cup tone={a.tone==='award'?'gold':a.tone} className="h-full w-full"/></span><div><b>{a.place}</b><span>{a.title}</span><small>{thai(a.date)} · {a.source==='certificate'?'ใบประกาศจากระบบ':'ผลอันดับจากข้อมูลการแข่งขัน'}</small></div></li>)}</ul>:<p className="pf-empty">ยังไม่มีรางวัลที่บันทึกในระบบ</p>}</>;
    case 'history':return <><Header title={`ประวัติการแข่งขัน${p.parts>1?` (${p.part}/${p.parts})`:''}`}/>
      {p.rows.length?<table className="pf-table"><thead><tr><th>วันที่</th><th>รายการ</th><th>รุ่น</th><th>ชนะ–แพ้</th><th>อันดับ / รางวัล</th></tr></thead>
      <tbody>{p.rows.map(e=><tr key={`${e.event_id}|${e.division}`}><td>{thai(e.date)}</td><td>{e.title}</td><td>{e.division}</td><td>{e.wins}–{e.losses}{e.draws?`–${e.draws}`:''}</td><td>{siteAward(e,certs)}</td></tr>)}</tbody></table>:<p className="pf-empty">ยังไม่มีผลที่ตรวจสอบแล้ว</p>}</>;
    case 'photos':return <><Header title="ภาพกิจกรรม"/><div className="pf-photos">{p.photos.map((x,i)=><figure key={i}><img src={x.src} alt=""/>{x.caption&&<figcaption>{x.caption}</figcaption>}</figure>)}</div><p className="pf-note">ภาพที่เจ้าของบัญชีเลือกและอนุญาตให้ใช้</p></>;
    case 'certificates':return <><Header title="ใบประกาศนียบัตร"/><div className="pf-certs">{p.certs.map(c=><figure key={certKey(c)}>{imgs[certKey(c)]?<img src={imgs[certKey(c)]} alt={`ใบประกาศ ${c.title}`}/>:<div className="pf-cert-wait">กำลังเตรียมภาพใบประกาศ…</div>}<figcaption>{c.title} · {certDivision(c)} · {awardOf(c).type}{c.number?` · เลขที่ ${c.number}`:''}</figcaption></figure>)}</div></>;
    case 'verify':return <><Header title="ตรวจสอบผลงาน"/>
      <div className="pf-verify">{qr?<img src={qr} alt="QR ตรวจสอบผลงาน"/>:<div className="pf-qr-wait">{verifyUrl?'กำลังสร้าง QR…':'เปิดลิงก์ตรวจสอบเพื่อพิมพ์ QR'}</div>}
        <div><p>สแกนเพื่อดูผลการแข่งขันที่ระบบตรวจสอบแล้ว ซึ่งเจ้าของเอกสารอนุญาตให้เผยแพร่</p>{verifyUrl&&<p className="pf-url">{verifyUrl}</p>}<p>รหัสตรวจสอบเอกสาร: {fingerprint?fingerprint.slice(0,12):'—'}</p></div></div>
      <p className="pf-note">เอกสารนี้สร้างจากข้อมูลในระบบ GO TOURNAMENT ณ วันที่สร้าง ข้อมูลส่วนที่ผู้สมัครกรอกเองระบุไว้ชัดเจน · ไม่ใช่การรับรองจากสถานศึกษา และไม่รับประกันสิทธิ์โควตา ทุน หรือส่วนลด · เกณฑ์รับสมัครขึ้นกับแต่ละสถานศึกษา · เจ้าของเอกสารยกเลิกลิงก์ได้ทุกเมื่อ</p></>;
    default:return null;}};
  return <div className="pf-doc">
    {sample&&<p className="pf-sample-banner" data-print-hide="true">ตัวอย่างเอกสาร · ข้อมูลการแข่งขันจริงจากระบบ · ข้อความส่วนที่ผู้สมัครกรอกเป็นข้อความตัวอย่าง</p>}
    {m.pages.map((p,i)=>p.kind==='cover'
      ?<section key={i} className="pf-page pf-cover" style={cover?{backgroundImage:`url(${cover})`}:undefined}>{!cover&&<CoverArt/>}
        <div className="pf-cover-top"><b>GO TOURNAMENT</b><h1>Athlete Portfolio</h1><p>แฟ้มสะสมผลงานนักกีฬา หมากล้อม (GO)</p></div>
        <div className="pf-cover-photo"><Laurel side="l"/><span className="pf-frame">{m.athlete.photo?<img src={athletePhotoSource(m.athlete.photo)} alt=""/>:<span className="pf-noimg">GO</span>}</span><Laurel side="r"/></div>
        <div className="pf-name">{m.athlete.name}</div>
        <p className="pf-cover-meta">ระดับฝีมือ : <b>{m.athlete.level??'ยังไม่ระบุ'}</b>{m.athlete.institution&&<><br/>สังกัด : {m.athlete.institution}</>}</p>
        <div className="pf-cover-purpose"><b>{m.coverLine}</b>{m.school&&<span>{m.school}</span>}{m.academicYear&&<span>ปีการศึกษา {m.academicYear}</span>}</div>
      </section>
      :<section key={i} className="pf-page pf-inner" style={inner?{backgroundImage:`url(${inner})`}:undefined}>{!inner&&<InnerArt/>}
        <div className="pf-body">{body(p)}</div>
        <footer className="pf-footer"><span>GO TOURNAMENT · Athlete Portfolio</span><span>สร้างเมื่อ {thai(createdAt)}{fingerprint?` · ${fingerprint.slice(0,8)}`:''}</span><span>หน้า {i+1}/{total}</span></footer>
      </section>)}
  </div>;
}
