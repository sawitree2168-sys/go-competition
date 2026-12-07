import type {Metadata} from 'next';
import {notFound} from 'next/navigation';
import PublicPage from '@/components/PublicPage';
import AthleteProfileV1 from '@/components/athlete-profile/AthleteProfileV1';
import {loadProfileExtras} from '@/lib/athlete-profile-extras';
import BackLink from '@/components/BackLink';
import {loadHistoryProfile} from '@/lib/central-history';
// Served from cache and rebuilt at most every 60 s (was rebuilt on every visit; parents reopen these pages a lot).
export const revalidate=60;
export async function generateStaticParams(){return [];}
export async function generateMetadata({params}:{params:Promise<{goId:string}>}):Promise<Metadata>{
 const p=await loadHistoryProfile(decodeURIComponent((await params).goId));
 return {title:p?`${p.full_name} · โปรไฟล์นักกีฬา`:'โปรไฟล์นักกีฬา'};
}
/** Every athlete profile uses Athlete Profile UI V1 (approved 7 ธ.ค. 2569): all years, owner-only tabs checked in the browser. */
export default async function HistoryPage({params}:{params:Promise<{goId:string}>}){
 const p=await loadHistoryProfile(decodeURIComponent((await params).goId));if(!p)notFound();
 const extras=await loadProfileExtras(p);
 return <PublicPage fullWidth icon="athlete" title="โปรไฟล์นักกีฬา" sub="ประวัติและผลงานการแข่งขันหมากล้อม" current="/athletes">
  <BackLink className="text-blue-800 underline" href="/athletes" label="← ย้อนกลับ"/>
  <div className="mt-3"><AthleteProfileV1 profile={p} extras={extras}/></div>
 </PublicPage>;
}
