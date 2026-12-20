"use client";

import {useContext,useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import Link from 'next/link';
import AthleteAvatar from './AthleteAvatar';
import CompetitionPanel from './CompetitionPanel';
import FitZoom,{PanelContext} from './FitZoom';
import type {Story} from '@/lib/site-news';
import type {WallGame} from '@/lib/news-wall';
import {wallDivisionKey} from '@/lib/wall-division';
import {athleteNameKey} from '@/lib/athlete-results.mjs';
import {wallResult} from '@/lib/news-wall-result.mjs';
import styles from './ResultsPattern.module.css';

import type {PatternPlayer as Player,PatternStory,PatternRound} from '@/lib/results-pattern';
export type ResultsExample={story:Story;games:WallGame[]};
const fmt=(value:number|null|undefined)=>value==null?'—':String(value);
/** Small building icon in front of the institution (owner request, 6 Dec 2026). Uses the text colour. */
function School({name}:{name?:string|null}){
 if(!name)return <>—</>;
 return <span className={styles.inst}><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 21h18M5 21V10l7-5 7 5v11M9 21v-5h6v5M10 11h4"/></svg>{name}</span>;
}
function Name({player}:{player:Player}) {
 return player.athlete_id?<Link href={`/athletes/${player.athlete_id}`}>{player.full_name}</Link>:/^GO[0-9-]+$/.test(player.go_id)?<Link href={`/athletes/history/${player.go_id}`}>{player.full_name}</Link>:<>{player.full_name}</>;
}
function belongs(game:WallGame, player:Player){
 return player.athlete_id?player.athlete_id===game.blackId||player.athlete_id===game.whiteId
  :[game.blackName,game.whiteName].some(name=>name&&athleteNameKey(name)===athleteNameKey(player.full_name));
}
/**
 * One popup, mounted on the page body only while open. Inside the zoomed table every tap on the popup also counted
 * as a tap on the table, so the wall list went full screen behind it and the page seemed frozen (tablets, Dec 2026).
 */
function RoundDialog({title,onClose,children}:{title:string;onClose:()=>void;children:React.ReactNode}){
 const dialog=useRef<HTMLDialogElement>(null);
 useEffect(()=>{
  const node=dialog.current;
  const focused=document.activeElement as HTMLElement|null;
  if(node&&!node.open)node.showModal();
  return ()=>{node?.close();focused?.focus({preventScroll:true});};
 },[]);
 return createPortal(<dialog ref={dialog} className={styles.roundDialog} aria-label={title} onClose={onClose}
  onClick={event=>{event.stopPropagation();if(event.target===event.currentTarget)onClose();}}><div className={styles.roundDialogBody}>{children}</div></dialog>,document.body);
}
function SavedRoundCell({player,cell}:{player:Player;cell:PatternRound}){
 const [open,setOpen]=useState(false);
 const outcome=cell.outcome==='bye'?'ได้บาย':cell.outcome==='not_played'?'ไม่ได้แข่ง':cell.walkover?(cell.outcome==='win'?'ชนะผ่าน':'แพ้ผ่าน'):cell.outcome==='win'?'ชนะ':cell.outcome==='loss'?'แพ้':cell.outcome==='draw'?'เสมอ':'รอผล';
 const title=`รอบ ${cell.round} · ${player.full_name} · ${outcome}${cell.opponent?` · พบ ${cell.opponent}`:''}`;
 const valid=(id?:string|null)=>Boolean(id&&/^GO[0-9-]{6,24}$/.test(id));
 const leftId=valid(player.go_id)?player.go_id:player.athlete_id;
 const rightId=valid(cell.opponent_go_id)?cell.opponent_go_id:cell.opponent_athlete_id;
 return <><button type="button" className={`${styles.result} ${styles.roundButton}`} data-outcome={cell.outcome} title={title} aria-label={title} onClick={()=>setOpen(true)}>{cell.token||'—'}{cell.walkover?'*':''}</button>
  {open&&<RoundDialog title={title} onClose={()=>setOpen(false)}>
   <header><h3>ผลการแข่งขัน · รอบ {cell.round}</h3><button type="button" autoFocus onClick={()=>setOpen(false)} aria-label="ปิดผลการแข่งขัน">✕</button></header>
   <p><b>{player.full_name}</b></p><p>{cell.opponent?<>พบ <b>{cell.opponent}</b></>:outcome}</p>
   <p className={styles.result} data-outcome={cell.outcome}>{outcome}{cell.walkover?' (ไม่ได้เล่นจริง)':''}</p>
   <nav aria-label="ดูข้อมูลนักกีฬาและการพบกัน">
    {cell.opponent_athlete_id?<Link href={`/athletes/${cell.opponent_athlete_id}`}>ดูโปรไฟล์คู่แข่ง →</Link>:valid(cell.opponent_go_id)&&<Link href={`/athletes/history/${cell.opponent_go_id}`}>ดูโปรไฟล์คู่แข่ง →</Link>}
    {leftId&&rightId&&leftId!==rightId&&<Link prefetch={false} href={`/head-to-head?${new URLSearchParams({a:leftId,b:rightId})}`}>ดูประวัติการพบกัน →</Link>}
    {cell.opponent&&!cell.opponent_athlete_id&&!valid(cell.opponent_go_id)&&<span className="text-sm text-[#786330]">ยังไม่เชื่อมโปรไฟล์คู่แข่ง</span>}
   </nav>
  </RoundDialog>}
 </>;
}
function RoundCell({player,round,games,people}:{player:Player;round:string;games:WallGame[];people:Player[]}){
 const saved=player.round_results?.find(cell=>cell.round===round);
 if(saved)return <SavedRoundCell player={player} cell={saved}/>;
 const matches=games.filter(game=>game.round===Number(round)&&belongs(game,player));
 if(matches.length!==1)return <span title={matches.length?'ข้อมูลซ้ำ รอตรวจสอบ':'ไม่มีข้อมูลรายรอบ'}>—</span>;
 const game=matches[0];
 const black=player.athlete_id?game.blackId===player.athlete_id:athleteNameKey(game.blackName)===athleteNameKey(player.full_name);
 const outcome=wallResult(game,black?game.blackId:game.whiteId);
 const opponent=black?game.whiteName:game.blackName;
 const opponentId=black?game.whiteId:game.blackId;
 const peers=people.filter(p=>p.athlete_id? p.athlete_id===opponentId:opponent&&athleteNameKey(p.full_name)===athleteNameKey(opponent));
 const other=peers.length===1?peers[0]:undefined;
 const label=outcome==='win'?'ชนะ':outcome==='loss'?'แพ้':outcome==='draw'?'เสมอ':outcome==='bye'?'ได้บาย':outcome==='not_played'?'ไม่ได้แข่ง':'รอผล';
 return <SavedRoundCell player={player} cell={{round,token:outcome==='bye'?'BYE':outcome==='pending'?'…':outcome==='not_played'?'—':`${other?.placing??'•'}${outcome==='win'?'+':outcome==='loss'?'−':'='}`,outcome,label,
  opponent,opponent_athlete_id:opponentId,opponent_go_id:other?.go_id??null,walkover:['black_win_forfeit','white_win_forfeit','double_forfeit'].includes(game.result??'')}}/>;
}

/** Approved shared view used by news, live results, archives and organizer reports. */
export function ResultsContent({story,games:allGames=[],view:controlledView,onViewChange,showHeading=true,showControls=true,roundLabels,ranked:rankedProp,mine,mineLabel='นักเรียนสถาบัน',hints=true}:{
 story:PatternStory;games?:WallGame[];view?:'cards'|'wall';onViewChange?:(view:'cards'|'wall')=>void;
 showHeading?:boolean;showControls?:boolean;roundLabels?:string[];ranked?:boolean;
 /** Institution pages: mark their own students (athlete id or GO ID) in cards and wall list. */
 mine?:(player:Player)=>boolean;mineLabel?:string;
 /** Several tables on one page: the page explains zoom and symbols once, not under every table. */
 hints?:boolean;
}){
 const [localView,setLocalView]=useState<'cards'|'wall'>('wall');
 const view=controlledView??localView,ranked=rankedProp??story.complete;
 const changeView=(next:'cards'|'wall')=>{setLocalView(next);onViewChange?.(next);};
 const games=allGames.filter(game=>game.division===wallDivisionKey(story.division??''));
 const rounds=roundLabels??[...new Set([...games.map(game=>String(game.round)),...story.people.flatMap(player=>(player.round_results??[]).map(cell=>cell.round))])].sort((a,b)=>a.localeCompare(b,'en',{numeric:true}));
 return <div className={styles.pattern} data-results-pattern="approved-v1">
   {showHeading&&<div className={styles.heading}><small>{story.event}</small><h2>{story.division} • {story.people.length} คน</h2><p>{story.complete?'ผลครบตามข้อมูลที่บันทึก':'ข้อมูลบางส่วน • ยังไม่สรุปอันดับ'}</p></div>}
   {showControls&&<div className={styles.tabs} data-export-ignore="true" role="group" aria-label="รูปแบบผลการแข่งขัน">
    <button type="button" aria-pressed={view==='wall'} onClick={()=>changeView('wall')}>☷ ตารางวอลิส</button>
    <button type="button" aria-pressed={view==='cards'} onClick={()=>changeView('cards')}>▦ แบบการ์ด</button>
   </div>}
   {view==='cards'?<div className={styles.cards} data-results-view="cards">
    {story.people.map((player,i)=><article className={styles.card} data-mine={mine?.(player)||undefined} data-top={ranked&&!player.withdrawn&&player.placing!=null&&player.placing<=3||undefined} data-export-break="true" key={`${player.pool_label??''}:${player.athlete_id||player.go_id||player.full_name}`}>
     <header><b data-place={player.placing}>{player.withdrawn?'ถอนตัว':ranked?`อันดับ ${player.place_label??(player.placing==null?'—':`#${player.placing}`)}`:`ลำดับ ${i+1}`}</b><span>ชนะ {player.wins_unknown?'—':player.wins}</span></header>
     {mine?.(player)&&<i className={styles.mine}>● {mineLabel}</i>}
     <div className={styles.portrait} data-athlete-photo="true"><AthleteAvatar src={player.photo} name={player.full_name} variant="portrait" zoom /></div>
     <h3 title={player.full_name}><Name player={player}/></h3>
     <p className={styles.school}>{player.division_label??<School name={player.institution}/>}{player.pool_label?` • สาย ${player.pool_label}`:''}{player.award?<span className={styles.award}>{player.award}</span>:null}</p>
     <footer>คะแนน <b>{fmt(player.points??player.wins)}</b><span>SOS {fmt(player.sos)}</span></footer>
    </article>)}
   </div>:<div className={styles.wall} data-results-view="wall">
    {hints&&<p className={styles.hint} data-export-ignore="true">เริ่มต้นแบบพอดีจอ เห็นทุกคอลัมน์ • กด + เพื่ออ่านใหญ่ขึ้น หรือดูเต็มจอ</p>}
    <FitZoom minWidth={1050}>
     <table aria-label={`ผลการแข่งขันครบทุกคอลัมน์ ${story.division}`}>
      <colgroup><col style={{width:65}}/><col style={{width:300}}/><col style={{width:75}}/><col style={{width:65}}/><col style={{width:65}}/>{rounds.map(n=><col key={n} style={{width:70}}/>)}<col style={{width:75}}/><col style={{width:75}}/></colgroup>
      <thead><tr><th>อันดับ</th><th>{story.people.some(p=>p.division_label)?'นักกีฬา / รุ่น':'นักกีฬา / สถาบัน'}</th><th>คะแนน</th><th>ชนะ</th><th>แพ้</th>{rounds.map(n=><th key={n}>รอบ {n}</th>)}<th>SOS</th><th>SOSOS</th></tr></thead>
      <tbody>{story.people.map(player=><tr data-mine={mine?.(player)||undefined} data-export-break="true" key={`${player.pool_label??''}:${player.athlete_id||player.go_id||player.full_name}`}>
       <td><b>{player.withdrawn?'ถอนตัว':ranked?(player.place_label??fmt(player.placing)):'—'}</b></td>
       <th scope="row"><div className={styles.identity}><div data-athlete-photo="true"><AthleteAvatar src={player.photo} name={player.full_name} variant="portrait" zoom/></div><span>{mine?.(player)&&<i className={styles.mine}>● {mineLabel}</i>}<Name player={player}/><small>{player.division_label??<School name={player.institution}/>}{player.award?` • ${player.award}`:''}{player.pool_label?` • สาย ${player.pool_label}`:''}</small></span></div></th>
       <td><b>{fmt(player.points??player.wins)}</b></td><td>{player.wins_unknown?'—':player.wins}</td><td>{player.losses_unknown?'—':player.losses}</td>
       {rounds.map(n=><td key={n}><RoundCell player={player} round={n} games={games} people={story.people}/></td>)}<td>{fmt(player.sos)}</td><td>{fmt((player as Player).sosos)}</td>
      </tr>)}</tbody>
     </table>
    </FitZoom>
    {(hints||!rounds.length)&&<p className={styles.hint}>{rounds.length?'เลขในช่องรอบ = อันดับคู่แข่ง • + ชนะ • − แพ้ • = เสมอ • BYE ได้บาย':'รายการนี้ยังไม่มีข้อมูลคู่แข่งรายรอบ จึงแสดงเฉพาะผลสรุปที่มีอยู่'}</p>}
   </div>}
 </div>;
}

/** Reuse an existing surrounding report panel where one is already mounted. */
export function EventResults({story,games=[],...props}:Parameters<typeof ResultsContent>[0]){
 const panel=useContext(PanelContext);
 const content=<ResultsContent story={story} games={games} {...props}/>;
 return panel?content:<CompetitionPanel title={`ผลการแข่งขัน ${story.division}`} context={story.event}>{content}</CompetitionPanel>;
}

/** Saved demonstration of the same component used by the production pages. */
export default function ResultsPattern({examples}:{examples:ResultsExample[]}){
 const [example,setExample]=useState(0);
 const selected=examples[example];
 if(!selected)return <p>ยังโหลดตัวอย่างผลการแข่งขันไม่ได้ กรุณาลองใหม่</p>;
 return <div className={styles.pattern}>
  <div className={styles.notice}><strong>มาตรฐานผลการแข่งขันที่อนุมัติแล้ว</strong><p>การ์ด 4 คอลัมน์ และวอลล์ลิสต์พอดีจอ • ใช้รูปแบบเดียวกันทุกหน้า</p></div>
  <label className={styles.example}>เลือกข้อมูลตัวอย่าง<select value={example} onChange={e=>setExample(Number(e.target.value))}>{examples.map(({story:s},i)=><option key={s.id} value={i}>{s.event} • {s.division}</option>)}</select></label>
  <EventResults key={selected.story.id} story={selected.story} games={selected.games}/>
 </div>;
}
