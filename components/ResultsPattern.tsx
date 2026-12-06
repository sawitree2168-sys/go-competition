"use client";

import {useState} from 'react';
import Link from 'next/link';
import AthleteAvatar from './AthleteAvatar';
import CompetitionPanel from './CompetitionPanel';
import FitZoom from './FitZoom';
import type {Story} from '@/lib/site-news';
import type {WallGame} from '@/lib/news-wall';
import {wallDivisionKey} from '@/lib/wall-division';
import {athleteNameKey} from '@/lib/athlete-results.mjs';
import {wallResult} from '@/lib/news-wall-result.mjs';
import styles from './ResultsPattern.module.css';

type Player=Story['people'][number] & {sosos?:number|null};
export type ResultsExample={story:Story;games:WallGame[]};
const fmt=(value:number|null|undefined)=>value==null?'—':String(value);
function Name({player}:{player:Player}) {
 return player.athlete_id?<Link href={`/athletes/${player.athlete_id}`}>{player.full_name}</Link>:<>{player.full_name}</>;
}
function belongs(game:WallGame, player:Player){
 return player.athlete_id&&(player.athlete_id===game.blackId||player.athlete_id===game.whiteId)
  ||[game.blackName,game.whiteName].some(name=>name&&athleteNameKey(name)===athleteNameKey(player.full_name));
}
function RoundCell({player,round,games,people}:{player:Player;round:number;games:WallGame[];people:Player[]}){
 const matches=games.filter(game=>game.round===round&&belongs(game,player));
 if(matches.length!==1)return <span title={matches.length?'ข้อมูลซ้ำ รอตรวจสอบ':'ไม่มีข้อมูลรายรอบ'}>—</span>;
 const game=matches[0];
 const black=game.blackId===player.athlete_id||athleteNameKey(game.blackName)===athleteNameKey(player.full_name);
 const outcome=wallResult(game,black?game.blackId:game.whiteId);
 const opponent=black?game.whiteName:game.blackName;
 const other=people.find(p=>opponent&&athleteNameKey(p.full_name)===athleteNameKey(opponent));
 const label=outcome==='win'?'ชนะ':outcome==='loss'?'แพ้':outcome==='draw'?'เสมอ':outcome==='bye'?'ได้บาย':outcome==='not_played'?'ไม่ได้แข่ง':'รอผล';
 return <span className={styles.result} data-outcome={outcome} title={`รอบ ${round} ${label}${opponent?` • ${opponent}`:''}`}>
  {outcome==='bye'?'BYE':outcome==='pending'?'…':outcome==='not_played'?'—':`${other?.placing??'•'}${outcome==='win'?'+':outcome==='loss'?'−':'='}`}
 </span>;
}

