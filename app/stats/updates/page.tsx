import type { Metadata } from "next";
import PublicPage from "@/components/PublicPage";
import { loadStatsOutcomes, loadStatsUpdates } from "@/lib/stats-updates";
import StatsUpdates from "./StatsUpdates";

export const metadata: Metadata = { title: "อัปเดตสถิติจากผู้ปกครองและคุณครู | GO TOURNAMENT" };
export const revalidate = 60;

// ข่าวอัปเดตสถิติ: เช็กก่อนส่ง · ขอบคุณผู้ร่วมส่งข้อมูล · แหล่งข้อมูลและรายการที่อัปเดต
export default async function Page() {
  const [data, outcomes] = await Promise.all([loadStatsUpdates(), loadStatsOutcomes()]);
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
      <StatsUpdates data={{ ...data, updates: [] }} outcomes={outcomes} />
    </PublicPage>
  );
}
