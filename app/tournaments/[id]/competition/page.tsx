import Link from "next/link";
import CompetitionDashboard, { type DashboardDivision } from "@/components/CompetitionDashboard";
import { loadEventPage, loadDivisionPage, loadLiveStatus, publicDb } from "../_ui/data";
import { albumsForEvent } from "@/lib/photo-albums";
import "@/app/competition/competition.css";

// Built on first visit and served from cache, rebuilt at most every 30 s or when /api/live/fp sees a change.
// (Before 5 Dec 2026 this page was rebuilt on every visit — about 10 database reads per division — which overloaded
// the database on a busy event day.) The ?tab= choice is read in the browser by CompetitionDashboard.
export const revalidate = 30;
export async function generateStaticParams() { return []; }

export default async function EventCompetition({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const initialTab = "pairings" as const;
  const db = publicDb();
  const { event, divisions, entrants } = await loadEventPage(db, id);
  if (!event) return <main className="competition-page competition-content"><h1>ยังไม่พบรายการแข่งขันที่เผยแพร่</h1><Link href="/tournaments">กลับรายการแข่งขัน</Link></main>;
  const data: DashboardDivision[] = await Promise.all(divisions.map(async division => {
    const [page, fingerprint] = await Promise.all([
      loadDivisionPage(db, id, division.id),
      db?.rpc("gt_division_live_v1", { p_division: division.id }),
    ]);
    return { division, matches: page.matches, byes: page.byes, standings: page.standings,
      people: Array.from(page.people.entries()), boardAvailable: page.boardAvailable,
      standingsAvailable: page.standingsAvailable, fingerprint: fingerprint?.error ? null : fingerprint?.data as string | null ?? null,
      announcements: page.announcements };
  }));
  const [albums, liveStatus] = await Promise.all([albumsForEvent(event.title, event.event_date ?? null), loadLiveStatus(db, id)]);
  return <CompetitionDashboard event={event} divisions={data} entrants={entrants} liveStatus={liveStatus} initialTab={initialTab} albumUrl={albums[0]?.drive_url ?? null} />;
}
