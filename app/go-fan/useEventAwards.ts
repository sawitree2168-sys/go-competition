"use client";
import {useEffect,useState} from "react";
import {publicDb} from "@/app/tournaments/[id]/_ui/data";
import {PLACE} from "@/lib/certificate.mjs";
import {friendshipAward} from "@/lib/competition-day.mjs";
import type {FanData} from "@/lib/go-fan-data";

type PrizeBoard={test:boolean;divisions:{id:string;friendship:boolean;groups:{pool:string|null;confirmed:boolean;places:{place:number;winner:{athlete_id:string}|null}[]}[]}[]};
type Limits=Record<string,{award_scheme:string|null;friendship_gold_min_wins:number|null;friendship_silver_min_wins:number|null;friendship_bronze_min_wins:number|null}>;
const MEDAL={gold:"🥇 เหรียญทอง",silver:"🥈 เหรียญเงิน",bronze:"🥉 เหรียญทองแดง"} as const;

/** Awards per athlete, same rule as the prizes page: only confirmed divisions/pools, never in test mode. */
export function useEventAwards(eventId:string,data:FanData){
 const [prize,setPrize]=useState<{id:string;board:PrizeBoard|null;limits:Limits}|null>(null);
 useEffect(()=>{
  const db=publicDb();if(!db||!eventId)return;let cancelled=false;
  void Promise.all([db.rpc("gt_public_prizes_v1",{p_tournament:eventId}),db.from("gt_divisions").select("id,award_scheme,friendship_gold_min_wins,friendship_silver_min_wins,friendship_bronze_min_wins").eq("tournament_id",eventId)])
   .then(([b,d])=>{if(cancelled)return;const limits:Limits={};for(const x of (d.data??[]) as ({id:string}&Limits[string])[])limits[x.id]=x;setPrize({id:eventId,board:b.error?null:b.data as PrizeBoard|null,limits});},()=>undefined);
  return()=>{cancelled=true;};
 },[eventId]);
 return (tid:string,did:string)=>{
  const out=new Map<string,string>();
  if(!prize||prize.id!==tid||!prize.board||prize.board.test)return out;
  const division=prize.board.divisions.find(d=>d.id===did);if(!division)return out;
  const standings=data.divisions.find(d=>d.division.id===did)?.standings??[];
  for(const g of division.groups){
   if(!g.confirmed)continue;
   if(division.friendship){for(const st of standings)if(st.athlete_id&&!st.withdrawn&&(division.groups.length===1||(st.pool_label??"")===(g.pool??""))){const medal=friendshipAward((st.wins??0)+(st.byes??0),prize.limits[did]??{award_scheme:"friendship_wins"}) as keyof typeof MEDAL|null;if(medal)out.set(st.athlete_id,MEDAL[medal]);}}
   else for(const p of g.places)if(p.winner)out.set(p.winner.athlete_id,`🏆 ${(PLACE as Record<number,string>)[p.place]??`อันดับ ${p.place}`}`);
  }
  return out;
 };
}
