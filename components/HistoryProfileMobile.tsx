'use client';
import {Fragment,useMemo,useState} from 'react';
import AthleteEventResults,{GameOpponent} from './AthleteEventResults';
import {resultTotals,resultOpponents,resultDevelopment,registryAwardCount} from '@/lib/results-statistics';
import Link from 'next/link';
import type {KyuPlacingsData} from './KyuPlacings';
import AthleteAvatar from './AthleteAvatar';
import type {AthleteHistoryProfile,Placing} from '@/lib/central-history';
import {TONE,LABEL,Words} from '@/app/institution/_ui/RoundCard';
import {DisplayModeToggle,type DisplayMode} from '@/app/institution/_ui/DisplayMode';

type Game=AthleteHistoryProfile['games'][number];
type Tab='events'|'rounds'|'level'|'rivals';
const thDate=(d:string|null,year:number)=>d?new Date(`${d}T00:00:00+07:00`).toLocaleDateString('th-TH',{day:'numeric',month:'short',year:'2-digit',timeZone:'Asia/Bangkok'}):`ปี ${year+543}`;
/** history outcome -> the colour keys used by RoundCell */
const key=(g:Game)=>g.kind==='bye'?'bye':g.kind==='not_played'?'draw':g.outcome==='win'?'win':g.outcome==='loss'?'loss':g.outcome==='draw'?'draw':'pending';
const label=(g:Game)=>g.kind==='walkover'?(g.outcome==='win'?'ชนะผ่าน':'แพ้ผ่าน'):g.kind==='not_played'?'ไม่ได้แข่ง':LABEL[key(g)];
const played=(g:Game)=>g.kind==='played';

type Event={id:string;title:string;date:string|null;year:number;division:string;games:Game[];placing?:Placing;wins:number;losses:number;rate:number|null;delta:number|null};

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

const th='border-b-2 border-[#1a4c96] bg-[#1550ad] px-2 py-2.5 text-[13px] font-bold text-white';
const td='border-b border-[#d9e5f4] px-2 py-2.5 align-middle';
function Table({head,children,cols}:{head:React.ReactNode[];children:React.ReactNode;cols:string[]}){
  return <div className={`overflow-hidden ${frame}`}><table className="w-full table-fixed border-collapse text-left text-[14px]">
    <colgroup>{cols.map((w,i)=><col key={i} style={w?{width:w}:undefined}/>)}</colgroup>
    <thead><tr>{head.map((h,i)=><th key={i} className={`${th} ${i?'!text-center':'!text-left'}`}>{h}</th>)}</tr></thead>
    <tbody>{children}</tbody></table></div>;
}

