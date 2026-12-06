"use client";
import {EventResults} from './ResultsPattern';
import type {Story} from '@/lib/site-news';
import {wallDivisionKey} from '@/lib/wall-division';
import type {WallGame} from '@/lib/news-wall';

/** News and public results use the same approved cards and fitted wall list. */
export default function NewsDivisionResults({story,games,unavailable}:{story:Story;games:WallGame[];unavailable:boolean;showAwards?:boolean}){
 const sources=[...new Set(games.filter(game=>game.division===wallDivisionKey(story.division??'')).flatMap(game=>game.sourceUrl?[game.sourceUrl]:[]))];
 return <section className="news-division min-w-0 rounded-2xl border border-blue-200">
  {unavailable&&<p role="status" className="m-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">โหลดผลรายรอบบางส่วนไม่สำเร็จ กรุณาลองใหม่</p>}
  <EventResults story={story} games={games}/>
  {!!sources.length&&<p className="p-3 text-xs text-blue-800">อ้างอิงต้นทาง: {sources.map((url,i)=><a key={url} href={url} target="_blank" rel="noreferrer" className="mr-3 underline">ตารางผล {i+1}</a>)}</p>}
 </section>;
}
