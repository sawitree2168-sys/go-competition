import MenuIcon from "@/components/MenuIcon";
import Link from 'next/link';
import AthleteDirectorySection from '@/components/AthleteDirectorySection';
import { ProBoard } from '@/components/ThaiProCards';
import { loadThaiProPhotos } from '@/lib/thai-pro-photos';
import HonorRoll from '@/components/HonorRoll';
import { PresentationBanner } from '@/components/Presentation';
import { defaultPresentation, normalizePresentation } from '@/lib/site-presentation';
import "../tournaments/directory.css";
import "./dan.css";
import { SiteFooter } from "@/components/SiteDesign";
import type { Metadata } from "next";
import { Shell } from "@/app/tournaments/[id]/_ui/chrome";
import SiteBar from "@/app/tournaments/[id]/_ui/SiteBar";
import { publicDb } from "@/app/tournaments/[id]/_ui/data";
import { unstable_cache } from "next/cache";
import { freshCache } from "@/lib/fresh-cache";
import DanBoard, { type Board } from "./DanBoard";
import type { Ranking } from "./RankTable";
import NewDanBoard from "./NewDanBoard";
import EloRankBoard, { type EloRow } from "./EloRankBoard";

// The founders tab stays out of search engines: some of the people in it prefer a low profile (owner, 26 Dec 2026).
export async function generateMetadata({ searchParams }: { searchParams: Promise<{ tab?: string }> }): Promise<Metadata> {
  return (await searchParams).tab === "honor"
    ? { title: "ผู้ก่อตั้งและบุคคลสำคัญหมากล้อมไทย · GO TOURNAMENT", robots: { index: false, follow: true } }
    : { title: (await searchParams).tab === "pro" ? "นักหมากล้อมมืออาชีพ · GO TOURNAMENT" : "ทำเนียบนักกีฬาหมากล้อมไทย · GO TOURNAMENT" };
}

// The association updates its list a few times a month; rebuild at most every 10 minutes.
export const revalidate = 30;

// The page reads the URL (tabs, search), so it is rebuilt per visit; the data underneath is shared for 60 s.
const load = freshCache(loadFresh, ["dan-board-v2"], { revalidate: 60, maxAge: 300 });
const loadPresentation = unstable_cache(async () => {
  const result = await publicDb()?.from("gt_site_presentation_v1").select("config").eq("page", "dan").maybeSingle();
  return result?.data?.config ?? null;
}, ["dan-presentation-v1"], { revalidate: 60 });

// Kyu ranking: approved ELO scores only. Dan holders are ranked by the association's GAT POINT instead.
const loadElo = freshCache(async (): Promise<EloRow[]> => {
  const r = await publicDb()?.rpc("gt_public_elo_ranking_v1");
  if (!r || r.error || !Array.isArray(r.data)) throw new Error("elo ranking unavailable"); // errors are not cached
  type Raw = { go_id: string; name: string | null; score_q: number; published_at: string; is_dan: boolean; level: { label?: string; kyu?: number | null; source?: string } | null; photo: string | null; delta_q: number | null; last_event: string | null; last_date: string | null };
  return (r.data as Raw[]).filter((x) => !x.is_dan).map((x) => ({
    go: x.go_id, name: x.name || x.go_id, score: x.score_q / 4, delta: x.delta_q === null || x.delta_q === undefined ? null : x.delta_q / 4,
    kyu: x.level?.kyu ?? null, source: x.level?.source ?? null, photo: x.photo ?? null, event: x.last_event ?? null, date: x.last_date ?? null, published: x.published_at,
  }));
}, ["elo-kyu-ranking-v2"], { revalidate: 60, maxAge: 300 });

async function loadFresh(): Promise<[Board | null, Ranking | null]> {
  const db = publicDb();
  if (!db) return [null, null];
  const [b, r] = await Promise.all([db.rpc("gt_dan_board_v1"), db.rpc("gt_national_ranking_v1")]);
  if (b.error || r.error) throw new Error("dan board unavailable"); // errors are not cached
  return [b.data ? (b.data as Board) : null, r.data ? (r.data as Ranking) : null];
}

export default async function DanPage({ searchParams }: {
  searchParams: Promise<{ tab?: string; q?: string; page?: string; view?: string; size?: string; level?: string; board?: string }>;
}) {
  const params = await searchParams;
  const tab = params.tab === 'rank' || params.tab === 'new' || params.tab === 'honor' || params.tab === 'pro' ? params.tab : 'athletes';
  const proPhotos = tab === 'pro' ? await loadThaiProPhotos() : {};
  const kyuRank = tab === 'rank' && params.board === 'kyu';
  const elo = kyuRank ? await loadElo().catch(() => null) : null;
  const [board, ranking] = await load().catch(() => [null, null] as [Board | null, Ranking | null]);
  const config = await loadPresentation().catch(() => null);
  const presentation = config ? normalizePresentation(config) : defaultPresentation;
  return (
    <div className="min-h-screen">
      <Shell wide>
        <div className="gt-dash gt-directory relative left-1/2 -mb-10 min-h-screen w-screen -translate-x-1/2 overflow-hidden pb-12">
          <SiteBar current="/dan" />
          <main className="dan-page-content">
            <PresentationBanner config={presentation.banner}/>
            <h1 className="sr-only">ทำเนียบนักกีฬา</h1>
            <nav aria-label="หมวดทำเนียบนักกีฬา" className="directory-nav">
              {([
                ["athletes","นักกีฬาทั้งหมด","/dan","entrants"],
                ["rank","อันดับคะแนน","/dan?tab=rank","trophy"],
                ["new","ประกาศดั้งใหม่","/dan?tab=new","news"],
                ["compare","สถิติการพบกัน","/head-to-head","stats"],
                ["pro","มืออาชีพ","/dan?tab=pro","trophy"],
                ["honor","ผู้ก่อตั้งและบุคคลสำคัญหมากล้อมไทย","/dan?tab=honor","school"]
              ] as const).map(([id,label,href,icon]) => (
                <Link key={id} href={href} aria-current={tab === id ? "page" : undefined}
                  className={`${tab === id ? "gt-cta-btn" : "gt-outline-btn"}${id === "honor" || id === "pro" ? " directory-nav-wide" : ""}${id === "pro" ? " directory-nav-pro" : ""}`}><MenuIcon name={icon} className="size-5 shrink-0"/>{label}</Link>
              ))}
            </nav>
            {tab === 'rank' && <nav aria-label="ประเภทอันดับคะแนน" className="rank-switch">
              <Link href="/dan?tab=rank" scroll={false} aria-current={kyuRank ? undefined : "page"}><b>ระดับดั้ง</b><span>GAT POINT</span></Link>
              <Link href="/dan?tab=rank&board=kyu" scroll={false} aria-current={kyuRank ? "page" : undefined}><b>ระดับคิว</b><span>คะแนน RATING POINT</span></Link>
            </nav>}
            {tab === 'pro' ? <ProBoard photos={proPhotos} /> : tab === 'honor' ? <HonorRoll />
              : tab === 'athletes' ? <AthleteDirectorySection searchParams={Promise.resolve(params)} />
              : kyuRank ? <EloRankBoard rows={elo} />
              : board ? (tab === 'new' ? <NewDanBoard board={board} /> : <DanBoard key={tab} board={board} ranking={ranking} initialTab={tab} />)
              : <p role="alert" className="gt-card p-6">ยังโหลดข้อมูลสมาคมไม่ได้ กรุณาลองใหม่อีกครั้ง</p>}
          </main>
          <SiteFooter />
        </div>
      </Shell>
    </div>
  );
}
