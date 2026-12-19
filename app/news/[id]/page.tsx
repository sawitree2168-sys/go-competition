/* eslint-disable @next/next/no-img-element -- event artwork */
import {eventCover} from '@/lib/event-organizers';
import {notFound} from 'next/navigation';
import {albumsForEvent} from '@/lib/photo-albums';
import {AlbumGrid} from '@/components/AlbumCard';
import Link from 'next/link';
import PublicPage from '@/components/PublicPage';
import {loadStories, type Story} from '@/lib/site-news';
import {groupNewsEvents} from '@/lib/news-events.mjs';
import NewsDivisionPicker from '@/components/NewsDivisionPicker';
import {loadNewsWall} from '@/lib/news-wall';
import {thaiDate} from '@/lib/division-display';
import {organizerHistoryWallHref} from '@/lib/history-wall-href';
import {PageVisits} from '@/components/PublicVisits';
import NewsArticle from '@/components/NewsArticle';
import NewsShare from '@/components/NewsShare';
import {loadNewsPosts} from '@/lib/site-news-load';
import {CATEGORY_LABEL} from '@/lib/site-news-posts';
import type {Metadata} from 'next';
export const revalidate=60;

async function managedPost(id:string){
 const m=id.match(/^post-([0-9a-f-]{36})$/);
 if(!m)return undefined;
 return (await loadNewsPosts())?.find(p=>p.id===m[1])??null;
}
export async function generateMetadata({params}:{params:Promise<{id:string}>}):Promise<Metadata>{
 let id=(await params).id;try{id=decodeURIComponent(id)}catch{}
 const p=await managedPost(id);
 if(!p)return {title:'ข่าวสาร | GO TOURNAMENT'};
 return {title:`${p.title} | GO TOURNAMENT`,description:p.summary||undefined,openGraph:{title:p.title,description:p.summary||undefined,images:p.cover_url?[p.cover_url]:undefined}};
}


export default async function Page({params}:{params:Promise<{id:string}>}) {
 const rawId=(await params).id;
 let id=rawId;
 try { id=decodeURIComponent(rawId); } catch { /* Keep malformed legacy IDs unchanged. */ }
 const post=await managedPost(id);
 if(post===null)notFound();
 if(post)return <PublicPage icon="news" title={post.title} sub={CATEGORY_LABEL[post.category]} current="/news">
  <Link className="mb-4 inline-flex min-h-11 items-center text-blue-800" href="/news">← ข่าวสารทั้งหมด</Link>
  <PageVisits path={`/news/${rawId}`} className="mb-3 flex items-center gap-2 text-base text-slate-600"/>
  <NewsArticle post={post}/>
 </PublicPage>;
 const stories=await loadStories();
 const grouped=groupNewsEvents(stories) as (Story & {divisions?:Story[]})[];
 // Keep previously shared per-division article URLs working.
 const s=grouped.find(x=>x.id===id)??stories.find(x=>x.id===id);
 if(!s)notFound();
 const divisions='divisions' in s ? s.divisions as Story[] : [s];
 const wall=await loadNewsWall(s.event,s.date);
 const wallHref=organizerHistoryWallHref(s.event,s.date);
 const albums=await albumsForEvent(s.event,s.date);
 return <PublicPage icon="news" title={s.title} sub={s.event} current="/news">
  <Link className="mb-4 inline-flex min-h-11 items-center text-blue-800" href="/news">ข่าวสารทั้งหมด</Link>
  <article className="gt-card overflow-hidden">
    <img className={eventCover(s.event)?"aspect-video w-full object-contain bg-blue-50":"max-h-80 w-full object-contain bg-blue-50"} src={s.poster} alt={s.event}/>
    <div className="space-y-5 p-5">
     <h2 className="text-2xl font-bold">{s.event}</h2><p>{thaiDate(s.date)}</p>
     <PageVisits path={`/news/${rawId}`} className="flex items-center gap-2 text-base text-slate-600"/>
     {wallHref&&<Link href={wallHref} className="gt-cta-btn inline-flex min-h-11 items-center px-4 font-semibold">เปิดวอลล์ลิสต์ทุกรุ่น</Link>}
     {albums[0]&&<a href={albums[0].drive_url} target="_blank" rel="noopener noreferrer" className="ml-2 inline-flex min-h-11 items-center rounded-xl border-2 border-[#e3b23c] bg-[linear-gradient(#ffe27a,#ffcf32)] px-4 font-bold text-[#0b3a8c]">📸 ดูรูปภาพและดาวน์โหลด ↗</a>}
     {divisions.length>1&&<p className="text-lg">รวมผลการแข่งขัน {divisions.length} รุ่น</p>}
     <NewsDivisionPicker divisions={divisions} games={wall.games} unavailable={wall.unavailable}/>
     <p className="text-sm text-slate-600">แหล่งข้อมูล: ผลการแข่งขันที่บันทึกและตรวจสอบแล้ว • ข่าวปรับตามข้อมูลล่าสุด • ระดับคิวและดั้งไม่เปลี่ยนอัตโนมัติ</p>
     <Link href={`/results?event=${encodeURIComponent(s.event)}`} className="gt-cta-btn inline-flex min-h-12 items-center px-5">ดูผลการแข่งขันทั้งหมด</Link>
     <NewsShare title={`${s.title} · ${s.event}`}/>
    </div>
   </article>
  {albums.length>0&&<section className="mt-6 space-y-3"><h2 className="site-section-title">📸 อัลบั้มภาพงานนี้</h2><AlbumGrid albums={albums}/></section>}
  <Link href="/results/submit" className="mt-5 inline-flex min-h-12 items-center text-blue-800 underline">มีภาพเพิ่มเติมหรือพบข้อมูลคลาดเคลื่อน? ส่งให้ผู้ดูแลตรวจสอบ</Link>
 </PublicPage>;
}