/** Shared results pattern under review. Existing public pages are unchanged until approved. */
export default function ResultsPattern({examples}:{examples:ResultsExample[]}){
 const [example,setExample]=useState(0),[view,setView]=useState<'cards'|'wall'>('cards');
 const selected=examples[example];
 if(!selected)return <p>ยังโหลดตัวอย่างผลการแข่งขันไม่ได้ กรุณาลองใหม่</p>;
 const {story}=selected;
 const games=selected.games.filter(game=>game.division===wallDivisionKey(story.division??''));
 const rounds=Array.from({length:Math.max(0,...games.map(game=>game.round))},(_,i)=>i+1);
 return <div className={styles.pattern}>
  <div className={styles.notice}><strong>ตัวอย่างมาตรฐานผลการแข่งขัน • รอตรวจแบบ</strong><p>ทดสอบข้อมูลจากหน้าข่าวและรายการแข่งจริง ก่อนใช้รูปแบบเดียวกันทั่วเว็บไซต์</p></div>
  <label className={styles.example}>เลือกข้อมูลตัวอย่าง<select value={example} onChange={e=>setExample(Number(e.target.value))}>{examples.map(({story:s},i)=><option key={s.id} value={i}>{s.event} • {s.division}</option>)}</select></label>
  <CompetitionPanel title={`ผลการแข่งขัน ${story.division}`} context={story.event}>
   <div className={styles.heading}><small>{story.event}</small><h2>{story.division} • {story.people.length} คน</h2><p>{story.complete?'ผลครบตามข้อมูลที่บันทึก':'ข้อมูลบางส่วน • ยังไม่สรุปอันดับ'}</p></div>
   <div className={styles.tabs} data-export-ignore="true" role="group" aria-label="รูปแบบผลการแข่งขัน">
    <button aria-pressed={view==='cards'} onClick={()=>setView('cards')}>การ์ด 4 คอลัมน์</button>
    <button aria-pressed={view==='wall'} onClick={()=>setView('wall')}>วอลล์ลิสต์เต็มตาราง</button>
   </div>
   {view==='cards'?<div className={styles.cards} data-results-view="cards">
    {story.people.map((player,i)=><article className={styles.card} data-top={story.complete&&player.placing!=null&&player.placing<=3||undefined} data-export-break="true" key={player.athlete_id||player.go_id||player.full_name}>
     <header><b data-place={player.placing}>{story.complete?`อันดับ #${player.placing??'—'}`:`ลำดับ ${i+1}`}</b><span>ชนะ {player.wins}</span></header>
     <div className={styles.portrait} data-athlete-photo="true"><AthleteAvatar name={player.full_name} variant="portrait" zoom /></div>
     <h3 title={player.full_name}><Name player={player}/></h3>
     <p className={styles.school}>{player.institution||'—'}</p>
     <footer>คะแนน <b>{fmt(player.points??player.wins)}</b><span>SOS {fmt(player.sos)}</span></footer>
    </article>)}
   </div>:<div className={styles.wall} data-results-view="wall">
    <p className={styles.hint}>เริ่มต้นแบบพอดีจอ เห็นทุกคอลัมน์ • กด + เพื่ออ่านใหญ่ขึ้น หรือดูเต็มจอ</p>
    <FitZoom minWidth={1050}>
     <table aria-label={`ผลการแข่งขันครบทุกคอลัมน์ ${story.division}`}>
      <colgroup><col style={{width:65}}/><col style={{width:300}}/><col style={{width:75}}/><col style={{width:65}}/><col style={{width:65}}/>{rounds.map(n=><col key={n} style={{width:70}}/>)}<col style={{width:75}}/><col style={{width:75}}/></colgroup>
      <thead><tr><th>อันดับ</th><th>นักกีฬา / สถาบัน</th><th>คะแนน</th><th>ชนะ</th><th>แพ้</th>{rounds.map(n=><th key={n}>รอบ {n}</th>)}<th>SOS</th><th>SOSOS</th></tr></thead>
      <tbody>{story.people.map(player=><tr data-export-break="true" key={player.athlete_id||player.go_id||player.full_name}>
       <td><b>{story.complete?fmt(player.placing):'—'}</b></td>
       <th scope="row"><div className={styles.identity}><div data-athlete-photo="true"><AthleteAvatar name={player.full_name} variant="portrait" zoom/></div><span><Name player={player}/><small>{player.institution||'—'}</small></span></div></th>
       <td><b>{fmt(player.points??player.wins)}</b></td><td>{player.wins}</td><td>{player.losses}</td>
       {rounds.map(n=><td key={n}><RoundCell player={player} round={n} games={games} people={story.people}/></td>)}<td>{fmt(player.sos)}</td><td>{fmt((player as Player).sosos)}</td>
      </tr>)}</tbody>
     </table>
    </FitZoom>
    <p className={styles.hint}>{rounds.length?'เลขในช่องรอบ = อันดับคู่แข่ง • + ชนะ • − แพ้ • = เสมอ • BYE ได้บาย':'รายการนี้ยังไม่มีข้อมูลคู่แข่งรายรอบ จึงแสดงเฉพาะผลสรุปที่มีอยู่'}</p>
   </div>}
  </CompetitionPanel>
 </div>;
}
