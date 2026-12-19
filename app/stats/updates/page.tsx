import type { Metadata } from "next";
import PublicPage from "@/components/PublicPage";
import { loadStatsUpdates } from "@/lib/stats-updates";
import StatsUpdates from "./StatsUpdates";
import { publicDb } from "@/app/tournaments/[id]/_ui/data";
type Review = { event: string; divisions: string[]; status: string; reason: string };

export const metadata: Metadata = { title: "อัปเดตสถิติจากผู้ปกครองและคุณครู | GO TOURNAMENT" };
export const revalidate = 60;

// ข่าวอัปเดตสถิติ: เช็กก่อนส่ง · ขอบคุณผู้ร่วมส่งข้อมูล · แหล่งข้อมูลและรายการที่อัปเดต
export default async function Page() {
  const data = await loadStatsUpdates();
  const reviewResult = await publicDb()?.rpc("gt_stats_review_public_v1");
  const reviews: Review[] = Array.isArray(reviewResult?.data) ? reviewResult.data as Review[] : [];
  const hero = (
    <section aria-label="อัปเดตสถิติจากผู้ปกครองและคุณครู" className="w-full overflow-hidden bg-[#eaf2fc]">
      <h1 className="m-0 leading-[0]">
        {/* eslint-disable-next-line @next/next/no-img-element -- full-width artwork banner, same as the home banner */}
        <img src="/design/stats-update-banner.webp" width={2172} height={724} fetchPriority="high" className="block h-auto w-full"
          alt="อัปเดตสถิติจากผู้ปกครองและคุณครู — ร่วมส่งผลการแข่งขัน เติมเต็มประวัตินักกีฬา: ภาพผลการแข่งขัน วอลล์ลิสต์ รุ่นแข่งขัน" />
      </h1>
    </section>
  );
  return (
    <PublicPage icon="stats" title="อัปเดตสถิติจากผู้ปกครองและคุณครู" current="/stats" hero={hero}>
      <section className="mx-auto mb-3 w-full max-w-[1240px] rounded-xl border border-amber-300 bg-white p-3 text-[#0b2a5c] sm:p-4">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h2 className="m-0 text-[16px] font-bold leading-snug sm:text-lg">ผลการตรวจสอบข้อมูล</h2>
          <span className="rounded-full bg-slate-100 px-2 py-1 text-[11px] font-semibold">{reviews.length} รายการ</span>
        </div>
        <p className="mb-3 text-[12px] leading-relaxed text-slate-600 sm:text-sm">รายการที่ข้อมูลไม่ครบ กรุณาส่งตารางวอลล์ลิสต์ครบทั้งรุ่นเพิ่มเติม</p>
        {reviewResult?.error ? <p className="text-sm">ไม่สามารถโหลดสถานะได้ กรุณาลองใหม่</p> : <div className="grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-3">{reviews.map((r, i) => <article key={i} className="min-w-0 rounded-lg border border-slate-200 p-2.5">
          <h3 className="m-0 break-words text-[14px] font-bold leading-snug sm:text-[15px]">{r.event}</h3>
          <div className="mt-1 flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
            <p className="m-0 text-[12px] leading-snug text-slate-600">รุ่น: {r.divisions.join(", ") || "ยังไม่ระบุ"}</p>
            <span className="rounded bg-amber-50 px-2 py-1 text-[11px] font-semibold leading-tight text-amber-900">{r.status}</span>
          </div>
        </article>)}</div>}
      </section>
      <StatsUpdates data={data} />
    </PublicPage>
  );
}
