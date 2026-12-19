import type { Metadata } from "next";
import PublicPage from "@/components/PublicPage";
import { loadStatsUpdates } from "@/lib/stats-updates";
import StatsUpdates from "./StatsUpdates";
import { publicDb } from "@/app/tournaments/[id]/_ui/data";
import Link from "next/link";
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
      <section className="mx-auto mb-5 max-w-[1240px] rounded-2xl border-2 border-amber-300 bg-white p-4 text-[#0b2a5c]">
        <h2 className="text-xl font-bold">ผลการตรวจสอบข้อมูลที่ส่งเข้ามา</h2>
        {reviewResult?.error ? <p>ไม่สามารถโหลดสถานะได้ กรุณาลองใหม่</p> : reviews.map((r, i) => <article key={i} className="border-b border-slate-200 py-3"><h3 className="font-bold">{r.event}</h3><p>รุ่น: {r.divisions.join(", ") || "ยังไม่ระบุ"}</p><p className="font-semibold text-amber-800">{r.status}</p><p>{r.reason}</p><Link href="/results/submit" className="underline">ส่งข้อมูลเพิ่มเติม</Link></article>)}
      </section>
      <StatsUpdates data={data} />
    </PublicPage>
  );
}
