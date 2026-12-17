import MenuIcon from "@/components/MenuIcon";
import Link from 'next/link';
import AthleteDirectorySection from '@/components/AthleteDirectorySection';
import { PresentationBanner, Sponsors } from '@/components/Presentation';
import { defaultPresentation, normalizePresentation } from '@/lib/site-presentation';
import { loadTgsSponsors } from '@/lib/tgs-sponsors';
import "../tournaments/directory.css";
import "./dan.css";
import { SiteFooter } from "@/components/SiteDesign";
import type { Metadata } from "next";
import { Shell } from "@/app/tournaments/[id]/_ui/chrome";
import SiteBar from "@/app/tournaments/[id]/_ui/SiteBar";
import { publicDb } from "@/app/tournaments/[id]/_ui/data";
import { unstable_cache } from "next/cache";
import DanBoard, { type Board } from "./DanBoard";
import type { Ranking } from "./RankTable";

export const metadata: Metadata = { title: "ทำเนียบนักกีฬาหมากล้อมไทย · GO TOURNAMENT" };

// The association updates its list a few times a month; rebuild at most every 10 minutes.
export const revalidate = 30;

// The page reads the URL (tabs, search), so it is rebuilt per visit; the data underneath is shared for 60 s.
const load = unstable_cache(loadFresh, ["dan-board-v1"], { revalidate: 60 });
const loadPresentation = unstable_cache(async () => {
  const result = await publicDb()?.from("gt_site_presentation_v1").select("config").eq("page", "dan").maybeSingle();
  return result?.data?.config ?? null;
}, ["dan-presentation-v1"], { revalidate: 60 });

async function loadFresh(): Promise<[Board | null, Ranking | null]> {
  const db = publicDb();
  if (!db) return [null, null];
  const [b, r] = await Promise.all([db.rpc("gt_dan_board_v1"), db.rpc("gt_national_ranking_v1")]);
  if (b.error || r.error) throw new Error("dan board unavailable"); // errors are not cached
  return [b.data ? (b.data as Board) : null, r.data ? (r.data as Ranking) : null];
}

export default async function DanPage({ searchParams }: {
  searchParams: Promise<{ tab?: string; q?: string; page?: string; view?: string; size?: string; level?: string }>;
}) {
  const params = await searchParams;
  const tab = params.tab === 'rank' || params.tab === 'new' ? params.tab : 'athletes';
  const [board, ranking] = await load().catch(() => [null, null] as [Board | null, Ranking | null]);
  const config = await loadPresentation().catch(() => null);
  const presentation = config ? normalizePresentation(config) : defaultPresentation;
  // Sponsors come from the TGS sponsor sheet; the list saved in the admin panel is the backup.
  const sheetSponsors = await loadTgsSponsors().catch(() => null);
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
                ["compare","สถิติการพบกัน","/head-to-head","stats"]
              ] as const).map(([id,label,href,icon]) => (
                <Link key={id} href={href} aria-current={tab === id ? "page" : undefined}
                  className={tab === id ? "gt-cta-btn" : "gt-outline-btn"}><MenuIcon name={icon} className="size-5 shrink-0"/>{label}</Link>
              ))}
            </nav>
            <div className="my-3 flex flex-wrap justify-end gap-2"><Link href="/elo-rating/ranking" className="gt-outline-btn inline-flex min-h-11 items-center gap-2 px-4 py-2"><MenuIcon name="trophy" className="size-5"/> อันดับ ELO ระดับคิว</Link><Link href="/elo-rating" className="gt-outline-btn inline-flex min-h-11 items-center gap-2 px-4 py-2"><MenuIcon name="stats" className="size-5"/> คะแนน ELO Rating คืออะไร? ทดลองคำนวณ</Link></div>
            {tab === 'athletes' ? <AthleteDirectorySection searchParams={Promise.resolve(params)} />
              : board ? <DanBoard key={tab} board={board} ranking={ranking} initialTab={tab} hideTabs={tab === 'new'} />
              : <p role="alert" className="gt-card p-6">ยังโหลดข้อมูลสมาคมไม่ได้ กรุณาลองใหม่อีกครั้ง</p>}
            <Sponsors items={sheetSponsors ?? presentation.sponsors}/>
          </main>
          <SiteFooter />
        </div>
      </Shell>
    </div>
  );
}
