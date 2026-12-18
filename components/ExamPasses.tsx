// โหมด "สอบผ่าน": ผลสอบวัดระดับฝีมือเท่านั้น เรียงเป็นขั้น แยกจากผลแข่งขัน (แบบที่ครูเห็นชอบ 19 ธ.ค. 2569)
import { thaiDate } from "@/lib/division-display";

export type ExamStep = { kyu: number; date: string | null; event: string };

/** Gold medal with a tick; drawn so it stays sharp on every screen. */
export function ExamMedal({ className = "h-7 w-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 36" aria-hidden="true" className={`shrink-0 ${className}`}>
      <path d="M9 19 5 34l6-2.5L14.5 36 18 22zM23 19l4 15-6-2.5L17.5 36 14 22z" fill="#1550ad" />
      <circle cx="16" cy="13" r="12.2" fill="#f0c24a" stroke="#a8741a" strokeWidth="1.4" />
      <circle cx="16" cy="13" r="8.8" fill="#fff6d6" stroke="#d6a73c" strokeWidth="1" />
      <path d="m11.6 13.2 3.1 3.1 5.8-6.3" fill="none" stroke="#17643a" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default function ExamPasses({ steps }: { steps: ExamStep[] }) {
  if (!steps.length) return null;
  const top = steps.length - 1;
  return (
    <section aria-labelledby="exam-passes-h" className="overflow-hidden rounded-2xl border-[2.5px] border-[#d4a634] bg-white shadow-[0_3px_0_#e5d4aa]">
      <div className="flex items-center gap-3 bg-gradient-to-r from-[#0b3d91] to-[#1768bd] px-4 py-3 text-white">
        <ExamMedal className="h-12 w-11" />
        <div className="min-w-0">
          <h2 id="exam-passes-h" className="text-lg font-bold leading-snug text-[#ffe08a] lg:text-xl">สอบผ่านวัดระดับฝีมือ</h2>
          <p className="text-sm">{steps.length > 1 ? `สอบผ่านแล้ว ${steps.length} ขั้น` : "สอบผ่านแล้ว"} · สูงสุด {steps[top].kyu} คิว</p>
        </div>
      </div>
      <ol className="m-0 space-y-2.5 p-3.5 lg:p-5">
        {steps.map((s, i) => {
          const last = i === top;
          // each step is a little wider than the one before it: a staircase that also fits a 320 px phone
          const width = steps.length === 1 ? 100 : 78 + (22 * i) / top;
          return (
            <li key={s.kyu} className="list-none">
              <div style={{ width: `${width}%` }} className={`flex items-center gap-3 rounded-xl border-2 p-2.5 ${last ? "border-[#d4a634] bg-[#fff8e1]" : "border-[#b9d0ee] bg-[#f3f8ff]"}`}>
                <span className={`flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-full border-2 leading-none ${last ? "border-[#a8741a] bg-[#ffd34d] text-[#3d2c00]" : "border-[#2f6fc4] bg-white text-[#0f3570]"}`}>
                  <b className="text-xl tabular-nums">{s.kyu}</b><span className="mt-0.5 text-xs font-bold">คิว</span>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <b className="text-base text-[#17643a]">✓ สอบผ่าน</b>
                    {last && steps.length > 1 && <span className="rounded-full bg-[#0b3d91] px-2.5 py-0.5 text-xs font-bold text-white">ล่าสุด</span>}
                  </span>
                  <span className="block break-words text-sm leading-snug text-[#173f73]">{s.event}</span>
                  <span className="block text-sm text-[#4f6683]">{s.date ? thaiDate(s.date) : "ไม่มีวันที่ในทะเบียน"}</span>
                </span>
              </div>
            </li>
          );
        })}
      </ol>
      <p className="border-t border-[#ecdcae] px-4 py-2.5 text-sm text-[#4f6683]">ข้อมูลจากทำเนียบคิวสมาคม · แสดงเฉพาะขั้นที่มีผลสอบ · รุ่นที่ลงแข่งไม่นับเป็นการสอบผ่าน</p>
    </section>
  );
}
