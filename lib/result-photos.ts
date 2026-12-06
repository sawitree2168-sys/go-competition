import type {SupabaseClient} from '@supabase/supabase-js';
import type {ResultEvent} from './public-site';

/** Resolve current public profile pictures by stable GO ID, never by a similar name. */
export async function withResultPhotos(db:SupabaseClient,events:ResultEvent[]):Promise<ResultEvent[]>{
 const ids=[...new Set(events.flatMap(e=>e.divisions.flatMap(d=>d.people.map(p=>p.go_id))).filter(id=>/^GO[0-9-]{6,24}$/.test(id)))];
 const photos:Record<string,string>={};
 // Keep public RPC batches within its 100-ID limit without a large request fan-out.
 for(let i=0;i<ids.length;i+=100){
  const result=await db.rpc('gt_history_primary_photos_v1',{p_go_ids:ids.slice(i,i+100)});
  if(!result.error)Object.assign(photos,result.data??{});
 }
 return events.map(e=>({...e,divisions:e.divisions.map(d=>({...d,people:d.people.map(p=>({...p,photo:photos[p.go_id]?.trim()||p.photo||null}))}))}));
}
