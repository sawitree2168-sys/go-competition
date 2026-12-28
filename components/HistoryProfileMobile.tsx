'use client';
import {Fragment,useEffect,useMemo,useState} from 'react';
import {publicDb} from '@/app/tournaments/[id]/_ui/data';
import AthleteEventResults,{GameOpponent} from './AthleteEventResults';
import {isCountedGame,isWin,resultTotals,resultOpponents,resultDevelopment,registryAwardCount} from '@/lib/results-statistics';
import Link from 'next/link';
import type {KyuPlacingsData} from './KyuPlacings';
import AthleteAvatar from './AthleteAvatar';
import {honorPerson,honorPhotoByGoId} from '@/lib/honor-roll';
import {thaiPro} from '@/lib/thai-pros';
import {HonorFacts,HonorStory} from './HonorProfile';
import {ProExamResult,ProPath} from './ThaiProCards';
import ExamPasses,{ExamMedal} from './ExamPasses';
import {examPasses,levelWithExam} from '@/lib/kyu-exams.mjs';
import {examBadge,showDanStep,type DanExam} from '@/lib/dan-exam';
import EloProfileCard from './EloProfileCard';
import type {AthleteHistoryProfile,Placing} from '@/lib/central-history';
import {TONE,LABEL,Words} from '@/app/institution/_ui/RoundCard';
import {DisplayModeToggle,type DisplayMode} from '@/app/institution/_ui/DisplayMode';

type Game=AthleteHistoryProfile['games'][number];
type Tab='events'|'exam'|'rounds'|'level'|'rivals';
const thDate=(d:string|null,year:number)=>d?new Date(`${d}T00:00:00+07:00`).toLocaleDateString('th-TH',{day:'numeric',month:'short',year:'2-digit',timeZone:'Asia/Bangkok'}):`ปี ${year+543}`;
/** history outcome -> the colour keys used by RoundCell */
const key=(g:Game)=>g.kind==='bye'?'bye':g.kind==='not_played'?'draw':g.outcome==='win'?'win':g.outcome==='loss'?'loss':g.outcome==='draw'?'draw':'pending';
const label=(g:Game)=>g.kind==='walkover'?(g.outcome==='win'?'ชนะผ่าน':'แพ้ผ่าน'):g.kind==='not_played'?'ไม่ได้แข่ง':LABEL[key(g)];

type Event={id:string;title:string;date:string|null;year:number;division:string;games:Game[];placing?:Placing;wins:number;losses:number;rate:number|null;delta:number|null};

/** Level as a number, stronger = higher: 2 ดั้ง = 2, 1 คิว = -1, 11 คิว = -11. */
const strength=(l:string)=>{const n=Number(/\d+/.exec(l)?.[0]??0);return /คิว/.test(l)?-n:n;};

/** Bold frame used by every block on the page. */
const frame='rounded-2xl border-[2.5px] border-[#2f6fc4] bg-white shadow-[0_3px_0_#c7d9f2]';

