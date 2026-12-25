import type {Metadata} from 'next';
import {notFound,redirect} from 'next/navigation';
import PublicPage from '@/components/PublicPage';
import { AthleteHomeBanner } from '@/components/SiteDesign';
import HistoryProfileMobile from '@/components/HistoryProfileMobile';
import {loadHistoryProfile} from '@/lib/central-history';
import {publicDb} from '@/app/tournaments/[id]/_ui/data';
import Certificates from '@/app/athletes/[id]/Certificates';
import type {Cert} from '@/app/athletes/[id]/certificate-draw';
import CrewCertificates from '@/app/athletes/[id]/CrewCertificates';
import type {CrewCert} from '@/app/athletes/[id]/crew-certificate';
import {loadDanExam} from '@/lib/dan-exam';
import {loadEloLevel,kyuLevelLabel} from '@/lib/profile-level';
import SupporterBadge from '@/components/supporters/SupporterBadge';
import KyuPlacings, {type KyuPlacingsData} from '@/components/KyuPlacings';
// Served from cache and rebuilt at most every 60 s (was rebuilt on every visit; parents reopen these pages a lot).
export const revalidate=60;
export async function generateStaticParams(){return [];}
export async function generateMetadata({params}:{params:Promise<{goId:string}>}):Promise<Metadata>{
 const p=await loadHistoryProfile(decodeURIComponent((await params).goId));
 return {title:p?`${p.full_name} · โปรไฟล์นักกีฬา`:'โปรไฟล์นักกีฬา'};
}
/** Every athlete profile uses the same layout (approved 30 พ.ย. 2569): header card, development %, tabs, card/table views. */
/** ใบประกาศกรรมการ / สต๊าฟ ของบัญชีที่ผูกกับ GO ID นี้ (เฉพาะงานที่ผู้จัดเปิดให้ดาวน์โหลด) */
async function loadCrew(goId:string):Promise<{athleteId:string;certs:CrewCert[]}|null>{
 const db=publicDb();if(!db||!/^GO[0-9-]{6,24}$/.test(goId))return null;
 const {data,error}=await db.rpc('gt_crew_certificates_by_go_id_v1',{p_go_id:goId});
 const r=data as {athlete_id:string|null;certs:CrewCert[]}|null;
 return error||!r?.athlete_id||!r.certs?.length?null:{athleteId:r.athlete_id,certs:r.certs};
}
/** อันดับ/รางวัลจากทำเนียบคิวสมาคม (เชื่อมด้วยเลขทะเบียนคิว ไม่ใช่ชื่อ) */
async function loadKyu(goId:string):Promise<KyuPlacingsData>{
 const db=publicDb();if(!db||!/^GO[0-9-]{6,24}$/.test(goId))return null;
 const {data,error}=await db.rpc('gt_kyu_placings_by_go_v1',{p_go_id:goId});
 return error?null:(data as KyuPlacingsData);
}
/** ตราผู้สนับสนุน (ระดับอย่างเดียว ไม่มียอดเงินหรือสลิป) */
async function loadSupporter(goId:string):Promise<number|null>{
 const db=publicDb();if(!db||!/^GO[0-9-]{6,24}$/.test(goId))return null;
 const {data,error}=await db.rpc('gt_supporter_badge_by_go_v1',{p_go_id:goId});
 return error?null:(data as number|null);
}
export default async function HistoryPage({params}:{params:Promise<{goId:string}>}){
 const goId=decodeURIComponent((await params).goId);
 const [p,crew,kyu,eloLevel,danExam,supporter]=await Promise.all([loadHistoryProfile(goId),loadCrew(goId).catch(()=>null),loadKyu(goId).catch(()=>null),loadEloLevel(goId),loadDanExam(publicDb(),goId),loadSupporter(goId).catch(()=>null)]);if(!p){
  // Old link of a GO ID that was merged into another one of the same person: open the one in use.
  const merged=/^GO[0-9-]{6,24}$/.test(goId)?await publicDb()?.rpc('gt_merged_go_id_v1',{p_go_id:goId}):null;
  if(typeof merged?.data==='string'&&merged.data)redirect(`/athletes/history/${encodeURIComponent(merged.data)}`);
  notFound();
 }
 const athleteId=p.results_context?.athlete?.id;
 const certResult=athleteId?await publicDb()?.rpc('gt_athlete_certificates_v1',{p_athlete:athleteId}):null;
 const certs=(certResult?.error?[]:certResult?.data??[]) as Cert[];
 return <PublicPage fullWidth lightContent icon="athlete" title="โปรไฟล์นักกีฬา" sub="ประวัติการแข่งขันและอันดับที่ได้รับทุกปี" current="/athletes" hero={<AthleteHomeBanner compact/>}>
  <div className="mt-3"><HistoryProfileMobile profile={p} danExam={danExam} kyu={kyu} kyuLevel={kyuLevelLabel(eloLevel,p.games)}/></div>
  <div className="mx-auto max-w-2xl"><SupporterBadge level={supporter}/><KyuPlacings data={kyu}/></div>
  <div id="athlete-certificates" className="mx-auto mt-4 max-w-2xl scroll-mt-24">
    {athleteId&&certs.length>0&&<section className="rounded-2xl border-2 border-[#2f6fc4] bg-white p-4"><h2 className="mb-2 text-lg font-bold text-[#0f3570]">ใบประกาศการแข่งขัน</h2><Certificates certs={certs} name={p.full_name} athleteId={athleteId}/></section>}
    {crew&&<div className="mt-4"><CrewCertificates certs={crew.certs} athleteId={crew.athleteId}/></div>}
    {!certs.length&&!crew&&<p className="text-sm text-[#4f6683]">ยังไม่มีใบประกาศที่เผยแพร่</p>}
  </div>
 </PublicPage>;
}
