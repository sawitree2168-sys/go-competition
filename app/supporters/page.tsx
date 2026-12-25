/* eslint-disable @next/next/no-img-element -- small local badge files */
import type { Metadata } from "next";
import Link from "next/link";
import { Shell } from "@/app/tournaments/[id]/_ui/chrome";
import SiteBar from "@/app/tournaments/[id]/_ui/SiteBar";
import { publicDb } from "@/app/tournaments/[id]/_ui/data";
import { SiteFooter } from "@/components/SiteDesign";
import SupporterLevels from "@/components/supporters/SupporterLevels";
import WhySupport from "@/components/supporters/WhySupport";
import MySupporterCard from "@/components/supporters/MySupporterCard";
import { SUPPORTER_LEVELS, badgeSrc, glowFor } from "@/lib/supporters.mjs";
import "@/components/supporters/supporters.css";

export const metadata: Metadata = {
  title: "ระดับผู้สนับสนุนเว็บไซต์ · GO TOURNAMENT",
  description: "ระดับผู้สนับสนุน 8 ขั้นของ GO TOURNAMENT สะสม Supporter XP และร่วมพัฒนาวงการหมากล้อมไทย",
};
export const revalidate = 60;

type Public = { open: boolean; supporters: { name: string; level: number }[] };

export default async function SupportersPage() {
  const data = await publicDb()?.rpc("gt_supporters_public_v1").then((r) => (r.error ? null : (r.data as Public)), () => null) ?? null;
  const all = data?.supporters ?? [];
  const hall = all.filter((p) => p.level === 8), people = all.filter((p) => p.level < 8);
  return <div className="min-h-screen"><Shell wide>
    <div className="relative left-1/2 w-screen -translate-x-1/2"><SiteBar current="/sponsors" /></div>
    <main className="su">
      <SupporterLevels />
      <div className="su-body">
        <WhySupport />
        <MySupporterCard open={data?.open ?? false} />
        <section><h2>กติกา</h2><ul className="su-rules">
          <li>1 บาท = 1 Supporter XP</li>
          <li>สนับสนุนได้หลายครั้ง ยอดรวมกันไปเรื่อย ๆ</li>
          <li>คะแนนไม่มีวันหมดอายุ</li>
          <li>ตราขึ้นเองหลังแอดมินยืนยันว่าเงินเข้าแล้ว</li>
          <li>ไม่มีผลต่อ RATING POINT ระดับฝีมือ การจับคู่ และผลแข่งขัน</li>
          <li>ไม่สนับสนุนก็ใช้เว็บไซต์พื้นฐานได้ตามปกติ</li>
        </ul></section>
        {hall.length > 0 && <section className="su-hall"><h2>หอเกียรติยศ</h2>{hall.map((p, i) => <div key={i}><img src={badgeSrc(8)} alt="ตรา LV.8 GO Legacy" /><strong>{p.name}</strong></div>)}</section>}
        <section className="su-names"><h2>รายชื่อผู้สนับสนุน</h2>
          {people.length || hall.length ? <ul>{people.map((p, i) => <li key={i} className={p.level === 7 ? "top gold" : p.level > 4 ? "top" : undefined}><img src={badgeSrc(p.level)} alt="" style={{ borderColor: SUPPORTER_LEVELS[p.level - 1].color, boxShadow: glowFor(p.level, 0.4) }} /><span>{p.name}</span><em>LV.{p.level}</em></li>)}</ul>
            : <p style={{ marginTop: 8 }}>ยังไม่มีรายชื่อ</p>}
        </section>
        <Link href="/sponsors" className="gt-outline-btn flex min-h-12 items-center justify-center font-semibold">ดูสปอนเซอร์ที่เป็นบริษัท</Link>
      </div>
    </main>
    <SiteFooter />
  </Shell></div>;
}
