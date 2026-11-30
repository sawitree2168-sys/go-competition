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
import DanBoard, { type Board } from "./DanBoard";
import type { Ranking } from "./RankTable";

export const metadata: Metadata = { title: "ทำเนียบนักกีฬาหมากล้อมไทย · GO TOURNAMENT" };

// The association updates its list a few times a month; rebuild at most every 10 minutes.
export const revalidate = 30;

async function load(): Promise<[Board | null, Ranking | null]> {
  const db = publicDb();
  if (!db) return [null, null];
  const [b, r] = await Promise.all([db.rpc("gt_dan_board_v1"), db.rpc("gt_national_ranking_v1")]);
  return [b.error || !b.data ? null : (b.data as Board), r.error || !r.data ? null : (r.data as Ranking)];
}

export default async function DanPage({ searchParams }: {
  searchParams: Promise<{ tab?: string; q?: string; page?: string; view?: string; size?: string; level?: string }>;
}) {
  const params = await searchParams;
  const tab = params.tab === 'rank' || params.tab === 'new' ? params.tab : 'athletes';
  const [board, ranking] = await load();
  const result = await publicDb()?.from('gt_site_presentation_v1').select('config').eq('page','dan').maybeSingle();
  const presentation = result?.data ? normalizePresentation(result.data.config) : defaultPresentation;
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
