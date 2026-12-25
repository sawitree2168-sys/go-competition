import {publicDb} from '@/app/tournaments/[id]/_ui/data';
import {loadResults,loadNews,type ResultPerson} from './public-site';
import {eventCover,eventPoster} from './event-organizers';
import {loadNewsPosts} from './site-news-load';
import {DEFAULT_COVER,postHref,type NewsPost} from './site-news-posts';
export type Story={id:string;title:string;event:string;division:string|null;date:string|null;body:string;complete:boolean;kind:'results'|'announcement'|'registration'|'article';href:string;poster:string;people:ResultPerson[];pinned?:boolean;managed?:boolean};
const ELO_FALLBACK:Story={id:'elo-rating-launch',title:'เปิดตัวระบบ RATING POINT นักกีฬาระดับคิว',event:'GO TOURNAMENT',division:null,date:'2026-12-17',body:'ติดตามพัฒนาการจากการแข่งขัน พร้อมตัวอย่างการคำนวณคะแนนสำหรับผู้ปกครองและนักกีฬา',complete:true,kind:'announcement',href:'/elo-rating',poster:'/images/rating-point-cover.jpg',people:[],pinned:true};
const KIND:Record<NewsPost['category'],Story['kind']>={announcement:'announcement',activity:'announcement',article:'article',registration:'registration',results:'results'};
/** Admin-managed post (/organizer/news) → story card; never grouped with automatic results. */
export const postStory=(p:NewsPost):Story=>({id:'post-'+p.id,title:p.title,event:'GO TOURNAMENT',division:null,date:p.news_date,body:p.summary,complete:true,kind:KIND[p.category]??'announcement',href:postHref(p),poster:p.cover_url||DEFAULT_COVER,people:[],pinned:p.pinned,managed:true});
export async function loadStories():Promise<Story[]>{
 const db=publicDb();const [results,news,posts]=await Promise.all([loadResults(db),loadNews(db,30,false),loadNewsPosts()]);
 // ข่าวที่แอดมินจัดการ (เปิดตารางไม่ได้ → คงข่าว ELO เดิมไว้ ไม่ให้ข่าวหาย)
 const stories:Story[]=posts?posts.map(postStory):[ELO_FALLBACK];
 for(const e of results)for(const d of e.divisions){const id=e.title+'::'+d.division;stories.push({id,title:`${e.complete?'สรุปผล':'อัปเดตผล'} ${d.division}`,event:e.title,division:d.division,date:e.date,body:e.complete?`สรุปอันดับจากผลที่บันทึกครบ ${d.people.length} คน`:`ผลที่ตรวจสอบแล้ว ${d.people.length} คน • ยังไม่ครบทั้งรุ่น ไม่สรุปอันดับ`,complete:!!e.complete,kind:'results',href:`/news/${encodeURIComponent(id)}`,poster:eventCover(e.title)||eventPoster(e.title)||'/event-hero-wide.webp',people:d.people});}
 for(const n of news.filter(n=>n.kind!=='results'&&n.href!=='/elo-rating'))stories.push({id:n.id,title:n.title,event:n.body||'',division:null,date:n.date,body:n.body||'',complete:false,kind:n.kind,href:n.href,poster:'/event-hero-wide.webp',people:[]});
 return stories.sort((a,b)=>Number(!!b.pinned)-Number(!!a.pinned)||(b.date||'').localeCompare(a.date||''));
}
