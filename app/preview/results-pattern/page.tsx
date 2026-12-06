import PublicPage from '@/components/PublicPage';
import ResultsPattern from '@/components/ResultsPattern';
import {loadStories} from '@/lib/site-news';
import {loadNewsWall} from '@/lib/news-wall';
import '@/app/competition/competition.css';

export const revalidate=60;
export const metadata={title:'ตัวอย่างมาตรฐานผลการแข่งขัน',robots:{index:false,follow:false}};
export default async function Page(){
 const stories=await loadStories();
 const selected=[
  stories.find(s=>s.kind==='results'&&s.event.includes('BUDDY')&&/1.?2.*[Dd]an/.test(s.division??'')),
  stories.find(s=>s.kind==='results'&&s.event==='ZEER GO KYU WAR 2026'&&s.division==='1–2 คิว'),
 ].filter((s):s is NonNullable<typeof s>=>Boolean(s));
 const examples=await Promise.all(selected.map(async story=>({story,games:(await loadNewsWall(story.event,story.date)).games})));
 return <PublicPage icon="results" title="ตัวอย่างรูปแบบผลการแข่งขัน" sub="การ์ด 4 คอลัมน์ และวอลล์ลิสต์เห็นครบพอดีจอ" current="/results" fullWidth><ResultsPattern examples={examples}/></PublicPage>;
}
