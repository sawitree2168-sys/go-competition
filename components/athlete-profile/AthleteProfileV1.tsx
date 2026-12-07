'use client';
/* eslint-disable @next/next/no-img-element -- event posters and delivered decorative PNGs */
import {useEffect,useState} from 'react';
import Link from 'next/link';
import AthleteAvatar from '@/components/AthleteAvatar';
import ChooseAcademy from '@/components/ChooseAcademy';
import Certificates from '@/app/athletes/[id]/Certificates';
import {PrizeMoneyCards} from '@/app/account/PrizeMoneyCards';
import MyPrizes from '@/app/account/prizes/MyPrizes';
import MyPayouts from '@/app/account/payouts/MyPayouts';
import MyAcademies from '@/app/account/photo/MyAcademies';
import {awardOf} from '@/lib/certificate.mjs';
import {staffDb} from '@/app/organizer/_lib/staff';
import {DisplayModeToggle,type DisplayMode} from '@/app/institution/_ui/DisplayMode';
import {Words} from '@/app/institution/_ui/RoundCard';
import type {AthleteHistoryProfile} from '@/lib/central-history';
import type {Cert} from '@/app/athletes/[id]/certificate-draw';
import {profileForYear} from '@/lib/profile-merge';
import {HistoryView,LevelView,useProfileData,wallHref,EventCard,type Event} from '@/components/HistoryProfileMobile';
import {PROFILE_ASSETS,assetUrl} from '@/lib/profile-assets';
import {Icon,Cup,TabIcon} from './ProfileIcons';
import './athlete-profile.css';

export type ProfileExtras={athleteId?:string|null;institution?:string|null;
  /** site level (current_rank) when the association directory has none */ rank?:string|null;
  /** institutions linked in the institution system (gt_academy_memberships) */ academies?:{id:string;name:string}[];
  /** award places per imported event (event_id → last place that receives an award); events without a rule use DEFAULT_AWARD_PLACES */ awardRules?:Record<string,number>;certs?:Cert[];ranking?:{rank:number;delta:number|null}|null;posters?:Record<string,string>;
  /** design preview only (never set by real pages): show the owner layout without signing in */ previewOwner?:boolean};
type Tab='overview'|'history'|'certificates'|'money'|'roles';
type Access={athlete?:{id:string;go_id:string}|null;academies?:unknown[];referee?:unknown[];events?:unknown[];organizers?:{status:string}[];platform_role?:string|null};

/** Signed-in owner of this profile (same check as ChooseAcademy): unlocks edit, prize money and roles. */
function useOwner(athleteId:string|null|undefined,goId:string|null|undefined){
  const [access,setAccess]=useState<Access|null>(null);
  const [level,setLevel]=useState<string|null>(null);
  const [academies,setAcademies]=useState<{id:string;name:string}[]|null>(null);
  useEffect(()=>{
    const db=staffDb();if(!db)return;let live=true;
    void db.auth.getSession().then(async({data})=>{if(!data.session)return;const r=await db.rpc('gt_my_access_v1');if(!live||r.error)return;setAccess(r.data as Access);
      // the owner's own level setting (kyu chosen in their profile) when the directory has none
      const l=await db.rpc('gt_my_level_v1');const v=l.data as {dan:boolean;dan_rank:string|null;kyu:number|null}|null;if(live&&v)setLevel(v.dan?v.dan_rank:v.kyu!=null?`${v.kyu} คิว`:null);
      const m=await db.rpc('gt_my_student_academies_v1');if(live&&m.data?.ok)setAcademies(((m.data.mine??[]) as {id:string;name:string}[]).map(x=>({id:x.id,name:x.name})));});
    return()=>{live=false;};
  },[]);
  const a=access?.athlete;
  const owner=!!a&&((!!athleteId&&a.id===athleteId)||(!!goId&&a.go_id===goId));
  return {owner,access:owner?access:null,level:owner?level:null,academies:owner?academies:null};
}

