import type { Metadata } from "next";
import PublicPage from "@/components/PublicPage";
import { publicDb } from "@/app/tournaments/[id]/_ui/data";
import { thaiDate } from "@/lib/division-display";
import StatsBoard, { type Scores, type WinStats } from "./StatsBoard";
import StatsUpdatesLink from "@/components/StatsUpdatesLink";

// Rebuilt at most every 5 minutes; all switching (ดั้ง/คิว/ระดับ) happens in the browser, so taps are instant.
export const revalidate = 300;
export const metadata: Metadata = { title: "อันดับและสถิติ" };

// อันดับและสถิติ: เรียงตามคะแนน (ดั้ง = GAT POINT ของสมาคม, คิว = RATING POINT) แยกดั้ง / คิว และระดับ · ทุกแถวดูได้ว่ามาจากรายการไหน (ที่มาของสถิติ)
export default async function StatsPage() {
  const db = publicDb();
  const [res, dan, kyu] = db ? await Promise.all([
    db.rpc("gt_public_win_stats_v1", { p_year: null }), db.rpc("gt_national_ranking_v1"), db.rpc("gt_public_elo_ranking_v1"),
  ]) : [null, null, null];
  const data: WinStats = (res && !res.error && res.data) ? res.data as WinStats : { year: null, from: null, to: null, games: 0, events: [], players: [] };
  const danRows = (dan?.data as { rows?: { go_id: string | null; score: number | null }[] } | null)?.rows;
  const kyuRows = kyu?.data as { go_id: string; score_q: number; is_dan: boolean }[] | null | undefined;
  const scores: Scores = !dan?.error && !kyu?.error && Array.isArray(danRows) && Array.isArray(kyuRows) ? {
    dan: Object.fromEntries(danRows.filter((r) => r.go_id && r.score !== null).map((r) => [r.go_id, Number(r.score)])),
    kyu: Object.fromEntries(kyuRows.filter((r) => !r.is_dan).map((r) => [r.go_id, r.score_q / 4])),
  } : null;
  const year = (data.year ?? new Date().getFullYear()) + 543;
  const range = data.from && data.to ? ` · ${thaiDate(data.from, "short")} – ${thaiDate(data.to, "short")}` : "";
  return (
    <PublicPage icon="stats" title="อันดับและสถิติ" sub={`เรียงตามคะแนน · ผลแข่งปี ${year}${range}`}>
      <StatsBoard data={data} scores={scores} />
      <StatsUpdatesLink className="mx-auto mt-4 max-w-3xl" />
    </PublicPage>
  );
}
