'use client';
import {Fragment,useMemo,useState} from 'react';
import Link from 'next/link';
import AthleteAvatar from './AthleteAvatar';
import type {AthleteHistoryProfile,Placing} from '@/lib/central-history';
import {historyWallHref} from '@/lib/history-wall-href';
import {RoundCell,TONE,LABEL,Words} from '@/app/institution/_ui/RoundCard';
import {DisplayModeToggle,type DisplayMode} from '@/app/institution/_ui/DisplayMode';

export type Game=AthleteHistoryProfile['games'][number];
export type Tab='events'|'rounds'|'level'|'rivals';
export const thDate=(d:string|null,year:number|null)=>d?new Date(`${d}T00:00:00+07:00`).toLocaleDateString('th-TH',{day:'numeric',month:'short',year:'2-digit',timeZone:'Asia/Bangkok'}):year==null?"—":`ปี ${year+543}`;
/** history outcome -> the colour keys used by RoundCell */
export const key=(g:Game)=>g.kind==='bye'?'bye':g.kind==='not_played'?'draw':g.outcome==='win'?'win':g.outcome==='loss'?'loss':g.outcome==='draw'?'draw':'pending';
export const label=(g:Game)=>g.kind==='walkover'?(g.outcome==='win'?'ชนะผ่าน':'แพ้ผ่าน'):g.kind==='not_played'?'ไม่ได้แข่ง':LABEL[key(g)];
export const played=(g:Game)=>g.kind==='played'||g.kind==='walkover';
/** results of events run on this site open the event page; imported history opens its wall list */
export const wallHref=(id:string,division:string)=>id.startsWith('web:')?`/tournaments/${encodeURIComponent(id.slice(4))}`:historyWallHref(id,division);

export type Event={id:string;title:string;date:string|null;year:number;division:string;games:Game[];placing?:Placing;wins:number;losses:number;rate:number|null;delta:number|null};

/** Bold frame used by every block on the page. */
export const frame='rounded-2xl border-[2.5px] border-[#2f6fc4] bg-white shadow-[0_3px_0_#c7d9f2]';

