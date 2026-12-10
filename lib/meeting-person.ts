import type {MeetingAthlete} from './head-to-head';
import type {AthleteHistoryProfile} from './central-history';
/** Public profiles with an existing GO ID remain selectable before they enter the legacy search directory. */
export function meetingPerson(rows:MeetingAthlete[],profile:AthleteHistoryProfile|null,id:string):MeetingAthlete|null{
 const found=rows.find(row=>row.go_id===id);if(found)return found;
 if(!profile||profile.go_id!==id||!profile.full_name)return null;
 return {go_id:id,full_name:profile.full_name,photo:profile.photo??null,institution:null,rank:profile.level_history?.current?.label??null,
  rank_source:null,rank_event:null,rank_event_date:null,rank_division:null};
}
