"use client";

import CompetitionPanel from "@/components/CompetitionPanel";
import {ResultsContent} from "@/components/ResultsPattern";
import {resultStory,type PatternPlayer} from "@/lib/results-pattern";
import {wallCell} from "@/lib/competition-report.mjs";
import {roundsOf} from "@/lib/competition-day.mjs";
import {divisionLabel} from "@/lib/division-display";
import {useEventAwards} from "@/app/go-fan/useEventAwards";
import type {FanData,FanDivision,FanPerson} from "@/lib/go-fan-data";

const roundsIn=(d:FanDivision)=>Math.max(roundsOf(d.division),...d.matches.map(m=>m.round_number),...d.byes.map(b=>b.round_number),0);

/**
 * Owner request (20 Dec 2026): tracking is the approved wall list with ONLY the institution's own athletes, every
 * division in one table. Places and the numbers in the round cells stay those of the whole division.
 */
export default function TrackingWall({data,divisions,participants,members,institution,view}:{data:FanData;divisions:FanDivision[];participants:FanPerson[];members:Set<string>;institution:string;view:"cards"|"wall"}){
 const awards=useEventAwards(data.event?.id??"",data);
 const rounds=Math.max(1,...divisions.map(roundsIn));
 const people:PatternPlayer[]=[...divisions].sort((a,b)=>divisionLabel(a.division.name).localeCompare(divisionLabel(b.division.name),"th",{numeric:true})).flatMap(d=>{
  const photos=new Map(d.people),award=awards(data.event?.id??"",d.division.id),division=divisionLabel(d.division.name),listed=new Set<string>();
  const own:PatternPlayer[]=d.standings.filter(s=>!s.withdrawn&&s.athlete_id&&members.has(s.athlete_id)).sort((a,b)=>String(a.pool_label??"").localeCompare(String(b.pool_label??""))||a.pos-b.pos).map(s=>{
   listed.add(s.athlete_id!);
   const pool=s.pool_label??"",recorded=d.standings.some(x=>(x.pool_label??"")===pool&&x.wins+x.losses+(x.draws??0)+x.byes>0);
   return {placing:recorded?s.pos:null,go_id:"",full_name:s.display_name??photos.get(s.athlete_id!)?.name??"นักกีฬา",athlete_id:s.athlete_id,institution:null,division_label:division,photo:photos.get(s.athlete_id!)?.photo,
    wins:s.wins,losses:s.losses,byes:s.byes,points:s.score,sos:s.sos,sosos:s.sosos,pool_label:s.pool_label,award:award.get(s.athlete_id!)??null,
    round_results:Array.from({length:roundsIn(d)},(_,i)=>{const cell=wallCell(d.matches,d.byes,d.standings,s.athlete_id,i+1,pool);return {round:String(i+1),token:cell.text,outcome:cell.label==="ได้บาย"?"bye":cell.tone,label:cell.label,opponent:cell.opponent,opponent_athlete_id:cell.opponent_athlete_id};})};
  });
  // Entered but not in the standings yet: listed without inventing a result.
  const waiting:PatternPlayer[]=participants.filter(p=>p.divisionId===d.division.id&&!(p.athleteId&&listed.has(p.athleteId))&&!d.standings.some(s=>s.athlete_id&&s.athlete_id===p.athleteId)&&!own.some(o=>o.full_name===p.name))
   .map(p=>({placing:null,go_id:"",full_name:p.name,athlete_id:p.athleteId,institution:null,division_label:division,photo:p.photo,wins:0,losses:0,byes:0,points:null,sos:null,sosos:null,wins_unknown:true,losses_unknown:true,round_results:[]}));
  return [...own,...waiting];
 });
 const title=data.event?.title??"";
 return <CompetitionPanel title={`ติดตามนักกีฬา ${institution}`} context={`${title} · เฉพาะนักกีฬา ${institution}`} share={{text:`${title} · นักกีฬา ${institution}`,url:`/tournaments/${data.event?.id??""}`}}>
  <ResultsContent story={resultStory(title,`นักกีฬา ${institution}`,people,true)} ranked view={view} roundLabels={Array.from({length:rounds},(_,i)=>String(i+1))} showControls={false} showHeading={false}/>
 </CompetitionPanel>;
}