export function Delta({d,small=false}:{d:number|null;small?:boolean}){
  if(d==null)return <span className={`${small?'text-[11px]':'text-[12px]'} font-semibold text-[#8a9bb2]`}>รายการแรก</span>;
  const up=d>0,same=d===0;
  return <span className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 ${small?'text-[11px]':'text-[12px]'} font-bold ${up?'bg-[#dff3e6] text-[#17643a]':same?'bg-[#eef2f7] text-[#41556f]':'bg-[#fde8ec] text-[#a2283f]'}`}>{up?'▲ +':same?'● ':'▼ '}{d}%</span>;
}

export function EventCard({e}:{e:Event}){
  const [open,setOpen]=useState(false);
  const rounds=e.games.map((g,i)=>({n:Number(g.round_label)||i+1,g}));
  const total=Math.max(...rounds.map(r=>r.n),rounds.length);
  const cols=Math.min(5,Math.max(1,total));
  return <li className={`list-none overflow-hidden ${frame}`}>
    <div className="flex items-start gap-3 border-b-2 border-[#d4e3f6] bg-gradient-to-r from-[#eef5ff] to-white p-3.5">
      <div className="min-w-0 flex-1">
        <h3 className="text-[16px] font-bold leading-snug text-[#0f3570]"><Words text={e.title}/></h3>
        <p className="mt-0.5 text-[13px] text-[#4f6683]"><span className="inline-block">{thDate(e.date,e.year)}</span> · <span className="inline-block">{e.division}</span></p>
      </div>
      {e.placing&&<span className="shrink-0 rounded-xl border-2 border-[#e2b93b] bg-[#fff6d6] px-2.5 py-1 text-center leading-tight text-[#5a4300]"><span className="block text-[11px] font-bold">อันดับ</span><b className="text-[19px]">{e.placing.place}</b><span className="text-[12px] font-semibold">/{e.placing.players}</span></span>}
    </div>
    <div className="grid gap-1.5 px-3.5 pt-3" style={{gridTemplateColumns:`repeat(${cols},minmax(0,1fr))`}}>
      {Array.from({length:total},(_,i)=>{const r=rounds.find(x=>x.n===i+1);return <RoundCell key={i} round={i+1} cell={r?{outcome:key(r.g),board:null}:undefined}/>;})}
    </div>
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 px-3.5 py-2.5 text-[14px]">
      <b className="text-[#17643a]">ชนะ {e.wins}</b><b className="text-[#a2283f]">แพ้ {e.losses}</b>
      <span className="font-semibold text-[#123b72]">· ชนะ {e.rate??'—'}%</span><Delta d={e.delta}/>
      <Link href={wallHref(e.id,e.division)} className="ml-auto font-semibold text-[#1357a2] underline underline-offset-4">วอลลิสต์ →</Link>
    </div>
    {open?<ol className="m-0 divide-y divide-[#e2ebf6] border-t-2 border-[#d4e3f6] p-0">{rounds.map(({n,g})=><li key={g.id} className="flex list-none items-center gap-2.5 px-3.5 py-2.5 text-[14px]">
        <span className="w-[3.8rem] shrink-0 whitespace-nowrap font-bold text-[#36577f]">รอบ {n}</span>
        <span className="min-w-0 flex-1 leading-snug text-[#173f73]">{g.kind==='bye'?'ได้บาย':g.opponent_go_id?<Link href={`/athletes/history/${encodeURIComponent(g.opponent_go_id)}`} className="hover:underline">พบ <Words text={g.opponent_name??'—'}/></Link>:<>พบ <Words text={g.opponent_name??'—'}/></>}</span>
        <span className={`min-w-[3.2rem] shrink-0 rounded-lg border-2 px-2 py-1 text-center font-bold ${TONE[key(g)]}`}>{label(g)}</span></li>)}
        <li className="list-none"><button type="button" onClick={()=>setOpen(false)} className="min-h-11 w-full text-[14px] font-semibold text-[#1357a2]">ย่อ ▴</button></li></ol>
      :<button type="button" onClick={()=>setOpen(true)} className="min-h-11 w-full border-t-2 border-[#d4e3f6] text-[14px] font-semibold text-[#1357a2]">ดูคู่แข่งทุกรอบ ▾</button>}
  </li>;
}

export const th='border-b-2 border-[#1a4c96] bg-[#1550ad] px-2 py-2.5 text-[13px] font-bold text-white';
export const td='border-b border-[#d9e5f4] px-2 py-2.5 align-middle';
export function Table({head,children,cols}:{head:React.ReactNode[];children:React.ReactNode;cols:string[]}){
  return <div className={`overflow-hidden ${frame}`}><table className="w-full table-fixed border-collapse text-left text-[14px]">
    <colgroup>{cols.map((w,i)=><col key={i} style={w?{width:w}:undefined}/>)}</colgroup>
    <thead><tr>{head.map((h,i)=><th key={i} className={`${th} ${i?'!text-center':'!text-left'}`}>{h}</th>)}</tr></thead>
    <tbody>{children}</tbody></table></div>;
}

/** Events grouped per event+division with win rate and development (shared by every profile view). */
export function useProfileData(p:AthleteHistoryProfile){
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
  const s=p.stats;const pct=s.games?Math.round(s.wins/s.games*100):null;
  const rated=[...events].reverse().filter(e=>e.rate!=null);
  const first=rated[0],last=rated.at(-1);
  const growth=rated.length>1&&first&&last?last.rate!-first.rate!:null;
  const lv=p.level_history;const path=[...new Set((lv?.items??[]).map(i=>i.level_at_time).filter((x):x is string=>!!x))];
  return {events,pct,rated,first,last,growth,lv,path};
}

/** History lists (events / rounds / rivals) in card or table view — unchanged from the approved profile. */
export function HistoryView({p,events,tab,mode}:{p:AthleteHistoryProfile;events:Event[];tab:'events'|'rounds'|'rivals';mode:DisplayMode}){
  if(tab==='events')return (mode==='cards'
      ?<ul className="m-0 space-y-3 p-0">{events.map(e=><EventCard key={`${e.id}|${e.division}`} e={e}/>)}{!events.length&&<li className={`list-none p-4 text-center text-[#5b6f88] ${frame}`}>ยังไม่มีผลที่ตรวจสอบแล้วในปีนี้</li>}</ul>
      :<Table head={['รายการ','อันดับ','ชนะ–แพ้','%ชนะ']} cols={['','17%','19%','22%']}>{events.map(e=><tr key={`${e.id}|${e.division}`}>
        <td className={`${td} !text-left`}><Link href={wallHref(e.id,e.division)} className="block font-bold leading-snug text-[#0f3570] hover:underline"><Words text={e.title}/></Link><span className="text-[12px] text-[#5b6f88]">{thDate(e.date,e.year)} · {e.division}</span></td>
        <td className={`${td} !text-center`}>{e.placing?<><b className="text-[16px] text-[#5a4300]">{e.placing.place}</b><span className="block text-[11px] text-[#7b8da4]">/{e.placing.players}</span></>:'—'}</td>
        <td className={`${td} !text-center font-bold`}><span className="text-[#17643a]">{e.wins}</span>–<span className="text-[#a2283f]">{e.losses}</span></td>
        <td className={`${td} !text-center`}><b className="block text-[15px] text-[#0f3570]">{e.rate??'—'}%</b><Delta d={e.delta} small/></td></tr>)}</Table>);
  if(tab==='rounds')return (mode==='cards'
      ?<div className="space-y-3">{events.map(e=><section key={`${e.id}|${e.division}`} className={`overflow-hidden ${frame}`}>
        <h3 className="border-b-2 border-[#d4e3f6] bg-gradient-to-r from-[#eef5ff] to-white px-3.5 py-2.5 text-[15px] font-bold leading-snug text-[#0f3570]"><Words text={e.title}/> <span className="text-[13px] font-normal text-[#5b6f88]">· {thDate(e.date,e.year)}</span></h3>
        <ol className="m-0 divide-y divide-[#e2ebf6] p-0">{e.games.map((g,i)=><li key={g.id} className="flex list-none items-center gap-2.5 px-3.5 py-2.5 text-[14px]">
          <span className="w-[3.8rem] shrink-0 whitespace-nowrap font-bold text-[#36577f]">รอบ {g.round_label||i+1}</span>
          <span className="min-w-0 flex-1 leading-snug text-[#173f73]">{g.kind==='bye'?'ได้บาย':<>พบ <Words text={g.opponent_name??'—'}/></>}</span>
          <span className={`min-w-[3.2rem] shrink-0 rounded-lg border-2 px-2 py-1 text-center font-bold ${TONE[key(g)]}`}>{label(g)}</span></li>)}</ol>
      </section>)}</div>
      :<Table head={['รอบ','คู่แข่ง','ผล']} cols={['20%','','24%']}>{events.map(e=><Fragment key={`${e.id}|${e.division}`}>
        <tr><td colSpan={3} className="border-b-2 border-[#c9daf1] bg-[#eef5ff] px-2 py-2 text-[13px] font-bold leading-snug text-[#0f3570]"><Words text={e.title}/> <span className="font-normal text-[#5b6f88]">· {thDate(e.date,e.year)}</span></td></tr>
        {e.games.map((g,i)=><tr key={g.id}><td className={`${td} !text-left whitespace-nowrap font-bold text-[#36577f]`}>รอบ {g.round_label||i+1}</td><td className={`${td} !text-left leading-snug text-[#173f73]`}>{g.kind==='bye'?'ได้บาย':<Words text={g.opponent_name??'—'}/>}</td><td className={`${td} !text-center`}><span className={`inline-block min-w-[3rem] rounded-lg border-2 px-1.5 py-0.5 font-bold ${TONE[key(g)]}`}>{label(g)}</span></td></tr>)}
      </Fragment>)}</Table>);
  return (mode==='cards'
      ?<ul className="m-0 grid gap-2 p-0">{p.opponents.filter(o=>o.opponent_key).map(o=><li key={o.opponent_key} className={`list-none px-3.5 py-3 ${frame}`}>
        <div className="flex items-center gap-2"><span className="min-w-0 flex-1 text-[15px] font-bold leading-snug text-[#0f3570]"><Words text={o.opponent_name}/></span><span className="shrink-0 rounded-full border-2 border-[#aac5ee] bg-[#eaf2ff] px-2.5 text-[13px] font-bold text-[#1d4f93]">เจอ {o.games}</span></div>
        <div className="mt-1.5 flex items-center gap-2 text-[14px]"><b className="text-[#17643a]">ชนะ {o.wins}</b><b className="text-[#a2283f]">แพ้ {o.losses}</b>
          {o.opponent_go_id&&<Link href={`/head-to-head?a=${p.go_id}&b=${o.opponent_go_id}`} className="ml-auto font-semibold text-[#1357a2] underline underline-offset-4">การ์ด VS →</Link>}</div></li>)}</ul>
      :<Table head={['คู่แข่ง','เจอ','ชนะ–แพ้']} cols={['','17%','26%']}>{p.opponents.filter(o=>o.opponent_key).map(o=><tr key={o.opponent_key}>
        <td className={`${td} !text-left`}>{o.opponent_go_id?<Link href={`/head-to-head?a=${p.go_id}&b=${o.opponent_go_id}`} className="font-semibold leading-snug text-[#0f3570] hover:underline"><Words text={o.opponent_name}/></Link>:<span className="font-semibold text-[#0f3570]"><Words text={o.opponent_name}/></span>}</td>
        <td className={`${td} !text-center font-bold text-[#1d4f93]`}>{o.games}</td>
        <td className={`${td} !text-center font-bold`}><span className="text-[#17643a]">{o.wins}</span>–<span className="text-[#a2283f]">{o.losses}</span></td></tr>)}</Table>);
}

