import {athletePortrait} from '@/lib/athlete-portraits';
import ChooseAcademy from "@/components/ChooseAcademy";
import { PageHero, SiteFooter } from "@/components/SiteDesign";
import {loadCrowdGames} from "@/lib/crowd-results";
import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { Shell } from "@/app/tournaments/[id]/_ui/chrome";
import SiteBar from "@/app/tournaments/[id]/_ui/SiteBar";
import { publicDb } from "@/app/tournaments/[id]/_ui/data";
import { type Athlete, type GameRow } from "./AthleteProfile";
import Certificates from "./Certificates";
import CrewCertificates from "./CrewCertificates";
import type { CrewCert } from "./crew-certificate";
import HistoryProfileMobile from "@/components/HistoryProfileMobile";
import KyuPlacings, { type KyuPlacingsData } from "@/components/KyuPlacings";
import { loadHistoryProfile } from "@/lib/central-history";
import { mergeWebIntoHistory } from "@/lib/profile-merge";
import type { Cert } from "./certificate-draw";

// Rebuilt from the database at most every 30 s. generateStaticParams makes the cache actually apply to this
// dynamic route (without it every visit re-ran ~5 database reads; see event-day-load, 6 Dec 2026).
export const revalidate = 30;
export async function generateStaticParams() { return []; }

async function load(id: string): Promise<{ athlete: Athlete; rows: GameRow[]; certs: Cert[]; crew: CrewCert[] } | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const db = publicDb();
  if (!db) return null;
  const [a, g, c, cr] = await Promise.all([db.rpc("gt_athlete_public_v1", { p_athlete: id }), db.rpc("gt_athlete_games_v1", { p_athlete: id }), db.rpc("gt_athlete_certificates_v1", { p_athlete: id }), db.rpc("gt_athlete_crew_certificates_v1", { p_athlete: id })]);
  const athlete = ((a.data ?? []) as Athlete[])[0];
  if (a.error || !athlete) return null;
  const rows=(g.error?[]:g.data??[]) as GameRow[];
  for(const m of await loadCrowdGames(db,id)){
    const side=m.black_id===id?"black":"white",opp=side==="black"?"white":"black";
    if(rows.some(r=>r.title===m.event&&r.event_date===m.date&&r.round_number===m.round&&r.opponent_id===m[`${opp}_id`]))continue;
    rows.push({kind:"match",tournament_id:`community:${m.event}`,title:m.event,event_date:m.date,division_id:`community:${m.division}`,division_name:m.division,round_number:m.round,colour:side,opponent_id:m[`${opp}_id`],opponent_name:m[`${opp}_name`],opponent_institution:m[`${opp}_school`],opponent_rank:null,opponent_photo:m[`${opp}_photo`],winner_id:m.result.startsWith('black_win')?m.black_id:m.result.startsWith('white_win')?m.white_id:null,result_code:m.result,result_margin:null,state:"verified"});
  }
  return { athlete:{...athlete,photo:athlete.photo||athletePortrait(athlete.full_name)}, rows:rows.map(r=>({...r,opponent_photo:r.opponent_photo||athletePortrait(r.opponent_name||'')})), certs: (c.error ? [] : c.data ?? []) as Cert[], crew: (cr.error ? [] : cr.data ?? []) as CrewCert[] };
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const data = await load((await params).id);
  return { title: data ? `${data.athlete.full_name} · โปรไฟล์นักกีฬา · GO TOURNAMENT` : "ไม่พบนักกีฬา · GO TOURNAMENT" };
}

async function historyGoId(id: string): Promise<string | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const db = publicDb();
  if (!db) return null;
  const { data, error } = await db.rpc("gt_athlete_history_go_id_v1", { p_athlete: id });
  return error || typeof data !== "string" || !data ? null : data;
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
  const [hist, kyu] = goId ? await Promise.all([loadHistoryProfile(goId, false).catch(() => null), publicDb()?.rpc("gt_kyu_placings_by_go_v1", { p_go_id: goId }).then((r) => (r.error ? null : (r.data as KyuPlacingsData)), () => null) ?? null]) : [null, null];
  const profile = mergeWebIntoHistory(hist, { name: data.athlete.full_name, photo: data.athlete.photo, goId, rows: data.rows, athleteId: data.athlete.id });
  return (
    <div className="min-h-screen">
      <Shell wide>
        <div className="relative left-1/2 w-screen -translate-x-1/2"><SiteBar current="/athletes" /></div>
        <PageHero title="โปรไฟล์นักกีฬา" sub="ประวัติและผลงานการแข่งขันหมากล้อม"/>
        <div className="site-profile px-4 pt-4 sm:px-8">
          <HistoryProfileMobile profile={profile} />
          <div className="mx-auto max-w-2xl">
            <KyuPlacings data={kyu ?? null} />
            {data.certs.length > 0 && <section className="mt-4 rounded-2xl border-[2.5px] border-[#2f6fc4] bg-white p-3.5 shadow-[0_3px_0_#c7d9f2]"><h2 className="mb-2 text-[17px] font-bold text-[#0f3570]">ใบประกาศ</h2><Certificates certs={data.certs} name={data.athlete.full_name} athleteId={data.athlete.id} /></section>}
            {data.crew.length > 0 && <div className="mt-4"><CrewCertificates certs={data.crew} athleteId={data.athlete.id} /></div>}
            <ChooseAcademy athleteId={data.athlete.id}/>
            <div className="my-5"><a className="gt-cta-btn inline-flex min-h-12 items-center px-5" href={`/results/submit?athlete=${encodeURIComponent(data.athlete.full_name)}`}>ส่งภาพผลการแข่งขันเพิ่มเติม</a></div>
          </div>
        </div>
        <SiteFooter/>
      </Shell>
    </div>
  );
}
