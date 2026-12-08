/* eslint-disable @next/next/no-img-element -- static poster thumbnail */
import Link from "next/link";

/** Invitation to send outside results (wall lists) — shown on the home and results pages, mobile and desktop. */
export default function SubmitResultsBanner({ className = "" }: { className?: string }) {
  return (
    <Link href="/results/submit" aria-label="ส่งผลการแข่งขัน — ร่วมด้วยช่วยกันเติมสถิติการแข่งขันของลูก ๆ"
      className={`flex items-center gap-3 overflow-hidden rounded-2xl border-2 border-[#e3b23c] bg-gradient-to-r from-[#0b3a8c] to-[#1257c9] p-3 text-white shadow-md sm:gap-5 sm:p-4 ${className}`}>
      <img src="/design/result-submit-poster.webp" alt="" width="1122" height="1402" loading="lazy"
        className="h-24 w-auto shrink-0 rounded-lg border-2 border-white/70 sm:h-32" />
      <span className="min-w-0 flex-1">
        <b className="block text-base leading-snug text-[#ffd84d] sm:text-xl">ร่วมด้วยช่วยกัน เติมสถิติการแข่งขันของลูก ๆ</b>
        <span className="mt-1 block text-sm leading-snug sm:text-base">มีภาพผลการแข่งขัน หรือวอลล์ลิสต์ที่ยังไม่อยู่ในระบบ? ส่งได้เลย ไม่ต้องล็อกอิน</span>
        <span className="mt-2 inline-flex min-h-10 items-center rounded-full bg-[#ffd84d] px-4 text-sm font-bold text-[#0b3a8c] sm:text-base">ส่งผลการแข่งขัน →</span>
      </span>
    </Link>
  );
}