/** Level path, win rate per event and timeline (พัฒนาการ). */
export function LevelView({events,rated,growth,lv,path}:Pick<ReturnType<typeof useProfileData>,'events'|'rated'|'growth'|'lv'|'path'>){
  return <section className={`p-3.5 ${frame}`}>
      {path.length>0&&<div className="mb-3 flex flex-wrap items-center gap-1.5">{path.map((l,i)=><span key={l} className="flex items-center gap-1.5">{i>0&&<span className="font-bold text-[#8a9bb2]">→</span>}<span className={`rounded-full border-2 px-3 py-1 text-[14px] font-bold ${i===path.length-1?'border-[#d4a634] bg-[#1550ad] text-white':'border-[#aac5ee] bg-[#eaf2ff] text-[#1d4f93]'}`}>{l}</span></span>)}</div>}
      {rated.length>0&&<div className="mb-4 rounded-xl border-2 border-[#d4e3f6] p-3">
        <p className="mb-2 text-[14px] font-bold text-[#0f3570]">อัตราชนะแต่ละรายการ {growth!=null&&<span className={growth>0?'text-[#17643a]':growth<0?'text-[#a2283f]':'text-[#41556f]'}>({growth>0?'+':''}{growth}% จากรายการแรก)</span>}</p>
        <div className="flex h-36 items-end gap-2">{rated.map(e=><div key={`${e.id}|${e.division}`} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1">
          <b className="text-[12px] text-[#0f3570]">{e.rate}%</b>
          <div className={`w-full rounded-t-lg border-2 ${e.delta!=null&&e.delta>0?'border-[#2f9a5d] bg-[#8fd3aa]':e.delta!=null&&e.delta<0?'border-[#c94a60] bg-[#f3b3bf]':'border-[#2f6fc4] bg-[#a9c8f0]'}`} style={{height:`${Math.max(4,e.rate!)}%`}}/>
          <span className="w-full truncate text-center text-[10px] text-[#5b6f88]">{thDate(e.date,e.year)}</span></div>)}</div>
      </div>}
      <ol className="m-0 border-l-[3px] border-[#b9cff0] p-0 pl-4">{[...(lv?.items??[])].reverse().map((it,i)=>{const ev=it.event_id?events.find(e=>e.id===it.event_id):undefined;return <li key={i} className="relative list-none pb-3.5">
        <span className={`absolute -left-[24px] top-1 h-4 w-4 rounded-full border-[3px] border-white ${it.kind==='dan'||it.level_changed?'bg-[#e0a800]':'bg-[#1550ad]'}`}/>
        <p className="text-[12px] text-[#6a7f9b]">{thDate(it.event_date,it.event_year)} · ระดับ {it.level_at_time??'—'}</p>
        {it.kind==='dan'?<p className="text-[15px] font-bold text-[#8a5a00]">⬆ {it.title}</p>
          :<p className="text-[15px] font-semibold leading-snug text-[#0f3570]"><Words text={it.title}/>{it.placings?.[0]&&<span className="font-normal text-[#5b6f88]"> · ที่ {it.placings[0].place}/{it.placings[0].players}</span>}</p>}
        {ev&&ev.rate!=null&&<p className="mt-0.5 flex items-center gap-1.5 text-[13px] text-[#36577f]">ชนะ {ev.rate}% <Delta d={ev.delta} small/></p>}
      </li>;})}</ol>
      <p className="mt-1 text-[12px] text-[#7b8da4]">พัฒนาการ = อัตราชนะเทียบกับรายการก่อนหน้า · คิวคิดจากรุ่นที่ลงแข่ง · ดั้งยึดทำเนียบดั้งสมาคม</p>
    </section>;
}

