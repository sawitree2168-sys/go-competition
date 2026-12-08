import PublicPage from "@/components/PublicPage";
import { loadHistoryWall } from "@/lib/history-walllist";
import ResultSubmit from "./ResultSubmit";

export const metadata = { title: "ส่งภาพผลการแข่งขัน | GO TOURNAMENT", referrer: "no-referrer" as const };

export default async function Page({ searchParams }: { searchParams: Promise<{ event?: string; division?: string; athlete?: string; title?: string; unit?: string }> }) {
  const { event, division, athlete, title, unit } = await searchParams;
  const wall = typeof event === "string"
    ? await loadHistoryWall(event, typeof division === "string" ? division : null)
    : null;
  const context = wall?.division ? {
    id: wall.event.id, title: wall.event.title, division: wall.division,
    divisions: wall.divisions.map(item => item.name),
    athletes: wall.rows.map(row => row.full_name),
  } : null;
  return (
    <PublicPage icon="upload" title="ส่งตารางผลการแข่งขัน" sub="รู้เฉพาะรุ่นของลูกก็ส่งได้ • ถ่ายรูปหรือแนบเพิ่มได้ • ไม่ต้องล็อกอิน" current="/results/submit">
      <ResultSubmit context={context} initialTitle={typeof title === "string" ? title.slice(0,200) : ""} initialUnit={typeof unit === "string" ? unit.slice(0,80) : ""} initialAthlete={typeof athlete === "string" ? athlete.slice(0, 160) : ""} />
    </PublicPage>
  );
}