/** Award places for imported events whose organiser rule is not recorded yet (site events use their own certificate rules). */
export const DEFAULT_AWARD_PLACES=3;
type Tone='gold'|'silver'|'bronze'|'award';
/**
 * Awards by each event's own rule, never invented:
 * - this site's events: the certificate the organiser confirmed (placement 1–6 by that division's prize rule, Friendship medals by wins)
 * - imported events: placings within that event's award places (awardRules, default DEFAULT_AWARD_PLACES)
 */
export function awardsOf(certs:Cert[],events:Event[],rules:Record<string,number>={}){
  const out:{key:string;title:string;place:string;tone:Tone;date:string|null;source:'certificate'|'history'}[]=[];
  for(const c of certs){const a=awardOf(c);if(!a.ready||a.template!=='award')continue;
    const tone:Tone=a.tone==='gold'||a.tone==='silver'||a.tone==='bronze'?a.tone:'award';
    out.push({key:`c:${c.tournament_id}|${c.division_id}`,title:`${c.title} (${c.division})`,place:a.award,tone,date:c.event_date,source:'certificate'});}
  for(const e of events){const pl=e.placing;if(!pl)continue;
    const limit=rules[e.id]??DEFAULT_AWARD_PLACES;if(pl.place>limit)continue;
    if(e.id.startsWith('web:')||out.some(o=>o.source==='certificate'&&o.title.startsWith(e.title)))continue;
    out.push({key:`h:${e.id}|${e.division}`,title:`${e.title} (${e.division})`,place:pl.place===1?'ชนะเลิศ':`อันดับ ${pl.place}`,tone:pl.place===1?'gold':pl.place===2?'silver':pl.place===3?'bronze':'award',date:e.date,source:'history'});}
  return out.sort((a,b)=>String(b.date??'').localeCompare(String(a.date??'')));
}
function AwardIcon({tone,className}:{tone:Tone;className?:string}){return tone==='award'?<Icon.award className={`${className} text-[#6d3fc9]`}/>:<Cup tone={tone} className={className}/>;}

function SectionHeader({icon,title,right}:{icon:'home'|'trophy'|'certificate'|'money'|'institution'|'chart';title:string;right?:React.ReactNode}){
  const bg=assetUrl(PROFILE_ASSETS.sectionHeader);
  return <div className="ap-section-header" style={bg?{backgroundImage:`url(${bg})`}:undefined}>
    {icon==='chart'?<Icon.chart className="h-6 w-6 text-[#efbf35]"/>:<TabIcon name={icon} className="h-6 w-6 text-white"/>}
    <h2>{title}</h2>{right&&<div className="ml-auto">{right}</div>}
  </div>;
}

function Donut({value}:{value:number|null}){
  const v=value??0,r=42,c=2*Math.PI*r;
  return <div className="ap-donut" role="img" aria-label={value==null?'ยังไม่มีอัตราชนะ':`อัตราชนะ ${value}%`}>
    <svg viewBox="0 0 100 100"><circle cx="50" cy="50" r={r} fill="none" stroke="#e6ecf6" strokeWidth="10"/>{v>0&&<circle cx="50" cy="50" r={r} fill="none" stroke="url(#ap-donut)" strokeWidth="10" strokeLinecap="round" strokeDasharray={`${c*v/100} ${c}`} transform="rotate(-90 50 50)"/>}
      <defs><linearGradient id="ap-donut" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#0754b8"/><stop offset="1" stopColor="#6d3fc9"/></linearGradient></defs></svg>
    <div><b>{value==null?'—':`${value}%`}</b><span>อัตราชนะ</span></div>
  </div>;
}

