import type {Story} from './site-news';
import type {HistoryWall,WallRow} from './history-walllist';

export type PatternRound={round:string;token:string;outcome:string;walkover?:boolean;label?:string;opponent?:string|null;opponent_go_id?:string|null;opponent_athlete_id?:string|null};
export type PatternPlayer=Story['people'][number]&{photo?:string|null;sosos?:number|null;place_label?:string|null;withdrawn?:boolean;wins_unknown?:boolean;losses_unknown?:boolean;award?:string|null;pool_label?:string|null;/** shown instead of the institution when one table mixes divisions */division_label?:string|null;round_results?:PatternRound[]|null};
export type PatternStory=Omit<Story,'people'>&{people:PatternPlayer[]};
export function resultStory(event:string,division:string,people:PatternPlayer[],complete=true):PatternStory{
 return {id:`${event}::${division}`,title:'ผลการแข่งขัน',event,division,date:null,body:'',complete,kind:'results',href:'',poster:'',people};
}
/** Keep source order, explicit missing ranks, photos and exact imported round tokens. */
export function historyPattern(wall:HistoryWall,rows:WallRow[]){
 const people:PatternPlayer[]=rows.map(row=>({placing:row.place_label===null?null:row.place,place_label:row.place_label,
  go_id:row.go_id??'',full_name:row.full_name,institution:row.institution??null,athlete_id:null,photo:row.photo,wins:row.wins,losses:row.losses,byes:row.byes,
  points:row.points,sos:row.sos,sosos:row.sosos,round_results:row.rounds}));
 return {story:{...resultStory(wall.event.title,wall.division??'ผลการแข่งขัน',people),date:wall.event.event_date},
  roundLabels:[...new Set(wall.rows.flatMap(row=>(row.rounds??[]).map(r=>r.round)))].sort((a,b)=>a.localeCompare(b,'en',{numeric:true}))};
}
