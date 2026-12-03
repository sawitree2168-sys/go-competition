import type { Metadata } from "next";
import { Shell } from "@/app/tournaments/[id]/_ui/chrome";
import SiteBar from "@/app/tournaments/[id]/_ui/SiteBar";
import { SiteFooter } from "@/components/SiteDesign";
import KyuCheck from "./KyuCheck";

export const metadata: Metadata = { title: "เช็ครุ่นที่ควรแข่ง · GO TOURNAMENT" };

// หน้าสาธารณะ: ผู้ปกครอง/นักกีฬาค้นชื่อ → ระดับที่ควรแข่งจากทำเนียบคิวสมาคม + ผลที่ได้ที่ 1–3 ล่าสุด
export default function KyuCheckPage() {
  return (
    <Shell wide>
      <SiteBar current="/kyu-check" />
      <main className="mx-auto w-full max-w-4xl px-4 py-6 text-[#0a1f4d]">
        <div className="rounded-2xl bg-gradient-to-r from-[#071b3e] to-[#16447f] px-5 py-6 text-white shadow">
          <p className="text-xs font-bold tracking-widest text-[#eccc7c]">KYU CHECK</p>
          <h1 className="mt-1 text-2xl font-extrabold">เช็ครุ่นที่ควรแข่ง</h1>
          <p className="mt-2 text-sm text-blue-100">ค้นชื่อนักกีฬา ดูระดับที่ควรแข่งจากทำเนียบคิวสมาคม และผลที่ได้ที่ 1–3 ล่าสุด ก่อนสมัครแข่งขัน</p>
        </div>
        <KyuCheck />
      </main>
      <SiteFooter />
    </Shell>
  );
}
