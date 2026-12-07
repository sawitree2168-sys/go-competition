"use client";
import {useEffect,useRef,useState} from "react";
import AthletePhotoViewer from "@/components/AthletePhotoViewer";
import AthleteAvatar from "@/components/AthleteAvatar";
import pattern from "@/components/ResultsPattern.module.css";
import type {HistoryWall} from "@/lib/history-walllist";
import type {FanData} from "@/lib/go-fan-data";
import {roundsOf} from "@/lib/competition-day.mjs";
import {fanOutcome} from "@/lib/go-fan.mjs";
import type {Rec,Student} from "./bits";
import "@/app/competition/competition.css";
import styles from "./InstitutionResults.module.css";

export type WallCell={round:number;opponent:string;board:number|null;colour:string;label:string;kind:string};
export type WallRow={key:string;student?:Student;record:Rec;rounds:number;cells:WallCell[];score:number|null;sos:number|null;sosos:number|null;pos:number|null;roundLabel?:string;
 /** Award once the organizer confirmed results (same as the prizes page): 🏆 place or 🥇/🥈/🥉 medal. */
 award?:string|null;medal?:"gold"|"silver"|"bronze"|null;wins?:number|null};

/** Preserve source scores/rank; missing details never become invented wins, opponents or totals. */
export function buildWallRow(record:Rec,student?:Student,data?:FanData,history?:HistoryWall):WallRow {
 if(record.source==="history"){
  // GO ID is the identity key; never match historical players by display name.
  const goId=record.history_go_id??student?.go_id;
  const source=goId?history?.rows.find(row=>row.go_id===goId):undefined;
  const tokens=source?.rounds??[];
  const numbered=history?.has_rounds===true;
  const cells:WallCell[]=tokens.map((token,index)=>({
   round:numbered&&/^\d+$/.test(token.round)?Number(token.round):index+1,
   opponent:token.opponent??(token.outcome==="bye"?"ไม่มีคู่แข่งขัน":"—"),
   board:null,colour:"ไม่ระบุสีหมาก",
   label:token.outcome==="bye"?"บาย":token.outcome==="win"?(token.walkover?"ชนะผ่าน":"ชนะ"):token.outcome==="loss"?(token.walkover?"แพ้ผ่าน":"แพ้"):token.outcome==="draw"?"เสมอ":"ไม่ได้แข่ง",
   kind:token.outcome==="bye"?"win":token.outcome
  }));
  return {key:`${record.tournament_id}:${record.division_id}:${record.athlete_id}`,student,record,cells,
   rounds:Math.max(history?.rounds??0,...cells.map(c=>c.round),0),roundLabel:numbered?"รอบ":"เกม",
   score:source?.points??null,sos:source?.sos??null,sosos:source?.sosos??null,
   pos:source?.source_place??record.pos??source?.place??null};
 }

 const d=data?.divisions.find(d=>d.division.id===record.division_id);
 const standing=d?.standings.find(s=>s.athlete_id===record.athlete_id);
 const games=(d?.matches??[]).filter(m=>m.state!=="void"&&(m.black_athlete_id===record.athlete_id||m.white_athlete_id===record.athlete_id));
 const byes=(d?.byes??[]).filter(b=>b.athlete_id===record.athlete_id);
 const people=new Map(d?.people??[]);
 const cells:WallCell[]=games.map(m=>{
   const black=m.black_athlete_id===record.athlete_id;
   const outcome=fanOutcome(m,record.athlete_id);
   return {round:m.round_number,opponent:people.get(black?m.white_athlete_id:m.black_athlete_id)?.name??"รอชื่อคู่แข่งขัน",board:m.board_number,colour:black?"หมากดำ":"หมากขาว",label:outcome.label,kind:outcome.kind};
 });
 cells.push(...byes.map(b=>({round:b.round_number,opponent:"ไม่มีคู่แข่งขัน",board:null,colour:"—",label:"บาย",kind:"win"})));
 const confirmed=games.some(m=>m.state==="verified")||byes.length>0;
 return {key:`${record.tournament_id}:${record.division_id}:${record.athlete_id}`,student,record,cells,rounds:Math.max(roundsOf(d?.division),...cells.map(c=>c.round)),score:confirmed?standing?.score??null:null,sos:confirmed?standing?.sos??null:null,sosos:confirmed?standing?.sosos??null:null,pos:confirmed?standing?.pos??record.pos:record.games>0?record.pos:null};
}

