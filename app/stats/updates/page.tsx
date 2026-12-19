import type { Metadata } from "next";
import PublicPage from "@/components/PublicPage";
import { loadStatsUpdates } from "@/lib/stats-updates";
import StatsUpdates from "./StatsUpdates";
import Link from "next/link";
import { publicDb } from "@/app/tournaments/[id]/_ui/data";
type Review = { event: string; divisions: string[]; status: string; reason: string };

export const metadata: Metadata = { title: "อัปเดตสถิติจากผู้ปกครองและคุณครู | GO TOURNAMENT" };
export const revalidate = 60;

// ข่าวอัปเดตสถิติ: เช็กก่อนส่ง · ขอบคุณผู้ร่วมส่งข้อมูล · แหล่งข้อมูลและรายการที่อัปเดต
export default async function Page() {
  const data = await loadStatsUpdates();
  const reviewResult = await publicDb()?.rpc("gt_stats_review_public_v1");
  const reviews: Review[] = Array.isArray(reviewResult?.data) ? reviewResult.data as Review[] : [];
  const passed = reviews.filter(r => r.status.startsWith("ใช้ได้")).length;
  const failed = reviews.filter(r => r.status.startsWith("ใช้ไม่ได้")).length;
  const partial = reviews.filter(r => r.status === "นำเข้าแล้วบางส่วน").length;
  const waiting = reviews.length - passed - failed - partial;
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
        <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-4">{[["ทั้งหมด",reviews.length],["นำเข้าแล้ว",passed],["ใช้ไม่ได้",failed],["บางส่วน",partial],["รอตรวจ",waiting]].map(([label,n]) => <div key={label} className="rounded-lg bg-slate-100 p-2 text-center"><div className="text-lg font-bold">{n}</div><div className="text-[12px]">{label}</div></div>)}</div><p className="mb-3 text-[12px] leading-relaxed text-slate-600 sm:text-sm">เฉพาะรายการที่ใช้ไม่ได้ กรุณาส่งภาพตารางผลการแข่งขันที่เห็นรายชื่อและผลครบทุกรอบ ไม่ใช้ภาพรับรางวัลหรือใบประกาศแทน</p>
        {reviewResult?.error ? <p className="text-sm">ไม่สามารถโหลดสถานะได้ กรุณาลองใหม่</p> : <div className="grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-3">{reviews.map((r, i) => <article key={i} className="min-w-0 rounded-lg border border-slate-200 p-2.5">
          <h3 className="m-0 break-words text-[14px] font-bold leading-snug sm:text-[15px]">{r.event}</h3>
          <div className="mt-1 flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
            <p className="m-0 text-[12px] leading-snug text-slate-600">รุ่น: {r.divisions.join(", ") || "ยังไม่ระบุ"}</p>
            <span className={`rounded px-2 py-1 text-[11px] font-semibold leading-tight ${r.status.startsWith("ใช้ได้") ? "bg-green-50 text-green-800" : r.status.startsWith("ใช้ไม่ได้") ? "bg-red-50 text-red-800" : "bg-slate-100 text-slate-700"}`}>{r.status}</span>
          </div>
          {!r.status.startsWith("ใช้ไม่ได้") && <p className="mt-1 text-[12px] leading-snug text-slate-600">{r.reason}</p>}
          {r.status.startsWith("ใช้ไม่ได้") && <><p className="mt-2 mb-1 text-[12px] leading-snug text-slate-700">{/Burapha|Rayong/i.test(r.event) ? "ได้รับภาพรางวัลหรือใบประกาศ แต่ไม่มีตารางผลการแข่งขัน" : /ZEER GO KYU WAR/i.test(r.event) ? "ภาพตารางเห็นเพียงบางอันดับและบางรอบ" : "ตารางผลการแข่งขันไม่ครบทุกรอบหรือไม่เห็นคะแนน"}</p>
          <Link href={`/results/submit?title=${encodeURIComponent(r.event)}&unit=${encodeURIComponent(r.divisions.length === 1 ? r.divisions[0] : "")}`} className="inline-flex min-h-[44px] items-center text-[13px] font-bold text-[#0b3f86] underline">ส่งข้อมูลใหม่ →</Link></>}
        </article>)}</div>}
      </section>
      <StatsUpdates data={data} />
    </PublicPage>
  );
}