/** Athlete Profile UI V1 (approved Google Doc, 7 Dec 2026): header, stats, one tab at a time. Real data only. */
export default function AthleteProfileV1({profile:all,extras={}}:{profile:AthleteHistoryProfile;extras?:ProfileExtras}){
  // ดูย้อนหลังได้ทุกปี: เริ่มที่ "ทุกปี" แล้วเลือกปีที่มีข้อมูลจริง
  const years=[...new Set(all.games.map(g=>g.event_year).filter((y):y is number=>!!y))].sort((a,b)=>b-a);
  const [year,setYear]=useState<number|null>(null);
  const p=profileForYear(all,year);
  const {events,pct,rated,growth,lv,path}=useProfileData(p);
  const certs=(extras.certs??[]).filter(c=>year==null||(c.event_date??'').startsWith(String(year)));
  const signed=useOwner(extras.athleteId,all.go_id);
  const owner=signed.owner||!!extras.previewOwner,access=signed.access;
  // institution system first (owner sees own live list), then the public link list, then the registration text
  const academyList=signed.academies?.length?signed.academies:extras.academies??[];
  const [tab,setTab]=useState<Tab>('overview');
  const [sub,setSub]=useState<'events'|'rounds'|'rivals'|'level'>('events');
  const [money,setMoney]=useState<'cards'|'account'|'docs'>('cards');
  const [mode,setModeState]=useState<DisplayMode>(()=>{try{return typeof window!=='undefined'&&window.localStorage.getItem('gt-profile-view')==='table'?'table':'cards';}catch{return 'cards';}});
  const setMode=(v:DisplayMode)=>{setModeState(v);try{window.localStorage.setItem('gt-profile-view',v);}catch{}};
  const s=p.stats;const hl=awardsOf(certs,events,extras.awardRules);
  const rankLabel=lv?.current?.label??extras.rank??signed.level??null;
  const tabs:{id:Tab;label:string;short:string;icon:'home'|'trophy'|'certificate'|'money'|'institution'}[]=[
    {id:'overview',label:'ภาพรวม',short:'ภาพรวม',icon:'home'},
    {id:'history',label:'ประวัติการแข่งขัน',short:'ประวัติแข่ง',icon:'trophy'},
    {id:'certificates',label:'ใบประกาศ',short:'ใบประกาศ',icon:'certificate'},
    ...(owner?[{id:'money' as Tab,label:'เงินรางวัล',short:'เงินรางวัล',icon:'money' as const},{id:'roles' as Tab,label:'สังกัด / บทบาท',short:'สังกัด/บทบาท',icon:'institution' as const}]:[]),
  ];
  const current=tabs.find(t=>t.id===tab)??tabs[0];
  const banner=assetUrl(PROFILE_ASSETS.banner),rankFrame=assetUrl(PROFILE_ASSETS.rankFrame);
  const latest=events[0];
  const readyCerts=certs.filter(c=>awardOf(c).ready);
  const stats=[
    {label:'เข้าร่วม',value:s.events,unit:'รายการ',icon:<Cup tone="gold" className="h-7 w-7"/>},
    {label:'ชนะ',value:s.wins,unit:'',icon:<Cup tone="gold" className="h-7 w-7"/>},
    {label:'แพ้',value:s.losses,unit:'',icon:<Icon.x className="h-7 w-7 text-[#d6324f]"/>},
    {label:'อัตราชนะ',value:pct==null?'—':`${pct}%`,unit:'',icon:<Icon.bars className="h-7 w-7 text-[#1f9d55]"/>},
    {label:'ได้รับรางวัล',value:hl.length,unit:'รายการ',icon:<Icon.award className="h-7 w-7 text-[#6d3fc9]"/>},
  ];

  return <div className="ap-page">
    {/* ส่วนบน: รูป ชื่อ สังกัด ระดับ อันดับ */}
    <section className="ap-card ap-hero" style={banner?{backgroundImage:`url(${banner})`}:undefined}>
      <span className="ap-stones" aria-hidden="true"><i/><i/></span>
      <span className="ap-photo"><AthleteAvatar src={p.photo??null} name={p.full_name} variant="portrait" zoom className="h-full w-full"/></span>
      <div className="ap-identity">
        <span className="ap-chip"><Icon.user/>นักกีฬา</span>
        <h1><Words text={p.full_name}/></h1>
        <ul className="ap-facts">
          {p.go_id&&<li><Icon.id/><span>รหัส GO : {p.go_id}</span></li>}
          <li><Icon.school/><span>สังกัด : {academyList.length?academyList.map((a,i)=><span key={a.id}>{i>0&&', '}<Link href={`/institutions/${a.id}`} className="underline underline-offset-2">{a.name}</Link></span>):(extras.institution||'ไม่ระบุสถาบัน')}</span></li>
        </ul>
        {owner&&<Link href="/account/photo" className="ap-edit"><Icon.edit/>แก้ไขรูปโปรไฟล์</Link>}
      </div>
      <div className="ap-rank">
        <span className="ap-rank-caption">ระดับฝีมือปัจจุบัน</span>
        <span className="ap-rank-frame" data-empty={rankLabel?undefined:true} style={rankFrame?{backgroundImage:`url(${rankFrame})`}:undefined}>{rankLabel??'ยังไม่ระบุ'}</span>
        {lv?.current?.dan_number&&<span className="ap-rank-sub">เลขดั้ง {lv.current.dan_number}</span>}
        {extras.ranking&&<span className="ap-national"><b>#{extras.ranking.rank}</b><span>แรงกิ้งประเทศ{extras.ranking.delta?<em className={extras.ranking.delta>0?'up':'down'}>{extras.ranking.delta>0?'▲ +':'▼ −'}{Math.abs(extras.ranking.delta)} คะแนน</em>:null}</span></span>}
      </div>
    </section>

    {years.length>0&&<div className="ap-year"><label htmlFor="ap-year">ปีการแข่งขัน</label>
      <select id="ap-year" value={year??''} onChange={e=>setYear(e.target.value?Number(e.target.value):null)}><option value="">ทุกปี ({years.map(y=>y+543).join(', ')})</option>{years.map(y=><option key={y} value={y}>ปี {y+543}</option>)}</select></div>}

    {/* สถิติ */}
    <section className="ap-stats" aria-label="สถิติการแข่งขัน">
      {stats.map(x=><div key={x.label} className="ap-card ap-stat">{x.icon}<div><span>{x.label}</span><b>{x.value}{x.unit&&<small> {x.unit}</small>}</b></div></div>)}
    </section>

    {/* Athlete Portfolio: ตำแหน่งปุ่มใต้สถิติ (เจ้าของบัญชีเท่านั้น) — เปิดใช้เมื่อระบบ Portfolio อนุมัติแล้ว */}
    {owner&&<section className="ap-card ap-portfolio" aria-label="พอร์ตนักกีฬา">
      <TabIcon name="portfolio" className="h-8 w-8 text-[#0754b8]"/>
      <div><b>พอร์ตนักกีฬา (Athlete Portfolio)</b><span>รวมผลงาน สถิติ และใบประกาศ เป็นแฟ้ม PDF ขนาด A4 สำหรับสมัครเรียน โควตานักกีฬา และขอทุน</span></div>
      <button type="button" className="ap-portfolio-btn" disabled aria-describedby="ap-portfolio-soon">สร้างพอร์ตของฉัน</button>
      <small id="ap-portfolio-soon">เร็ว ๆ นี้</small>
    </section>}

    {/* เมนูแท็บ */}
    <nav className="ap-tabs" style={{gridTemplateColumns:`repeat(${tabs.length},minmax(0,1fr))`}} aria-label="ข้อมูลนักกีฬา">
      {tabs.map(t=><button key={t.id} type="button" aria-current={tab===t.id?'page':undefined} onClick={()=>setTab(t.id)}>
        <TabIcon name={t.icon} className="h-6 w-6"/><span className="ap-tab-long">{t.label}</span><span className="ap-tab-short">{t.short}</span></button>)}
    </nav>

    {/* เนื้อหาของแท็บที่เลือกเท่านั้น */}
    <section className="ap-card ap-panel" aria-label={current.label}>
      {tab==='overview'&&<>
        <SectionHeader icon="chart" title="ภาพรวมของนักกีฬา"/>
        <div className="ap-overview">
          <div className="ap-summary"><Donut value={pct}/><ul>
            <li><Cup tone="gold" className="h-5 w-5"/>เข้าร่วม<b>{s.events} รายการ</b></li>
            <li><Icon.check className="h-5 w-5 text-[#1f9d55]"/>ชนะ<b>{s.wins} กระดาน</b></li>
            <li><Icon.x className="h-5 w-5 text-[#d6324f]"/>แพ้<b>{s.losses} กระดาน</b></li>
            {s.draws>0&&<li><span className="h-5 w-5 text-center font-bold text-[#41556f]">=</span>เสมอ<b>{s.draws} กระดาน</b></li>}
          </ul></div>
          <div className="ap-awards"><h3><Cup tone="gold" className="h-5 w-5"/>รางวัลสำคัญ</h3>
            {hl.length?<ul>{hl.slice(0,6).map(h=><li key={h.key}><AwardIcon tone={h.tone} className="h-5 w-5"/><span><b>{h.place}</b> – <Words text={h.title}/></span></li>)}</ul>:<p className="ap-empty">ยังไม่มีรางวัลที่บันทึกในระบบ</p>}
            {hl.length>6&&<button type="button" className="ap-link" onClick={()=>setTab('history')}>ดูทั้งหมด {hl.length} รายการ →</button>}
          </div>
        </div>
        <div className="ap-overview-grid">
          <div><h3 className="ap-h3">การแข่งขันล่าสุด</h3>{latest?<ul className="m-0 p-0"><EventCard e={latest}/></ul>:<p className="ap-empty">ยังไม่มีผลที่ตรวจสอบแล้ว</p>}</div>
          <div><h3 className="ap-h3">พัฒนาการ</h3>
            <div className="ap-growth">{growth==null?<span>ต้องมีอย่างน้อย 2 รายการจึงคำนวณพัฒนาการได้</span>:<><span>อัตราชนะจากรายการแรกถึงล่าสุด</span><b className={growth>0?'up':growth<0?'down':''}>{growth>0?'▲ +':growth<0?'▼ ':''}{growth}%</b></>}</div>
            {path.length>1&&<p className="ap-note">ระดับระหว่างปี: {path.join(' → ')}</p>}
            <button type="button" className="ap-link" onClick={()=>{setTab('history');setSub('level');}}>ดูพัฒนาการทั้งหมด →</button>
          </div>
        </div>
        {owner&&<div className="ap-todo"><h3 className="ap-h3">รายการที่ต้องดำเนินการ</h3><ul>
          {readyCerts.length>0&&<li><Icon.certificate className="h-5 w-5"/>ใบประกาศพร้อมดาวน์โหลด {readyCerts.length} ใบ<button type="button" onClick={()=>setTab('certificates')}>เปิด</button></li>}
          <li><Icon.money className="h-5 w-5"/>ตรวจเงินรางวัลและเอกสารรับเงิน<button type="button" onClick={()=>setTab('money')}>เปิด</button></li>
          {!p.photo&&<li><Icon.user className="h-5 w-5"/>ยังไม่มีรูปโปรไฟล์<Link href="/account/photo">เพิ่มรูป</Link></li>}
        </ul></div>}
        <p className="ap-foot">{year==null?'ทุกปีที่มีข้อมูล':`ปี ${year+543}`} · นับเฉพาะผลที่ตรวจสอบแล้ว</p>
      </>}

      {tab==='history'&&<>
        <SectionHeader icon="trophy" title="ประวัติการแข่งขัน"/>
        <div className="ap-subbar">
          <div className="ap-subtabs" role="group" aria-label="มุมมองประวัติ">
            {([['events','ผลงาน'],['rounds','รายรอบ'],['rivals','คู่แข่ง'],['level','พัฒนาการ']] as const).map(([k,t])=><button key={k} type="button" aria-pressed={sub===k} onClick={()=>setSub(k)}>{t}</button>)}
          </div>
          {sub!=='level'&&<DisplayModeToggle mode={mode} onChange={setMode}/>}
        </div>
        {sub==='events'&&mode==='cards'?<ul className="ap-events">{events.map(e=><li key={`${e.id}|${e.division}`} className="ap-event">
            <div className="ap-poster">{extras.posters?.[e.id]?<img src={extras.posters[e.id]} alt="" loading="lazy"/>:<Icon.trophy className="h-8 w-8 text-[#0754b8]"/>}</div>
            <div className="min-w-0 flex-1"><ul className="m-0 p-0"><EventCard e={e}/></ul></div></li>)}
            {!events.length&&<li className="ap-empty list-none">ยังไม่มีผลที่ตรวจสอบแล้วในปีนี้</li>}</ul>
          :sub==='level'?<LevelView events={events} rated={rated} growth={growth} lv={lv} path={path}/>
          :<HistoryView p={p} events={events} tab={sub} mode={mode}/>}
        <p className="ap-foot">แตะ “ดูคู่แข่งทุกรอบ” หรือ “วอลลิสต์” เพื่อดูรายละเอียด · <Link href={wallHref(latest?.id??'',latest?.division??'')} className="underline" hidden={!latest}>วอลลิสต์ล่าสุด</Link></p>
      </>}

      {tab==='certificates'&&<>
        <SectionHeader icon="certificate" title="ใบประกาศนียบัตร"/>
        {certs.length&&extras.athleteId?<Certificates certs={certs} name={p.full_name} athleteId={extras.athleteId}/>:<p className="ap-empty">ยังไม่มีใบประกาศในระบบ · ใบประกาศจะขึ้นเมื่อผู้จัดยืนยันผลและเปิดให้ดาวน์โหลด</p>}
      </>}

      {tab==='money'&&owner&&<>
        <SectionHeader icon="money" title="เงินรางวัล"/>
        <div className="ap-subbar"><div className="ap-subtabs" role="group" aria-label="เงินรางวัล">
          {([['cards','ประวัติเงินรางวัล'],['account','บัญชีรับเงิน / รูปยืนยัน'],['docs','เอกสารรับเงิน']] as const).map(([k,t])=><button key={k} type="button" aria-pressed={money===k} onClick={()=>setMoney(k)}>{t}</button>)}
        </div></div>
        <div className="ap-money">{money==='cards'?<><PrizeMoneyCards/><p className="ap-note">สถานะ “ได้รับแล้ว” ขึ้นเมื่อผู้จัดบันทึกการโอนเท่านั้น · ยอดเงินตามที่ผู้จัดกำหนดในแต่ละรุ่น</p></>:money==='account'?<MyPrizes/>:<MyPayouts/>}</div>
        <p className="ap-note">🔒 เห็นเฉพาะเจ้าของบัญชี · เลขบัญชี บัตรประชาชน และเอกสารรับเงิน ไม่แสดงในโปรไฟล์สาธารณะ</p>
      </>}

      {tab==='roles'&&owner&&<>
        <SectionHeader icon="institution" title="สังกัด / บทบาท"/>
        <div className="ap-roles">
          <p><b>สังกัดปัจจุบัน :</b> {academyList.length?academyList.map(a=>a.name).join(', '):(extras.institution||'ยังไม่ระบุ')}</p>
          <div className="ap-role-chips"><span>นักกีฬา</span>{(access?.referee?.length??0)>0&&<span>กรรมการ</span>}{(access?.academies?.length??0)>0&&<span>สถาบัน</span>}{(access?.events?.length??0)>0&&<span>แอดมินจับคู่ประจำงาน</span>}{(access?.organizers??[]).some(o=>o.status==='active')&&<span>ผู้จัด</span>}</div>
          <p className="ap-note">สลับไปบทบาทอื่นได้ที่ปุ่ม “โหมด” ด้านบนของเว็บไซต์ (เฉพาะบทบาทที่ได้รับอนุญาต)</p>
          <div className="ap-academies"><MyAcademies/></div>
          <details className="ap-more"><summary>ค้นหาสถาบันจากชื่อ / คุณครูที่สอน</summary><ChooseAcademy athleteId={extras.athleteId??undefined}/></details>
          <div className="ap-links"><Link href="/account">ตั้งค่าบัญชี / เปลี่ยนชื่อ →</Link><Link href="/my-applications">สถานะการสมัคร →</Link></div>
        </div>
      </>}
    </section>
  </div>;
}
