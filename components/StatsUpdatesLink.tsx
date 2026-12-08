import Link from "next/link";

/** ปุ่มไปหน้า "อัปเดตสถิติจากผู้ปกครองและคุณครู" (เช็กก่อนส่ง · ขอบคุณผู้ส่ง) — ใช้ในหน้าสถิติ ผลการแข่งขัน และหน้าส่งผล */
export default function StatsUpdatesLink({ className = "" }: { className?: string }) {
  return (
    <Link href="/stats/updates" className={`flex min-h-14 items-center justify-between gap-3 rounded-2xl border-[3px] border-[#17643a] bg-white px-4 py-3 text-[#0b2a5c] no-underline hover:bg-[#f6fcf8] ${className}`}>
      <span className="min-w-0">
        <b className="block text-[17px] text-[#17643a]">✓ อัปเดตสถิติจากผู้ปกครองและคุณครู</b>
        <span className="block text-sm text-[#47607f]">เช็กก่อนส่ง: รายการไหนได้รับผลแล้ว รุ่นไหนยังขาด · ♥ ขอบคุณผู้ส่งข้อมูล</span>
      </span>
      <span aria-hidden="true" className="shrink-0 text-2xl text-[#17643a]">→</span>
    </Link>
  );
}
