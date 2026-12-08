import type {Metadata} from 'next';
import {notFound} from 'next/navigation';
import PublicPage from '@/components/PublicPage';
import { AthleteHomeBanner } from '@/components/SiteDesign';
import HistoryProfileMobile from '@/components/HistoryProfileMobile';
import BackLink from '@/components/BackLink';
import {loadHistoryProfile} from '@/lib/central-history';
// Served from cache and rebuilt at most every 60 s (was rebuilt on every visit; parents reopen these pages a lot).
export const revalidate=60;
export async function generateStaticParams(){return [];}
export async function generateMetadata({params}:{params:Promise<{goId:string}>}):Promise<Metadata>{
 const p=await loadHistoryProfile(decodeURIComponent((await params).goId));
 return {title:p?`${p.full_name} · โปรไฟล์นักกีฬา`:'โปรไฟล์นักกีฬา'};
}
/** Every athlete profile uses the same layout (approved 30 พ.ย. 2569): header card, development %, tabs, card/table views. */
export default async function HistoryPage({params}:{params:Promise<{goId:string}>}){
 const p=await loadHistoryProfile(decodeURIComponent((await params).goId));if(!p)notFound();
 return <PublicPage fullWidth icon="athlete" title="โปรไฟล์นักกีฬา" sub={`ประวัติการแข่งขันปี ${p.coverage.year+543}`} current="/athletes" hero={<AthleteHomeBanner/>}>
  <BackLink className="text-blue-800 underline" href="/athletes" label="← ย้อนกลับ"/>
  <div className="mt-3"><HistoryProfileMobile profile={p}/></div>
 </PublicPage>;
}
