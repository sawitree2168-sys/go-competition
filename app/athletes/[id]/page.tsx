import ChooseAcademy from "@/components/ChooseAcademy";
import { AthleteHomeBanner, SiteFooter } from "@/components/SiteDesign";
import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { Shell } from "@/app/tournaments/[id]/_ui/chrome";
import SiteBar from "@/app/tournaments/[id]/_ui/SiteBar";
import { publicDb } from "@/app/tournaments/[id]/_ui/data";
import Certificates from "./Certificates";
import CrewCertificates from "./CrewCertificates";
import HistoryProfileMobile from "@/components/HistoryProfileMobile";
import SupporterBadge from "@/components/supporters/SupporterBadge";
import KyuPlacings, { type KyuPlacingsData } from "@/components/KyuPlacings";
import { loadHistoryProfile } from "@/lib/central-history";
import { loadDanExam } from "@/lib/dan-exam";
import { loadEloLevel, kyuLevelLabel } from "@/lib/profile-level";
import { mergeWebIntoHistory } from "@/lib/profile-merge";
import { loadSiteAthlete as load, historyGoId } from "@/lib/athlete-site-profile";

// Rebuilt from the database at most every 30 s. generateStaticParams makes the cache actually apply to this
// dynamic route (without it every visit re-ran ~5 database reads; see event-day-load, 6 Dec 2026).
export const revalidate = 30;
export async function generateStaticParams() { return []; }

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const data = await load((await params).id);
  return { title: data ? `${data.athlete.full_name} · โปรไฟล์นักกีฬา · GO TOURNAMENT` : "ไม่พบนักกีฬา · GO TOURNAMENT" };
}

/** Same profile layout for everyone: site results are merged into the central history profile. */
export default async function AthletePage({ params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id;
  const [data, goId] = await Promise.all([load(id), historyGoId(id)]);
  if (!data) {
    // never registered through this site, but has competition history: open the history profile instead of "not found"
    if (goId) redirect(`/athletes/history/${encodeURIComponent(goId)}`);
    notFound();
  }
  const [hist, kyu, eloLevel, danExam] = goId ? await Promise.all([loadHistoryProfile(goId, false).catch(() => null), publicDb()?.rpc("gt_kyu_placings_by_go_v1", { p_go_id: goId }).then((r) => (r.error ? null : (r.data as KyuPlacingsData)), () => null) ?? null, loadEloLevel(goId), loadDanExam(publicDb(), goId)]) : [null, null, null, null];
  const supporter = await publicDb()?.rpc("gt_supporter_badge_v1", { p_athlete: data.athlete.id }).then((r) => (r.error ? null : (r.data as number | null)), () => null) ?? null;
  const profile = mergeWebIntoHistory(hist, { name: data.athlete.full_name, photo: data.athlete.photo, goId, rows: data.rows, athleteId: data.athlete.id });
  return (
    <div className="min-h-screen">
      <Shell wide>
        <div className="relative left-1/2 w-screen -translate-x-1/2"><SiteBar current="/athletes" /></div>
        <AthleteHomeBanner compact/>
        <div className="site-profile gt-light-zone px-4 pt-4 sm:px-8">
          <HistoryProfileMobile profile={profile} danExam={danExam} kyu={kyu} kyuLevel={kyuLevelLabel(eloLevel, profile.games)} />
          <div className="mx-auto max-w-2xl">
            <SupporterBadge level={supporter} />
            <KyuPlacings data={kyu ?? null} />
            <div id="athlete-certificates" className="scroll-mt-24">
            {data.certs.length > 0 && <section className="mt-4 rounded-2xl border-[2.5px] border-[#2f6fc4] bg-white p-3.5 shadow-[0_3px_0_#c7d9f2]"><h2 className="mb-2 text-[17px] font-bold text-[#0f3570]">ใบประกาศ</h2><Certificates certs={data.certs} name={data.athlete.full_name} athleteId={data.athlete.id} /></section>}
            {data.crew.length > 0 && <div className="mt-4"><CrewCertificates certs={data.crew} athleteId={data.athlete.id} /></div>}
            {data.certs.length+data.crew.length===0&&<p className="mt-4 text-sm text-[#4f6683]">ยังไม่มีใบประกาศที่เผยแพร่</p>}
            </div>
            <ChooseAcademy athleteId={data.athlete.id}/>
            <div className="my-5"><a className="gt-cta-btn inline-flex min-h-12 items-center px-5" href={`/results/submit?athlete=${encodeURIComponent(data.athlete.full_name)}`}>ส่งภาพผลการแข่งขันเพิ่มเติม</a></div>
          </div>
        </div>
        <SiteFooter/>
      </Shell>
    </div>
  );
}