/** Phone-first athlete history: bold header card, development %, one tab at a time, card or table view. */
export default function HistoryProfileMobile({profile:all,kyu=null,hasCertificates=false}:{profile:AthleteHistoryProfile;kyu?:KyuPlacingsData;hasCertificates?:boolean}){
  const [year,setYear]=useState('all');
  const kyuResults=kyu?.results??[];
  const years=[...new Set([...kyuResults.flatMap(r=>r.d?[Number(r.d.slice(0,4))]:[]),...(all.result_events??[]).map(e=>e.event_year),...all.games.map(g=>g.event_year)])].sort((a,b)=>b-a);
  const selectedIds=new Set((all.result_events??[]).filter(e=>year==='all'||String(e.event_year)===year).map(e=>e.id));
  for(const g of all.games)if(year==='all'||String(g.event_year)===year)selectedIds.add(g.event_id);
  const filteredGames=all.games.filter(g=>year==='all'||String(g.event_year)===year);
  const p=year==='all'?all:{...all,games:filteredGames,placings:all.placings?.filter(p=>selectedIds.has(p.event_id)),opponents:resultOpponents(filteredGames),level_history:all.level_history?{...all.level_history,items:all.level_history.items.filter(i=>String(i.event_year)===year)}:undefined};
  const [tab,setTab]=useState<Tab>('events');
  const [mode,setModeState]=useState<DisplayMode>(()=>{try{return typeof window!=='undefined'&&window.localStorage.getItem('gt-profile-view')==='table'?'table':'cards';}catch{return 'cards';}});
  const setMode=(v:DisplayMode)=>{setModeState(v);try{window.localStorage.setItem('gt-profile-view',v);}catch{}};
  const events=useMemo<Event[]>(()=>{
    const m=new Map<string,Event>();
    for(const g of p.games){const k=`${g.event_id}|${g.division}`;const e=m.get(k)??{id:g.event_id,title:g.title,date:g.event_date,year:g.event_year,division:g.division,games:[],wins:0,losses:0,rate:null,delta:null,placing:p.placings?.find(x=>x.event_id===g.event_id&&x.division===g.division)};
      e.games.push(g);if(played(g)&&g.outcome==='win')e.wins++;if(played(g)&&g.outcome==='loss')e.losses++;m.set(k,e);}
    const list=[...m.values()];
    for(const e of list){e.games.sort((a,b)=>(Number(a.round_label)||0)-(Number(b.round_label)||0));const n=e.games.filter(played).length;e.rate=n?Math.round(e.wins/n*100):null;}
    // development: win rate of this event compared with the event before it
    const asc=[...list].sort((a,b)=>String(a.date??'').localeCompare(String(b.date??'')));
    asc.forEach((e,i)=>{const prev=asc.slice(0,i).reverse().find(x=>x.rate!=null);e.delta=prev&&e.rate!=null?e.rate-prev.rate!:null;});
    return asc.reverse();
  },[p.games,p.placings]);
  const s=resultTotals(p.games,p.placings);
  const awards=s.awards+registryAwardCount(p,kyuResults,year);
  const pct=s.games?Math.round(s.wins/s.games*100):null;
  const rated=resultDevelopment(p.games);
  const first=rated[0],last=rated.at(-1);
  const growth=rated.length>1&&first&&last?Math.round((last.rate-first.rate)*100)/100:null;
  const lv=p.level_history;const path=[...new Set((lv?.items??[]).map(i=>i.level_at_time).filter((x):x is string=>!!x))];
  const tabs:[Tab,string][]=[['events','ผลงาน'],['rounds','รายรอบ'],['level','พัฒนาการ'],['rivals','คู่แข่ง']];
  return <div className="mx-auto max-w-6xl space-y-3 lg:space-y-5">
    <label className="flex items-center justify-end gap-2 text-sm font-semibold lg:text-base text-[#0f3570]">ประวัติการแข่งขัน<select aria-label="ปีการแข่งขัน" value={year} onChange={e=>setYear(e.target.value)} className="min-h-11 rounded-xl border-2 border-[#c9daf1] bg-white px-3"><option value="all">ทุกปี</option>{years.map(y=><option value={y} key={y}>{y+543}</option>)}</select></label>
    <section className="overflow-hidden rounded-2xl border-[3px] border-[#d4a634] bg-gradient-to-br from-[#0b3d91] via-[#1150a8] to-[#1d6fd6] p-3.5 text-white shadow-[0_4px_0_#b88a1f] lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] lg:gap-x-8 lg:gap-y-4 lg:bg-gradient-to-br lg:from-[#0b2e65] lg:via-[#124785] lg:to-[#1768bd] lg:p-7">
      <div className="flex items-center gap-3.5 lg:gap-5">
        <span className="block h-[96px] w-[76px] shrink-0 overflow-hidden rounded-xl border-[3px] border-white/90 lg:h-36 lg:w-32 lg:border-[#f5d279]"><AthleteAvatar src={p.photo??null} name={p.full_name} variant="portrait" zoom className="h-full w-full"/></span>
        <div className="min-w-0">
          <h2 className="text-[21px] font-bold leading-snug lg:text-[clamp(1.8rem,3vw,2.75rem)]"><Words text={p.full_name}/></h2>
          {p.go_id&&<p className="text-[13px] font-semibold text-[#ffe08a] lg:mt-1 lg:text-base">{p.go_id}</p>}
          {lv?.current?.label&&<span className="mt-1 inline-block rounded-full border-2 border-[#ffd34d] bg-[#ffd34d] px-3 py-0.5 text-[14px] font-bold text-[#3d2c00]">{lv.current.label}{lv.current.dan_number?` · เลขดั้ง ${lv.current.dan_number}`:''}</span>}
          {hasCertificates&&<a href="#athlete-certificates" className="mt-2 flex min-h-10 w-fit items-center gap-2 rounded-lg bg-[#ffdfa0] px-3 text-sm font-bold text-[#302009] hover:bg-[#fff0be] lg:mt-3 lg:px-4 lg:text-base">ดูใบประกาศ <span aria-hidden="true">↓</span></a>}
        </div>
      </div>
      <div className="mt-3 grid grid-cols-4 gap-1.5 text-center lg:mt-0 lg:gap-2.5">
        {([['รายการ',s.events,'text-[#0f3570]'],['รุ่น',s.divisions,'text-[#0f3570]'],['กระดาน',s.games,'text-[#0f3570]'],['รางวัลยืนยัน',awards===0&&s.awards_pending?'—':awards,'text-[#765600]'],['ชนะ',s.wins,'text-[#17643a]'],['แพ้',s.losses,'text-[#a2283f]'],['เสมอ',s.draws,'text-[#36577f]'],['อัตราชนะ',pct==null?'—':`${pct}%`,'text-[#0f3570]']] as const).map(([t,v,c])=><div key={t} className="rounded-xl border-2 border-white bg-white py-2 shadow-sm lg:px-1 lg:py-3"><b className={`block text-[21px] leading-tight lg:text-3xl ${c}`}>{v}</b><span className="text-[12px] font-semibold text-[#4f6683] lg:text-sm">{t}</span></div>)}
      </div>
      <div className="mt-2 flex items-center gap-2 rounded-xl bg-white/15 px-3 py-2 text-[14px] lg:col-span-2 lg:mt-0 lg:px-4 lg:text-base">
        <span className="font-semibold">พัฒนาการ</span>
        {growth==null?<span className="ml-auto text-[13px] opacity-90">ต้องมีอย่างน้อย 2 รายการ</span>:<>
          <span className="ml-auto whitespace-nowrap text-[13px] opacity-90">{first!.rate}% → {last!.rate}%</span>
          <span className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-[14px] font-bold ${growth>0?'bg-[#2fb36a] text-white':growth<0?'bg-[#e0566e] text-white':'bg-white text-[#0f3570]'}`}>{growth>0?'▲ +':growth<0?'▼ ':''}{growth} จุด</span></>}
      </div>
      {growth!=null&&path.length>1&&<p className="mt-1.5 rounded-lg bg-[#ffd34d]/20 lg:col-span-2 px-2.5 py-1 text-[12px]">ขึ้นระดับระหว่างปี ({path.join(' → ')}) · รุ่นสูงขึ้นคู่แข่งเก่งขึ้น อัตราชนะจึงอาจลดลงได้</p>}
      <p className="mt-1.5 text-[12px] opacity-85 lg:col-span-2 lg:mt-0 lg:text-sm">{year==='all'?'ทุกปี':`ปี ${Number(year)+543}`} · จำนวนกระดานไม่นับบายและผลผ่าน{s.awards_pending?' · บางรายการยังไม่ยืนยันเกณฑ์รางวัล':''}</p>
    </section>

    <div className="sticky top-0 z-10 space-y-2 bg-[#eef4fc] pb-1 pt-1">
      <nav className="grid grid-cols-4 gap-1 rounded-2xl border-[2.5px] border-[#2f6fc4] bg-white p-1" aria-label="ข้อมูลนักกีฬา">
        {tabs.map(([k,t])=><button key={k} type="button" aria-current={tab===k?'page':undefined} onClick={()=>setTab(k)} className={`min-h-11 rounded-xl text-[14px] font-bold lg:min-h-12 lg:text-base ${tab===k?'bg-[#1550ad] text-white shadow-[inset_0_-3px_0_#d4a634]':'text-[#1d4f93]'}`}>{t}</button>)}
      </nav>
      {tab!=='level'&&<div className="flex justify-end"><DisplayModeToggle mode={mode} onChange={setMode}/></div>}
    </div>

    {tab==='events'&&<AthleteEventResults profile={p} mode={mode}/>}

    {tab==='rounds'&&(mode==='cards'
      ?<div className="space-y-3">{events.map(e=><section key={`${e.id}|${e.division}`} className={`overflow-hidden ${frame}`}>
        <h3 className="border-b-2 border-[#d4e3f6] bg-gradient-to-r from-[#eef5ff] to-white px-3.5 py-2.5 text-[15px] font-bold leading-snug text-[#0f3570]"><Words text={e.title}/> <span className="text-[13px] font-normal text-[#5b6f88]">· {thDate(e.date,e.year)}</span></h3>
        <ol className="m-0 divide-y divide-[#e2ebf6] p-0">{e.games.map((g,i)=><li key={g.id} className="flex list-none items-center gap-2.5 px-3.5 py-2.5 text-[14px]">
          <span className="w-[3.8rem] shrink-0 whitespace-nowrap font-bold text-[#36577f]">รอบ {g.round_label||i+1}</span>
          <span className="min-w-0 flex-1 leading-snug text-[#173f73]"><GameOpponent game={g} goId={p.go_id}/></span>
          <span className={`min-w-[3.2rem] shrink-0 rounded-lg border-2 px-2 py-1 text-center font-bold ${TONE[key(g)]}`}>{label(g)}</span></li>)}</ol>
      </section>)}</div>
      :<Table head={['รอบ','คู่แข่ง','ผล']} cols={['20%','','24%']}>{events.map(e=><Fragment key={`${e.id}|${e.division}`}>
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
      ?<ul className="m-0 grid gap-2 p-0">{p.opponents.filter(o=>o.opponent_key).map(o=><li key={o.opponent_key} className={`list-none px-3.5 py-3 ${frame}`}>
        <div className="flex items-center gap-2"><span className="min-w-0 flex-1 text-[15px] font-bold leading-snug text-[#0f3570]"><Words text={o.opponent_name}/></span><span className="shrink-0 rounded-full border-2 border-[#aac5ee] bg-[#eaf2ff] px-2.5 text-[13px] font-bold text-[#1d4f93]">เจอ {o.games}</span></div>
        <div className="mt-1.5 flex items-center gap-2 text-[14px]"><b className="text-[#17643a]">ชนะ {o.wins}</b><b className="text-[#a2283f]">แพ้ {o.losses}</b>
          {o.opponent_go_id&&<Link href={`/head-to-head?a=${p.go_id}&b=${o.opponent_go_id}`} className="ml-auto font-semibold text-[#1357a2] underline underline-offset-4">การ์ด VS →</Link>}</div></li>)}</ul>
      :<Table head={['คู่แข่ง','เจอ','ชนะ–แพ้']} cols={['','17%','26%']}>{p.opponents.filter(o=>o.opponent_key).map(o=><tr key={o.opponent_key}>
        <td className={`${td} !text-left`}>{o.opponent_go_id?<Link href={`/head-to-head?a=${p.go_id}&b=${o.opponent_go_id}`} className="font-semibold leading-snug text-[#0f3570] hover:underline"><Words text={o.opponent_name}/></Link>:<span className="font-semibold text-[#0f3570]"><Words text={o.opponent_name}/></span>}</td>
        <td className={`${td} !text-center font-bold text-[#1d4f93]`}>{o.games}</td>
        <td className={`${td} !text-center font-bold`}><span className="text-[#17643a]">{o.wins}</span>–<span className="text-[#a2283f]">{o.losses}</span></td></tr>)}</Table>)}
  </div>;
}