function Delta({d,small=false}:{d:number|null;small?:boolean}){
  if(d==null)return <span className={`${small?'text-[11px]':'text-[12px]'} font-semibold text-[#8a9bb2]`}>รายการแรก</span>;
  const up=d>0,same=d===0;
  return <span className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 ${small?'text-[11px]':'text-[12px]'} font-bold ${up?'bg-[#dff3e6] text-[#17643a]':same?'bg-[#eef2f7] text-[#41556f]':'bg-[#fde8ec] text-[#a2283f]'}`}>{up?'▲ +':same?'● ':'▼ '}{d} จุด</span>;
}

function DevelopmentChart({rated}:{rated:ReturnType<typeof resultDevelopment>}){
  const [page,setPage]=useState(0);
  const pageSize=5;
  const pages=Math.ceil(rated.length/pageSize);
  const offset=page*pageSize;
  const rows=rated.slice(Math.max(0,rated.length-offset-pageSize),rated.length-offset).reverse();
  const button='min-h-11 rounded-lg border border-[#aac5ee] px-2.5 text-sm font-semibold text-[#164b90] disabled:opacity-40';
  if(!rated.length)return null;
  return <section className="mb-4 rounded-xl border-2 border-[#d4e3f6] p-3 lg:p-5" aria-label="กราฟอัตราชนะ">
    <h3 className="font-bold text-[#0f3570] lg:text-xl">อัตราชนะรายรายการ</h3>
    <p className="text-xs text-[#41556f]" aria-live="polite">แสดง {offset+1}–{offset+rows.length} จาก {rated.length} รายการ · ใหม่ไปเก่า</p>
    <ol className="mt-2 divide-y divide-[#d9e5f4] p-0">
      {rows.map(e=><li key={e.id} className="list-none py-2.5">
        <p className="break-words text-sm font-semibold leading-snug lg:text-base text-[#0f3570]"><Words text={e.title}/></p>
        <p className="mt-1 text-xs text-[#41556f]">{thDate(e.date,e.year)} · ชนะ {e.wins} จาก {e.games} กระดาน</p>
        <div className="mt-1.5 flex items-center gap-2">
          <div className="h-2.5 min-w-0 flex-1 overflow-hidden rounded-full bg-[#e3edf9]" aria-hidden="true"><div className="h-full rounded-full bg-[#2163b9]" style={{width:`${e.rate}%`}}/></div>
          <b className="min-w-[4.25rem] text-right text-sm tabular-nums text-[#0f3570]">{e.rate}%</b>
        </div>
      </li>)}
    </ol>
    {pages>1&&<div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#d9e5f4] pt-2">
      <button type="button" className={button} disabled={page===0} onClick={()=>setPage(page-1)}>ชุดใหม่กว่า</button>
      <span className="text-xs text-[#41556f]">{page+1} / {pages}</span>
      <button type="button" className={button} disabled={page+1>=pages} onClick={()=>setPage(page+1)}>ชุดเก่ากว่า</button>
    </div>}
  </section>;
}

const th='border-b-2 border-[#1a4c96] bg-[#dfedfc] not-last:border-r not-last:border-r-[#a7c2e2] px-2 py-2.5 text-sm font-bold text-[#0f3570]';
const td='border-b border-[#c9daee] px-2 py-2 align-middle not-last:border-r';
function Table({head,children,cols,compact=false}:{head:React.ReactNode[];children:React.ReactNode;cols:string[];compact?:boolean}){
  return <div className={`overflow-hidden ${frame} ${compact?'max-w-3xl':''}`}><table className={`w-full table-fixed border-collapse text-left lg:text-base ${compact?'text-base!':'text-[14px]'}`}>
    <colgroup>{cols.map((w,i)=><col key={i} style={w?{width:w}:undefined}/>)}</colgroup>
    <thead><tr>{head.map((h,i)=><th key={i} className={`${th} ${i?'!text-center':'!text-left'}`}>{h}</th>)}</tr></thead>
    <tbody className="[&>tr:nth-child(even)]:bg-[#eef5ff]">{children}</tbody></table></div>;
}

/** Phone-first athlete history: bold header card, development %, one tab at a time, card or table view. */
export default function HistoryProfileMobile({profile:all,kyu=null,kyuLevel=null,danExam=null}:{profile:AthleteHistoryProfile;danExam?:DanExam|null;kyu?:KyuPlacingsData;kyuLevel?:string|null}){
  const [currentPhoto,setCurrentPhoto]=useState<{goId:string;url:string|null}|null>(null);
  useEffect(()=>{
    let active=true;
    const db=publicDb();
    if(db)void Promise.resolve(db.rpc('gt_history_primary_photos_v1',{p_go_ids:[all.go_id]})).then(({data,error})=>{
      if(active&&!error&&data)setCurrentPhoto({goId:all.go_id,url:data[all.go_id]??null});
    }).catch(()=>{/* Keep the server-rendered photo when the refresh is unavailable. */});
    return ()=>{active=false;};
  },[all.go_id]);
  // The athlete's own photo first; founders and committee fall back to their photo on the honour page.
  const photo=(currentPhoto?.goId===all.go_id?currentPhoto.url:all.photo)||honorPhotoByGoId(all.go_id);
  const [year,setYear]=useState('all');
  const kyuResults=kyu?.results??[];
  const years=[...new Set([...kyuResults.flatMap(r=>r.d?[Number(r.d.slice(0,4))]:[]),...(all.result_events??[]).map(e=>e.event_year),...all.games.map(g=>g.event_year)])].sort((a,b)=>b-a);
  const selectedIds=new Set((all.result_events??[]).filter(e=>year==='all'||String(e.event_year)===year).map(e=>e.id));
  for(const g of all.games)if(year==='all'||String(g.event_year)===year)selectedIds.add(g.event_id);
  const filteredGames=all.games.filter(g=>year==='all'||String(g.event_year)===year);
  const p=year==='all'?all:{...all,games:filteredGames,placings:all.placings?.filter(p=>selectedIds.has(p.event_id)),opponents:resultOpponents(filteredGames),level_history:all.level_history?{...all.level_history,items:all.level_history.items.filter(i=>String(i.event_year)===year)}:undefined};
  // Level exams are a history of their own: never mixed with competition results, and not filtered by year.
  const exams=examPasses(kyu?.results);const topExam=exams.at(-1)??null;const danStep=showDanStep(danExam,exams.length)?danExam:null;const hasExam=exams.length>0||!!danStep;const badge=examBadge(danExam,topExam?.kyu);
  const [tab,setTab]=useState<Tab>(hasExam&&!all.games.length&&!all.placings?.length?'exam':'events');
  // Links from /account open the matching tab (…#rounds); the hash is only known in the browser.
  useEffect(()=>{const open=()=>{const t=window.location.hash.slice(1);if(t==='events'||t==='exam'||t==='rounds'||t==='level'||t==='rivals')setTab(t);};queueMicrotask(open);window.addEventListener('hashchange',open);return()=>window.removeEventListener('hashchange',open);},[]);
  const [mode,setModeState]=useState<DisplayMode>(()=>{try{return typeof window!=='undefined'&&window.localStorage.getItem('gt-profile-view')==='cards'?'cards':'table';}catch{return 'cards';}});
  const setMode=(v:DisplayMode)=>{setModeState(v);try{window.localStorage.setItem('gt-profile-view',v);}catch{}};
  const events=useMemo<Event[]>(()=>{
    const m=new Map<string,Event>();
    for(const g of p.games){const k=`${g.event_id}|${g.division}`;const e=m.get(k)??{id:g.event_id,title:g.title,date:g.event_date,year:g.event_year,division:g.division,games:[],wins:0,losses:0,rate:null,delta:null,placing:p.placings?.find(x=>x.event_id===g.event_id&&x.division===g.division)};
      e.games.push(g);if(isWin(g))e.wins++;else if(isCountedGame(g)&&g.outcome==='loss')e.losses++;m.set(k,e);}
    const list=[...m.values()];
    for(const e of list){e.games.sort((a,b)=>(Number(a.round_label)||0)-(Number(b.round_label)||0));const n=e.games.filter(isCountedGame).length;e.rate=n?Math.round(e.wins/n*100):null;}
    // development: win rate of this event compared with the event before it
    const asc=[...list].sort((a,b)=>String(a.date??'').localeCompare(String(b.date??'')));
    asc.forEach((e,i)=>{const prev=asc.slice(0,i).reverse().find(x=>x.rate!=null);e.delta=prev&&e.rate!=null?e.rate-prev.rate!:null;});
    return asc.reverse();
  },[p.games,p.placings]);
  const pro=thaiPro(all.go_id);const honor=honorPerson(all.go_id);
  // People on the honour page without results: story only, no empty result tabs and no "waiting for results" (owner, 26 Dec 2026).
  const storyOnly=!!honor&&!all.games.length&&!all.placings?.length&&!kyuResults.length;
  const level=levelWithExam(kyuLevel,topExam?.kyu??null);
  const s=resultTotals(p.games,p.placings);
  const awards=s.awards+registryAwardCount(p,kyuResults,year);
  const estimatedAwards=(p.placings??[]).filter(x=>!x.award_confirmed&&Number.isInteger(x.place)&&x.place>=1&&x.place<=6&&!/friendship|เฟรน|เฟรนด์|มิตรภาพ|playoff|เพลย์ออฟ|super final/i.test(x.division+' '+(p.result_events?.find(e=>e.id===x.event_id)?.title??''))).length;
  const pct=s.games?Math.round(s.wins/s.games*100):null;
  const rated=resultDevelopment(p.games);
  const first=rated[0],last=rated.at(-1);
  const growth=rated.length>1&&first&&last?Math.round((last.rate-first.rate)*100)/100:null;
  const lv=p.level_history;const path=[...new Set((lv?.items??[]).map(i=>i.level_at_time).filter((x):x is string=>!!x))];
  const tabs:[Tab,string][]=[['events','ผลงาน'],...(hasExam?[['exam','สอบผ่าน'] as [Tab,string]]:[]),['rounds','รายรอบ'],['level','พัฒนาการ'],['rivals','คู่แข่ง']];
  return <div className="mx-auto max-w-6xl space-y-3 lg:space-y-5">
    <nav aria-label="กลับไปโปรไฟล์" className="flex flex-wrap gap-2">
      <Link href="/account" prefetch={false} className="gt-cta-btn inline-flex min-h-11 items-center justify-center px-4 text-sm font-semibold">← โปรไฟล์ของฉัน</Link>
      <Link href="/dan" className="gt-outline-btn inline-flex min-h-11 items-center justify-center px-4 text-sm font-semibold">ทำเนียบนักกีฬา</Link>
    </nav>
    {!storyOnly&&<label className="flex items-center justify-end gap-2 text-sm font-semibold lg:text-base text-[#0f3570]">ประวัติการแข่งขัน<select aria-label="ปีการแข่งขัน" value={year} onChange={e=>setYear(e.target.value)} className="min-h-11 rounded-xl border-2 border-[#c9daf1] bg-white px-3"><option value="all">ทุกปี</option>{years.map(y=><option value={y} key={y}>{y+543}</option>)}</select></label>}
    <section data-template-profile-header className="overflow-hidden rounded-2xl border-[3px] border-[#d4a634] bg-gradient-to-br from-[#0b3d91] via-[#1150a8] to-[#1d6fd6] p-3.5 text-white shadow-[0_4px_0_#b88a1f] lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,29rem)] lg:gap-x-8 lg:gap-y-4 lg:bg-gradient-to-br lg:from-[#0b2e65] lg:via-[#124785] lg:to-[#1768bd] lg:p-7">
      <div className="flex items-center gap-3.5 lg:gap-5">
        <span className="block h-[96px] w-[76px] shrink-0 overflow-hidden rounded-xl border-[3px] border-white/90 lg:h-36 lg:w-32 lg:border-[#f5d279]"><AthleteAvatar key={photo??'default'} src={photo??null} name={p.full_name} variant="portrait" zoom className="h-full w-full"/></span>
        <div className="min-w-0">
          <h2 className="text-[21px] font-bold leading-snug lg:text-[clamp(1.8rem,3vw,2.75rem)]"><Words text={p.full_name}/></h2>
          {pro&&<p className="text-[17px] font-bold leading-snug text-[#ffe08a] lg:text-2xl">“{pro.nick}”</p>}
          {p.go_id&&<p className="text-[13px] font-semibold text-[#ffe08a] lg:mt-1 lg:text-base">{p.go_id}</p>}
          {pro&&<><span className="mt-1 inline-block whitespace-nowrap rounded-full bg-gradient-to-b from-[#ffe48f] to-[#e0a92c] px-3 py-1 text-[clamp(13px,4vw,16px)] font-bold text-[#3d2c00] lg:text-xl">★ {pro.rank}</span>
            <p className="mt-1 text-[13px] leading-snug lg:text-base">{pro.org}</p>
            {lv?.current?.label&&<p className="mt-1 text-[13px] leading-snug text-[#ffe08a] lg:text-base">ระดับดั้งสมาคมไทย <span className="whitespace-nowrap">{lv.current.label}</span>{lv.current.dan_number&&<span className="block whitespace-nowrap">เลขดั้ง {lv.current.dan_number}</span>}</p>}</>}
          {honor&&<p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[14px] font-bold lg:text-lg">{honor.role.split(' · ').map((x,i)=><span key={x} className={i?'':'whitespace-nowrap rounded-full bg-gradient-to-b from-[#ffe48f] to-[#e0a92c] px-3 py-0.5 text-[#3d2c00]'}>{i?x:`★ ${x}`}</span>)}</p>}
          {!pro&&!honor&&lv?.current?.label&&<span className="mt-1 inline-block rounded-full border-2 border-[#ffd34d] bg-[#ffd34d] px-3 py-0.5 text-[14px] font-bold text-[#3d2c00]">{badge===`สอบผ่าน ${lv.current.label}`&&lv.current.dan_number?`เลขดั้ง ${lv.current.dan_number}`:<>{lv.current.label}{lv.current.dan_number?` · เลขดั้ง ${lv.current.dan_number}`:''}</>}</span>}
          {!lv?.current?.label&&level&&level!==`${topExam?.kyu} คิว`&&<span className="mt-1 inline-block rounded-full border-2 border-[#ffd34d] bg-[#ffd34d] px-3 py-0.5 text-[14px] font-bold text-[#3d2c00]">{level}</span>}
          {badge&&<a href="#exam" onClick={()=>{setTab('exam');document.getElementById('athlete-tabs')?.scrollIntoView({block:'start'});}} className="mt-2 flex w-fit max-w-full items-center gap-2 rounded-2xl border-2 border-[#fff3c4] bg-gradient-to-b from-[#fff6d2] via-[#f6d676] to-[#e0ab3c] py-1.5 pl-2 pr-3.5 text-[#3d2c00] no-underline shadow-[0_3px_0_#8a5c10]">
            <ExamMedal className="h-10 w-9 lg:h-12 lg:w-11"/><span className="min-w-0 leading-tight"><b className={`block whitespace-nowrap leading-tight lg:text-2xl ${badge.includes("เพชร")?"text-[clamp(12px,3.9vw,20px)]":"text-[clamp(14px,4.4vw,20px)]"}`}>{badge}</b><span className="block text-[12px] font-semibold lg:text-sm">ดูประวัติการสอบ ›</span></span></a>}
        </div>
      </div>
      {pro&&<ProExamResult pro={pro}/>}
      {honor&&<HonorFacts p={honor}/>}
      {/* Professionals and people on the honour page without results in the system: no row of zeros. */}
      {((!pro&&!honor)||all.games.length>0||awards+estimatedAwards>0)&&<>
      <div className="mx-auto mt-3 grid w-full grid-cols-4 lg:max-w-[29rem] gap-1.5 text-center lg:mt-0 lg:gap-2">
        {([['รายการ',s.events,'text-[#0f3570]'],['รุ่น',s.divisions,'text-[#0f3570]'],['กระดาน',s.games,'text-[#0f3570]'],['รางวัล',awards+estimatedAwards,'text-[#765600]'],['ชนะ',s.wins,'text-[#17643a]'],['แพ้',s.losses,'text-[#a2283f]'],['เสมอ',s.draws,'text-[#36577f]'],['อัตราชนะ',pct==null?'—':`${pct}%`,'text-[#0f3570]']] as const).map(([t,v,c])=><div key={t} className="flex min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl border-2 border-white bg-white px-0.5 py-2 shadow-sm lg:py-2.5"><b className={`block text-[clamp(1.3rem,6vw,1.65rem)] leading-none tabular-nums lg:text-3xl ${c}`}>{v}</b><span className="text-[13px] font-bold leading-tight text-[#41556f] [overflow-wrap:anywhere] lg:text-sm">{t}</span></div>)}
      </div>
      <div className="mt-2 flex items-center gap-2 rounded-xl bg-white/15 px-3 py-2 text-[14px] lg:col-span-2 lg:mt-0 lg:px-4 lg:text-base">
        <span className="font-semibold">{growth==null?'พัฒนาการ':'อัตราชนะ'}</span>
        {growth==null?<span className="ml-auto text-[13px] opacity-90">ต้องมีอย่างน้อย 2 รายการ</span>:<>
          <div className="flex flex-1 flex-wrap justify-evenly gap-x-3 gap-y-1 text-[13px] font-semibold"><span>รายการแรก {first!.rate}%</span><span>รายการล่าสุด {last!.rate}%</span></div>
          <span className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-[14px] font-bold ${growth>0?'bg-[#1b7f47] text-white':growth<0?'bg-[#c23650] text-white':'bg-white text-[#0f3570]'}`}>{growth>0?'▲ +':growth<0?'▼ ':''}{growth} จุด</span></>}
      </div>
      {growth!=null&&path.length>1&&strength(path.at(-1)!)>strength(path[0])&&<p className="mt-1.5 rounded-lg bg-[#ffd34d]/20 lg:col-span-2 px-2.5 py-1 text-[12px]">ขึ้นระดับระหว่างปี ({path.map(l=>l.replace(' · ดั้งเพชร','เพชร')).join(' → ')}) · รุ่นสูงขึ้นคู่แข่งเก่งขึ้น อัตราชนะจึงอาจลดลงได้</p>}
      <p className="mt-1.5 text-[12px] opacity-85 lg:col-span-2 lg:mt-0 lg:text-sm">{year==='all'?'ทุกปี':`ปี ${Number(year)+543}`} · ชนะ–แพ้ตรงตามวอลล์ลิสต์ (บายและชนะผ่านนับเป็นชนะ){s.awards_pending?' · บางรายการยังไม่ยืนยันเกณฑ์รางวัล':''}{estimatedAwards>0?` · รางวัลยืนยัน ${awards} · ประเมินเบื้องต้น ${estimatedAwards} (ยังไม่ยืนยัน)`:''}</p></>}
    </section>
    {pro&&<ProPath pro={pro}/>}
    {honor&&<HonorStory p={honor}/>}

    {!storyOnly&&<EloProfileCard key={all.go_id} goId={all.go_id||null} isDan={Boolean(lv?.current?.dan_number)||/ดั้ง|\bdan\b|\d\s*d$/i.test(lv?.current?.label??'')}/>}

    {!storyOnly&&<div id="athlete-tabs" className="sticky top-0 z-10 space-y-2 bg-[#eef4fc] pb-1 pt-1">
      <nav className={`grid ${tabs.length===5?'grid-cols-5':'grid-cols-4'} gap-1 rounded-2xl border-[2.5px] border-[#2f6fc4] bg-white p-1`} aria-label="ข้อมูลนักกีฬา">
        {tabs.map(([k,t])=><button key={k} type="button" aria-current={tab===k?'page':undefined} onClick={()=>setTab(k)} className={`min-h-11 whitespace-nowrap rounded-xl ${tabs.length===5?'text-[clamp(12px,3.5vw,14px)]':'text-[14px]'} font-bold lg:min-h-12 lg:text-base ${tab===k?'bg-[#1550ad] text-white shadow-[inset_0_-3px_0_#d4a634]':'text-[#1d4f93]'}`}>{t}</button>)}
      </nav>
      {tab!=='level'&&tab!=='exam'&&<div className="flex justify-end"><DisplayModeToggle mode={mode} onChange={setMode}/></div>}
    </div>}

    {!storyOnly&&tab==='events'&&<AthleteEventResults profile={p} mode={mode}/>}

    {tab==='exam'&&<ExamPasses steps={exams} dan={danStep}/>}

    {tab==='rounds'&&(mode==='cards'
      ?<div className="grid items-start gap-3 lg:grid-cols-2">{events.map(e=><section key={`${e.id}|${e.division}`} className={`overflow-hidden ${frame}`}>
        <h3 className="border-b-2 border-[#d4e3f6] bg-gradient-to-r from-[#eef5ff] to-white px-3.5 py-2.5 text-[15px] font-bold leading-snug text-[#0f3570]"><Words text={e.title}/> <span className="text-[13px] font-normal text-[#5b6f88]">· {thDate(e.date,e.year)}</span></h3>
        <ol className="m-0 divide-y divide-[#c9daee] p-0">{e.games.map((g,i)=><li key={g.id} className="grid list-none grid-cols-[auto_minmax(0,1fr)_auto] items-stretch bg-white text-[14px] odd:bg-[#eef5ff] lg:text-base">
          <span className="flex w-[3.5rem] items-center border-r border-[#c9daee] px-1.5 py-2 font-bold text-[#36577f]">รอบ {g.round_label||i+1}</span>
          <span className="flex min-w-0 items-center px-2 py-2 leading-snug text-[#173f73] lg:px-3"><GameOpponent game={g} goId={p.go_id}/></span>
          <span className="flex w-[4.5rem] items-center justify-center border-l border-[#c9daee] px-1 py-2"><span className={`rounded-lg border-2 px-1 py-0.5 text-center font-bold ${TONE[key(g)]}`}>{label(g)}</span></span></li>)}</ol>
      </section>)}</div>
      :<Table head={['รอบ','คู่แข่ง','ผล']} cols={['3.75rem','','4.75rem']}>{events.map(e=><Fragment key={`${e.id}|${e.division}`}>
        <tr><td colSpan={3} className="border-b-2 border-[#c9daf1] bg-[#eef5ff] px-2 py-2 text-[13px] font-bold leading-snug text-[#0f3570]"><Words text={e.title}/> <span className="font-normal text-[#5b6f88]">· {thDate(e.date,e.year)}</span></td></tr>
        {e.games.map((g,i)=><tr key={g.id}><td className={`${td} !text-left whitespace-nowrap font-bold text-[#36577f]`}>รอบ {g.round_label||i+1}</td><td className={`${td} !text-left leading-snug text-[#173f73]`}><GameOpponent game={g} goId={p.go_id}/></td><td className={`${td} !text-center`}><span className={`inline-block min-w-[3rem] rounded-lg border-2 px-1.5 py-0.5 font-bold ${TONE[key(g)]}`}>{label(g)}</span></td></tr>)}
      </Fragment>)}</Table>)}

    {tab==='level'&&<section className={`p-3.5 ${frame}`}>
      {path.length>0&&<div className="mb-3 flex flex-wrap items-center gap-1.5">{path.map((l,i)=><span key={l} className="flex items-center gap-1.5">{i>0&&<span className="font-bold text-[#8a9bb2]">→</span>}<span className={`rounded-full border-2 px-3 py-1 text-[14px] font-bold ${i===path.length-1?'border-[#d4a634] bg-[#1550ad] text-white':'border-[#aac5ee] bg-[#eaf2ff] text-[#1d4f93]'}`}>{l}</span></span>)}</div>}
      <DevelopmentChart key={year} rated={rated}/>
      <ol className="m-0 border-l-[3px] border-[#b9cff0] p-0 pl-4">{[...(lv?.items??[])].reverse().map((it,i)=>{const ev=it.event_id?rated.find(e=>e.id===it.event_id):undefined;return <li key={i} className="relative list-none pb-3.5">
        <span className={`absolute -left-[24px] top-1 h-4 w-4 rounded-full border-[3px] border-white ${it.kind==='dan'||it.level_changed?'bg-[#e0a800]':'bg-[#1550ad]'}`}/>
        <p className="text-[12px] text-[#6a7f9b]">{thDate(it.event_date,it.event_year)} · ระดับ {it.level_at_time??'—'}</p>
        {it.kind==='dan'?<p className="text-[15px] font-bold text-[#8a5a00]">⬆ {it.title}</p>
          :<p className="text-[15px] font-semibold leading-snug text-[#0f3570]"><Words text={it.title}/>{it.placings?.[0]&&<span className="font-normal text-[#5b6f88]"> · ที่ {it.placings[0].place}/{it.placings[0].players}</span>}</p>}
        {ev&&ev.rate!=null&&<p className="mt-0.5 flex items-center gap-1.5 text-[13px] text-[#36577f]">ชนะ {ev.rate}% <Delta d={ev.delta} small/></p>}
      </li>;})}</ol>
      <p className="mt-1 text-[12px] text-[#7b8da4]">พัฒนาการ = อัตราชนะเทียบกับรายการก่อนหน้า · คิวคิดจากรุ่นที่ลงแข่ง · ดั้งยึดทำเนียบดั้งสมาคม</p>
    </section>}

    {tab==='rivals'&&(mode==='cards'
      ?<ul className="m-0 grid items-start gap-2 p-0 lg:grid-cols-2">{p.opponents.filter(o=>o.opponent_key).map(o=><li key={o.opponent_key} className={`list-none overflow-hidden ${frame}`}>
        <p className="bg-[#eef5ff] px-3 py-2 text-[15px] font-bold leading-snug text-[#0f3570] lg:text-base"><Words text={o.opponent_name}/></p>
        <div className="flex flex-wrap items-center divide-x divide-[#c9daee] border-t border-[#c9daee] text-sm tabular-nums lg:text-base">
          <b className="px-2.5 py-2 text-[#1d4f93]">เจอ {o.games}</b><b className="px-2.5 py-2 text-[#17643a]">ชนะ {o.wins}</b><b className="px-2.5 py-2 text-[#a2283f]">แพ้ {o.losses}</b>
          {o.opponent_go_id&&<Link href={`/head-to-head?a=${p.go_id}&b=${o.opponent_go_id}`} className="px-2.5 py-2 font-semibold text-[#1357a2] underline underline-offset-4">การ์ด VS →</Link>}</div></li>)}</ul>
      :<Table head={['คู่แข่ง','พบกัน','ชนะ–แพ้']} cols={['54%','20%','26%']} compact>{p.opponents.filter(o=>o.opponent_key).map(o=><tr key={o.opponent_key}>
        <td className={`${td} !text-left`}>{o.opponent_go_id?<Link href={`/head-to-head?a=${p.go_id}&b=${o.opponent_go_id}`} className="inline-flex min-h-9 items-center gap-1 text-left font-bold leading-snug text-[#0f3570] hover:underline" title="ดูประวัติการพบกัน"><span className="min-w-0 break-words"><Words text={o.opponent_name}/></span><span aria-hidden="true" className="shrink-0 text-xl leading-none text-[#1550ad]">›</span></Link>:<span className="font-semibold text-[#0f3570]"><Words text={o.opponent_name}/></span>}</td>
        <td className={`${td} !text-center text-lg font-bold tabular-nums text-[#1d4f93]`}>{o.games}</td>
        <td className={`${td} !text-center text-lg font-bold tabular-nums`}><span className="text-[#17643a]">{o.wins}</span>–<span className="text-[#a2283f]">{o.losses}</span></td></tr>)}</Table>)}
  </div>;
}
