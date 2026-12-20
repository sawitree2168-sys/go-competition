"use client";
import {ResultsContent} from "@/components/ResultsPattern";
import {resultStory,historyPattern,type PatternPlayer} from "@/lib/results-pattern";
import type {HistoryWall} from "@/lib/history-walllist";
import type {FanData} from "@/lib/go-fan-data";
import {roundsOf} from "@/lib/competition-day.mjs";
import {wallCell} from "@/lib/competition-report.mjs";
import type {Rec,Student} from "./bits";
import styles from "./InstitutionResults.module.css";

/** award text per athlete of one division (prizes-page rule), keyed by athlete id */
export type AwardsOf=(tournamentId:string,divisionId:string)=>Map<string,string>;

type Block={key:string;division:string;pool:string|null;players:PatternPlayer[];rounds:string[];ranked:boolean;complete:boolean;waiting?:string};

/**
 * Institution results in the approved shared view: ONE bar per event, then each division (and pool) the
 * institution's students played, showing the WHOLE division so teachers see who placed where — their own
 * students are marked green. Live events use the published standings; past events use the central history.
 */
export default function InstitutionEventResults({rows,students,publicData,historyData,awards,mode,scope="all",mineLabel="นักเรียนสถาบัน"}:{
 rows:Rec[];students:Student[];publicData:Record<string,FanData>;historyData:Record<string,HistoryWall>;awards:AwardsOf;mode:"cards"|"table";scope?:"all"|"mine";
 /** GO FAN: "ที่ติดตาม" */ mineLabel?:string;
}){
 const ids=new Set(students.map(s=>s.id));
 const goIds=new Set(students.map(s=>s.go_id).filter(Boolean) as string[]);
 for(const r of rows)if(r.history_go_id)goIds.add(r.history_go_id);
 const mine=(p:PatternPlayer)=>!!(p.athlete_id&&ids.has(p.athlete_id))||!!(p.go_id&&goIds.has(p.go_id));
 const events=new Map<string,{title:string;date:string|null;divisions:Map<string,Rec>}>();
 for(const r of rows){
  const e=events.get(r.tournament_id)??{title:r.title,date:r.date,divisions:new Map()};
  if(!e.divisions.has(r.division_id))e.divisions.set(r.division_id,r);
  events.set(r.tournament_id,e);
 }
 if(!events.size)return <p className={styles.waiting}>ยังไม่มีผลการแข่งขันในตัวกรองนี้</p>;
 const list=[...events.entries()].sort((a,b)=>String(b[1].date??"").localeCompare(String(a[1].date??"")));
 const only=scope==="mine";
 return <>
  {mode==="table"&&<p className={styles.legend}>เลขในช่องรอบ = อันดับคู่แข่ง · <b>+</b> ชนะ · <b>−</b> แพ้ · <b>=</b> เสมอ · BYE ได้บาย<span data-export-ignore="true"> · กด + เหนือตารางเพื่อขยาย</span></p>}
  {list.map(([tid,e])=>{
  const blocks:Block[]=[...e.divisions.values()].sort((a,b)=>a.division.localeCompare(b.division,"th",{numeric:true})).flatMap(rec=>{
   if(rec.source==="history"){
    const wall=historyData[rec.division_id];
    if(!wall)return [{key:rec.division_id,division:rec.division,pool:null,players:[],rounds:[],ranked:false,complete:false,waiting:"กำลังโหลดผลย้อนหลัง…"}];
    const {story,roundLabels}=historyPattern(wall,wall.rows);
    return [{key:rec.division_id,division:rec.division,pool:null,players:story.people,rounds:roundLabels,ranked:true,complete:true}];
   }
   const d=publicData[tid]?.divisions.find(x=>x.division.id===rec.division_id);
   if(!d)return [{key:rec.division_id,division:rec.division,pool:null,players:[],rounds:[],ranked:false,complete:false,waiting:"กำลังโหลดผลการแข่งขัน…"}];
   const people=new Map(d.people);const award=awards(tid,rec.division_id);
   const rounds=Array.from({length:Math.max(roundsOf(d.division),...d.matches.map(m=>m.round_number),...d.byes.map(b=>b.round_number),0)},(_,i)=>i+1);
   const pools=[...new Set(d.standings.map(s=>s.pool_label??""))].sort();
   return pools.map(pool=>{
    const list=d.standings.filter(s=>!s.withdrawn&&(s.pool_label??"")===pool);
    const recorded=list.some(s=>s.wins+s.losses+(s.draws??0)+s.byes>0);
    const matches=d.matches.filter(m=>(m.pool_label??"")===pool);
    const complete=recorded&&matches.every(m=>m.state==="verified"||m.state==="void")&&Math.max(0,...matches.map(m=>m.round_number))>=roundsOf(d.division);
    const players:PatternPlayer[]=list.map(s=>({placing:recorded?s.pos:null,go_id:"",full_name:s.display_name??"นักกีฬา",athlete_id:s.athlete_id,
     institution:s.institution,photo:people.get(s.athlete_id??"")?.photo,wins:s.wins,losses:s.losses,byes:s.byes,points:s.score,sos:s.sos,sosos:s.sosos,pool_label:s.pool_label,
     award:s.athlete_id?award.get(s.athlete_id)??null:null,
     round_results:rounds.map(round=>{const cell=wallCell(d.matches,d.byes,d.standings,s.athlete_id,round,s.pool_label??"");return {round:String(round),token:cell.text,outcome:cell.label==="ได้บาย"?"bye":cell.tone,label:cell.label,opponent:cell.opponent,opponent_athlete_id:cell.opponent_athlete_id};})}));
    return {key:`${rec.division_id}:${pool}`,division:rec.division,pool:pool||null,players,rounds:rounds.map(String),ranked:recorded,complete};
   });
  });
  if(only){
   // Own students only: every division of the event in ONE table; places stay those of the whole division.
   const own=blocks.flatMap(b=>b.players.filter(mine).map(p=>({...p,placing:b.ranked?p.placing:null,division_label:`รุ่น ${b.division}`,pool_label:p.pool_label??b.pool})));
   const waiting=blocks.find(b=>b.waiting)?.waiting;
   const rounds=[...new Set(blocks.filter(b=>b.players.some(mine)).flatMap(b=>b.rounds))].sort((a,b)=>a.localeCompare(b,"en",{numeric:true}));
   if(!own.length&&!waiting)return null;
   return <section key={tid} className={styles.eventBlock}>
    <h2 className={styles.eventBar}>{e.title}<small>{[e.date?new Date(e.date).toLocaleDateString("th-TH",{day:"numeric",month:"short",year:"numeric"}):"",own.length?`${mineLabel} ${new Set(own.map(p=>p.athlete_id||p.go_id||p.full_name)).size} คน`:""].filter(Boolean).join(" · ")}</small></h2>
    {own.length>0&&<div className={styles.divisionBlock}><ResultsContent story={resultStory(e.title,mineLabel,own,true)} ranked view={mode==="cards"?"cards":"wall"} roundLabels={rounds} showControls={false} showHeading={false} hints={false}/></div>}
    {waiting&&<p className={styles.waiting}>{waiting}</p>}
   </section>;
  }
  return <section key={tid} className={styles.eventBlock}>
   <h2 className={styles.eventBar}>{e.title}{e.date?<small>{new Date(e.date).toLocaleDateString("th-TH",{day:"numeric",month:"short",year:"numeric"})}</small>:null}</h2>
   {blocks.map(b=>{const count=b.players.filter(mine).length;return <div key={b.key} className={styles.divisionBlock}>
    <h3>รุ่น {b.division}{b.pool?` · สาย ${b.pool}`:""}<span>{b.players.length?`${b.players.length} คน · ${mineLabel} ${count} คน`:""}</span></h3>
    {b.waiting?<p className={styles.waiting}>{b.waiting}</p>:
     <ResultsContent story={resultStory(e.title,`${b.division}${b.pool?` · สาย ${b.pool}`:""}`,b.players,b.complete)} ranked={b.ranked}
      view={mode==="cards"?"cards":"wall"} roundLabels={b.rounds} showControls={false} showHeading={false} mine={mine} mineLabel={mineLabel} hints={false}/>}
   </div>;})}
  </section>;
 })}</>;
}
