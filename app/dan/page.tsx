import Link from 'next/link';
import AthleteDirectorySection from '@/components/AthleteDirectorySection';
import { PresentationBanner, Sponsors } from '@/components/Presentation';
import { defaultPresentation, normalizePresentation } from '@/lib/site-presentation';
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
  return (
    <div className="min-h-screen">
      <Shell wide>
        <div className="gt-dash gt-directory relative left-1/2 -mb-10 min-h-screen w-screen -translate-x-1/2 overflow-hidden pb-12">
          <SiteBar current="/dan" />
          <main className="dan-page-content">
            <PresentationBanner config={presentation.banner}/>
            <h1 className="mt-5 text-2xl font-bold">ทำเนียบนักกีฬา</h1>
            <nav aria-label="หมวดทำเนียบนักกีฬา" className="my-5 flex flex-wrap gap-2">
              {([{ id: 'athletes', label: 'นักกีฬาทั้งหมด' }, { id: 'rank', label: 'อันดับคะแนน' }, { id: 'new', label: 'ประกาศดั้งใหม่' }] as const).map(item => (
                <Link key={item.id} href={item.id === 'athletes' ? '/dan' : `/dan?tab=${item.id}`} aria-current={tab === item.id ? 'page' : undefined}
                  className={`${tab === item.id ? 'gt-cta-btn' : 'gt-outline-btn'} inline-flex min-h-12 items-center justify-center px-4 text-sm font-semibold`}>{item.label}</Link>
              ))}
            </nav>
            {tab === 'athletes' ? <AthleteDirectorySection searchParams={Promise.resolve(params)} />
              : board ? <DanBoard key={tab} board={board} ranking={ranking} initialTab={tab} hideTabs={tab === 'new'} />
              : <p role="alert" className="gt-card p-6">ยังโหลดข้อมูลสมาคมไม่ได้ กรุณาลองใหม่อีกครั้ง</p>}
            <Sponsors items={presentation.sponsors}/>
          </main>
          <SiteFooter />
        </div>
      </Shell>
    </div>
  );
}