/** Phone-first athlete history: bold header card, development %, one tab at a time, card or table view. */
export default function HistoryProfileMobile({profile:p}:{profile:AthleteHistoryProfile}){
  const [tab,setTab]=useState<Tab>('events');
  const [mode,setModeState]=useState<DisplayMode>(()=>{try{return typeof window!=='undefined'&&window.localStorage.getItem('gt-profile-view')==='table'?'table':'cards';}catch{return 'cards';}});
  const setMode=(v:DisplayMode)=>{setModeState(v);try{window.localStorage.setItem('gt-profile-view',v);}catch{}};
  const {events,pct,rated,first,last,growth,lv,path}=useProfileData(p);const s=p.stats;
  const tabs:[Tab,string][]=[['events','ผลงาน'],['rounds','รายรอบ'],['level','พัฒนาการ'],['rivals','คู่แข่ง']];
  return <div className="mx-auto max-w-2xl space-y-3">
    <section className="overflow-hidden rounded-2xl border-[3px] border-[#d4a634] bg-gradient-to-br from-[#0b3d91] via-[#1150a8] to-[#1d6fd6] p-3.5 text-white shadow-[0_4px_0_#b88a1f]">
      <div className="flex items-center gap-3.5">
        <span className="block h-[96px] w-[76px] shrink-0 overflow-hidden rounded-xl border-[3px] border-white/90"><AthleteAvatar src={p.photo??null} name={p.full_name} variant="portrait" zoom className="h-full w-full"/></span>
        <div className="min-w-0">
          <h2 className="text-[21px] font-bold leading-snug"><Words text={p.full_name}/></h2>
          {p.go_id&&<p className="text-[13px] font-semibold text-[#ffe08a]">{p.go_id}</p>}
          {lv?.current?.label&&<span className="mt-1 inline-block rounded-full border-2 border-[#ffd34d] bg-[#ffd34d] px-3 py-0.5 text-[14px] font-bold text-[#3d2c00]">{lv.current.label}{lv.current.dan_number?` · เลขดั้ง ${lv.current.dan_number}`:''}</span>}
        </div>
      </div>
      <div className="mt-3 grid grid-cols-4 gap-1.5 text-center">
        {([['เกม',s.games,'text-[#0f3570]'],['ชนะ',s.wins,'text-[#17643a]'],['แพ้',s.losses,'text-[#a2283f]'],['ชนะ%',pct==null?'—':`${pct}%`,'text-[#0f3570]']] as const).map(([t,v,c])=><div key={t} className="rounded-xl border-2 border-white bg-white py-2 shadow-sm"><b className={`block text-[21px] leading-tight ${c}`}>{v}</b><span className="text-[12px] font-semibold text-[#4f6683]">{t}</span></div>)}
      </div>
      <div className="mt-2 flex items-center gap-2 rounded-xl bg-white/15 px-3 py-2 text-[14px]">
        <span className="font-semibold">พัฒนาการ</span>
        {growth==null?<span className="ml-auto text-[13px] opacity-90">ต้องมีอย่างน้อย 2 รายการ</span>:<>
          <span className="ml-auto whitespace-nowrap text-[13px] opacity-90">{first!.rate}% → {last!.rate}%</span>
          <span className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-[14px] font-bold ${growth>0?'bg-[#2fb36a] text-white':growth<0?'bg-[#e0566e] text-white':'bg-white text-[#0f3570]'}`}>{growth>0?'▲ +':growth<0?'▼ ':''}{growth}%</span></>}
      </div>
      {growth!=null&&path.length>1&&<p className="mt-1.5 rounded-lg bg-[#ffd34d]/20 px-2.5 py-1 text-[12px]">ขึ้นระดับระหว่างปี ({path.join(' → ')}) · รุ่นสูงขึ้นคู่แข่งเก่งขึ้น อัตราชนะจึงอาจลดลงได้</p>}
      <p className="mt-1.5 text-[12px] opacity-85">{p.coverage.year==null?'ทุกปี':`ปี ${p.coverage.year+543}`} · {s.events} รายการ · นับเฉพาะผลที่ตรวจสอบแล้ว</p>
    </section>

    <div className="sticky top-0 z-10 space-y-2 bg-[#eef4fc] pb-1 pt-1">
      <nav className="grid grid-cols-4 gap-1 rounded-2xl border-[2.5px] border-[#2f6fc4] bg-white p-1" aria-label="ข้อมูลนักกีฬา">
        {tabs.map(([k,t])=><button key={k} type="button" aria-current={tab===k?'page':undefined} onClick={()=>setTab(k)} className={`min-h-11 rounded-xl text-[14px] font-bold ${tab===k?'bg-[#1550ad] text-white shadow-[inset_0_-3px_0_#d4a634]':'text-[#1d4f93]'}`}>{t}</button>)}
      </nav>
      {tab!=='level'&&<div className="flex justify-end"><DisplayModeToggle mode={mode} onChange={setMode}/></div>}
    </div>

    {(tab==='events'||tab==='rounds'||tab==='rivals')&&<HistoryView p={p} events={events} tab={tab} mode={mode}/>}

    {tab==='level'&&<LevelView events={events} rated={rated} growth={growth} lv={lv} path={path}/>}
  </div>;
}
