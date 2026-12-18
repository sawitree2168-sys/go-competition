"use client";
import {useState} from "react";
import CompetitionPanel from "@/components/CompetitionPanel";
import InstitutionEventResults from "@/app/institution/_ui/InstitutionEventResults";
import {DisplayModeToggle} from "@/app/institution/_ui/DisplayMode";
import styles from "@/app/institution/_ui/InstitutionResults.module.css";
import type {FanData} from "@/lib/go-fan-data";
import type {Rec,Student} from "@/app/institution/_ui/bits";
import {useEventAwards} from "./useEventAwards";

/**
 * GO FAN · ผลแข่ง: the approved results view (4-column cards / fitted full wall list) for every division where
 * a followed athlete plays — the whole division, followed athletes marked green. Photo switch, PNG / PDF and
 * share come from the shared CompetitionPanel.
 */
export default function FanDivisionResults({data,follows,selectedKey,scopeName}:{data:FanData;follows:string[];selectedKey?:string;scopeName?:string}){
 const [mode,setMode]=useState<"cards"|"table">("table");
 const [scope,setScope]=useState<"all"|"mine">("all");
 const eventId=data.event?.id??"";
 const awards=useEventAwards(eventId,data);
 const keys=follows.length?follows:selectedKey?[selectedKey]:[];
 const people=data.participants.filter(p=>keys.includes(p.key));
 const marked:Student[]=people.filter(p=>p.athleteId).map(p=>({id:p.athleteId!,name:p.name,nickname:null,rank:p.rank??null,photo:p.photo??null,go_id:null,added:true}));
 const rows:Rec[]=people.map(p=>({athlete_id:p.athleteId??p.key,tournament_id:eventId,title:data.event?.title??"",date:data.event?.event_date??null,division_id:p.divisionId,division:p.divisionName,games:0,wins:0,losses:0,draws:0,pos:null,field:null}));
 const label=scopeName?`นักเรียน ${scopeName}`:follows.length?"ที่ติดตาม":"ที่เลือก";
 return <>
  <div className={styles.filters} style={{marginBottom:8}}><DisplayModeToggle results mode={mode} onChange={setMode}/>
   <div role="group" aria-label="แสดงนักกีฬา" className={styles.scope}><button type="button" aria-pressed={scope==="all"} onClick={()=>setScope("all")}>ทั้งรุ่น</button><button type="button" aria-pressed={scope==="mine"} onClick={()=>setScope("mine")}>เฉพาะ{label}</button></div></div>
  <CompetitionPanel className="gf-results-panel" title="ผลการแข่งขัน" context={`${data.event?.title??"GO FAN"} · ผลการแข่งขัน${scope==="mine"?` · เฉพาะ${label}`:""}`}
   share={{text:`ผลการแข่งขัน ${data.event?.title??""} · GO FAN`,url:`/go-fan?event=${encodeURIComponent(eventId)}`}}>
   {!rows.length?<p className="gf-empty">ค้นหาชื่อแล้วกด ★ ติดตาม เพื่อดูผลการแข่งขันของรุ่นนั้น</p>:
    <InstitutionEventResults rows={rows} students={marked} publicData={{[eventId]:data}} historyData={{}} awards={awards} mode={mode} scope={scope} mineLabel={label}/>}
  </CompetitionPanel>
 </>;
}
