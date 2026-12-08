import PublicPage from "@/components/PublicPage";
import { AthleteHomeBanner } from "@/components/SiteDesign";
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
    <PublicPage icon="upload" title="ส่งตารางผลการแข่งขัน" sub="รู้เฉพาะรุ่นของลูกก็ส่งได้ • ถ่ายรูปหรือแนบเพิ่มได้ • ไม่ต้องล็อกอิน" current="/results/submit" hero={<><AthleteHomeBanner /><div className="mx-auto max-w-7xl px-4 py-4 text-[#0b2a5c]"><h1 className="text-xl font-bold sm:text-2xl">ส่งตารางผลการแข่งขัน</h1><p className="mt-1 text-sm sm:text-base">รู้เฉพาะรุ่นของลูกก็ส่งได้ • ถ่ายรูปหรือแนบเพิ่มได้ • ไม่ต้องล็อกอิน</p></div></>}>
      <ResultSubmit context={context} initialTitle={typeof title === "string" ? title.slice(0,200) : ""} initialUnit={typeof unit === "string" ? unit.slice(0,80) : ""} initialAthlete={typeof athlete === "string" ? athlete.slice(0, 160) : ""} />
    </PublicPage>
  );
}