export default function InstitutionWallList({rows,mode}:{rows:WallRow[];mode:"cards"|"table"}) {
 const [detail,setDetail]=useState<{row:WallRow;cell:WallCell}|null>(null);
 const dialog=useRef<HTMLDialogElement>(null);
 useEffect(()=>{if(!detail)return;const node=dialog.current;node?.showModal();return()=>node?.close();},[detail]);
 const groups=new Map<string,WallRow[]>();
 for(const row of rows){const key=`${row.record.tournament_id}:${row.record.division_id}`;groups.set(key,[...(groups.get(key)??[]),row]);}
 if(!groups.size)groups.set("empty",[]);
 const wins=(row:WallRow)=>row.wins??(row.record.games>0||row.record.wins>0?row.record.wins:"—");
 const who=(row?:WallRow)=><div className={styles.athlete}>{row?.student?<><AthletePhotoViewer name={row.student.name} src={row.student.photo}/><span><strong>{row.student.name}</strong><small>{row.student.rank??"—"}</small></span></>:<span>—</span>}</div>;
 const cell=(row:WallRow,round:number)=>{const c=row.cells.find(c=>c.round===round);return c?<button type="button" className={`${styles.roundResult} ${c.kind==="win"?styles.win:c.kind==="loss"?styles.loss:""}`} onClick={()=>setDetail({row,cell:c})} aria-label={`รอบ ${round} ${row.student?.name??"นักกีฬา"} ${c.label} พบ ${c.opponent}`}><b>{c.label}</b><small>{c.opponent}</small></button>:<span aria-label={`รอบ ${round} รอข้อมูล`}>—</span>;};
 return <>
   {[...groups.entries()].map(([key,group])=>{const rounds=group.length?Math.max(...group.map(r=>r.rounds)):5;group.sort((a,b)=>(a.pos??Infinity)-(b.pos??Infinity)||(a.student?.name??"").localeCompare(b.student?.name??"","th"));const nums=Array.from({length:rounds},(_,i)=>i+1);const first=group[0];return <section key={key} className={styles.wallGroup}>
     <h2>{first?.record.title??"รอข้อมูลรายการแข่งขัน"}<small style={{color:"#fff"}}>รุ่น {first?.record.division??"—"}</small></h2>
     {!group.length||group.every(r=>!r.cells.length)?<p className={styles.waiting}>ยังไม่มีรายละเอียดรายเกมที่โหลดได้ · แสดงเฉพาะข้อมูลที่ตรวจสอบแล้ว</p>:null}
     {mode==="table"?<div data-wall-scroll className={styles.tableScroll} tabIndex={0} role="region" aria-label={`ตารางวอลิส ${first?.record.title??"รอข้อมูล"}`}><table className={styles.wallTable}>
       <thead><tr><th scope="col">อันดับ</th><th scope="col">รูป–ชื่อนักกีฬา</th><th scope="col">รุ่น</th>{nums.map(n=><th scope="col" key={n}>{first?.roundLabel??"รอบ"} {n}</th>)}<th scope="col">ชนะ</th><th scope="col">คะแนนรวม</th><th scope="col">SOS</th><th scope="col">SOSOS</th><th scope="col">รางวัล</th></tr></thead>
       <tbody>{group.length?group.map(row=><tr key={row.key}><td>{row.pos??"—"}</td><td>{who(row)}</td><td>{row.record.division}</td>{nums.map(n=><td key={n}>{cell(row,n)}</td>)}<td>{wins(row)}</td><td>{row.score??"—"}</td><td>{row.sos??"—"}</td><td>{row.sosos??"—"}</td><td>{row.award?<b style={{color:"#775900",whiteSpace:"nowrap"}}>{row.award}</b>:"—"}</td></tr>):<tr><td>—</td><td>—</td><td>—</td>{nums.map(n=><td key={n}>—</td>)}<td>—</td><td>—</td><td>—</td><td>—</td><td>—</td></tr>}</tbody>
     </table></div>:<div className={pattern.cards} data-results-view="cards">{group.length?group.map(row=><article key={row.key} className={pattern.card} data-top={row.medal==="gold"||(row.award&&row.pos!=null&&row.pos<=3)||undefined}>
       <header><b data-place={row.medal==="gold"?1:row.medal==="silver"?2:row.medal==="bronze"?3:row.award?row.pos??undefined:undefined}>{row.pos!=null?`อันดับ ${row.pos}`:"อันดับ —"}</b><span>ชนะ {wins(row)}</span></header>
       <div className={pattern.portrait} data-athlete-photo="true"><AthleteAvatar src={row.student?.photo} name={row.student?.name??""} variant="portrait" zoom/></div>
       <h3 title={row.student?.name}>{row.student?.name??"—"}</h3>
       <p className={pattern.school}>{row.student?.rank??"—"} • รุ่น {row.record.division}{row.award?<span className={pattern.award}>{row.award}</span>:null}</p>
       <footer>คะแนน <b>{row.score??"—"}</b><span>SOS {row.sos??"—"}</span><span>SOSOS {row.sosos??"—"}</span></footer>
      </article>):<p className={styles.waiting}>ยังไม่มีข้อมูล</p>}</div>}
   </section>;})}
   {detail&&<dialog ref={dialog} data-export-ignore="true" aria-label="รายละเอียดผลรายรอบ" className={styles.detail} onClose={()=>setDetail(null)} onClick={e=>{if(e.target===e.currentTarget)setDetail(null);}}><button type="button" autoFocus onClick={()=>setDetail(null)}>ปิด ✕</button><h2>{detail.row.student?.name??"นักกีฬา"} · รอบ {detail.cell.round}</h2><p>{detail.row.record.title} · {detail.row.record.division}</p><p>คู่แข่งขัน: {detail.cell.opponent}</p><p>โต๊ะ {detail.cell.board??"—"} · {detail.cell.colour}</p><strong>{detail.cell.label}</strong></dialog>}
 </>;
}
