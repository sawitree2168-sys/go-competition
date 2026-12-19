// โหมด "สอบผ่าน": ผลสอบวัดระดับฝีมือเท่านั้น เรียงเป็นขั้น แยกจากผลแข่งขัน (แบบที่ครูเห็นชอบ 19 ธ.ค. 2569)
import { thaiDate } from "@/lib/division-display";
import { danExamLabel, danNow, danTopLabel, danUps, firstDanOn, type DanExam } from "@/lib/dan-exam";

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

const ring = (last: boolean) => `flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-full border-2 leading-none ${last ? "border-[#a8741a] bg-[#ffd34d] text-[#3d2c00]" : "border-[#2f6fc4] bg-white text-[#0f3570]"}`;
const box = (last: boolean) => `rounded-xl border-2 p-2.5 ${last ? "border-[#d4a634] bg-[#fff8e1]" : "border-[#b9d0ee] bg-[#f3f8ff]"}`;
const Latest = () => <span className="rounded-full bg-[#0b3d91] px-2.5 py-0.5 text-xs font-bold text-white">ล่าสุด</span>;

/** 1 ดั้ง: three rounds (Qualifier 1, Qualifier 2, Verifier), each with its examiner, as announced by the association. */
function DanStep({ d, only }: { d: DanExam; only: boolean }) {
  const passed = d.rounds.length > 0;
  const top = !danUps(d).length;
  return (
    <li className="list-none">
      <div className={box(top)}>
        <div className="flex items-center gap-3">
          <span className={ring(top)}>{passed || d.level ? <><b className="text-xl">{passed ? 1 : d.level}</b><span className="mt-0.5 text-xs font-bold">ดั้ง</span></> : <b className="text-lg">ดั้ง</b>}</span>
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1"><b className="text-base text-[#17643a]">✓ {passed ? `สอบผ่าน ${danExamLabel(d)}` : `ได้รับการรับรอง ${danExamLabel(d)}`}</b>{!only && !danNow(d) && !danUps(d).length && <Latest />}</span>
            <span className="block text-sm font-semibold text-[#173f73]">เลขดั้ง {d.dan_number}{d.rounds.length === 3 ? " · ผ่านครบ 3 รอบ" : ""}</span>
            <span className="block text-sm text-[#4f6683]">{firstDanOn(d) ? `สอบผ่าน ${thaiDate(firstDanOn(d)!)} · ` : ""}{d.announced_on ? `ประกาศ ${thaiDate(d.announced_on)}` : d.awarded_year ? `ปี ${d.awarded_year}` : "ไม่มีวันที่ในทะเบียน"}{!passed && " · ไม่มีรายละเอียดการสอบในประกาศ"}</span>
          </span>
        </div>
        {passed && <ol aria-label="รอบการสอบ" className="m-0 mt-2.5 grid gap-1.5 p-0 lg:grid-cols-3">
          {d.rounds.map((r, i) => <li key={r.role} className="flex list-none items-start gap-2 rounded-lg border border-[#e3c878] bg-white px-2.5 py-2">
            <span aria-hidden="true" className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[#17643a] text-sm font-bold text-white">✓</span>
            <span className="min-w-0 text-sm leading-snug text-[#173f73]">
              <b className="block text-[#0f3570]">รอบที่ {i + 1} ผ่าน <span className="font-semibold text-[#4f6683]">({r.role})</span></b>
              <span className="block break-words">ผู้สอบ: {r.name}</span>
            </span>
          </li>)}
        </ol>}
      </div>
    </li>
  );
}

export default function ExamPasses({ steps, dan = null }: { steps: ExamStep[]; dan?: DanExam | null }) {
  const ups = dan ? danUps(dan) : [];
  const count = steps.length + (dan ? 1 : 0) + ups.length;
  if (!count) return null;
  const now = dan ? danNow(dan) : null;
  const highest = dan ? (now ? `${danTopLabel(dan)} · ปัจจุบัน ${now} ดั้ง` : danTopLabel(dan)) : `${steps[steps.length - 1].kyu} คิว`;
  return (
    <section aria-labelledby="exam-passes-h" className="overflow-hidden rounded-2xl border-[2.5px] border-[#d4a634] bg-white shadow-[0_3px_0_#e5d4aa]">
      <div className="flex items-center gap-3 bg-gradient-to-r from-[#0b3d91] to-[#1768bd] px-4 py-3 text-white">
        <ExamMedal className="h-12 w-11" />
        <div className="min-w-0">
          <h2 id="exam-passes-h" className="text-lg font-bold leading-snug text-[#ffe08a] lg:text-xl">สอบผ่านวัดระดับฝีมือ</h2>
          <p className="text-sm">{count > 1 ? `ผ่านแล้ว ${count} ขั้น` : "ผ่านแล้ว"} · สูงสุด {highest}</p>
        </div>
      </div>
      <ol className="m-0 space-y-2.5 p-3.5 lg:p-5">
        {steps.map((s, i) => {
          const last = !dan && i === steps.length - 1;
          // each step is a little wider than the one before it: a staircase that also fits a 320 px phone
          const width = count === 1 ? 100 : 78 + (22 * i) / (count - 1);
          return (
            <li key={s.kyu} className="list-none">
              <div style={{ width: `${width}%` }} className={`flex items-center gap-3 ${box(last)}`}>
                <span className={ring(last)}><b className="text-xl tabular-nums">{s.kyu}</b><span className="mt-0.5 text-xs font-bold">คิว</span></span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1"><b className="text-base text-[#17643a]">✓ สอบผ่าน</b>{last && count > 1 && <Latest />}</span>
                  <span className="block break-words text-sm leading-snug text-[#173f73]">{s.event}</span>
                  <span className="block text-sm text-[#4f6683]">{s.date ? thaiDate(s.date) : "ไม่มีวันที่ในทะเบียน"}</span>
                </span>
              </div>
            </li>
          );
        })}
        {dan && <DanStep d={dan} only={count === 1} />}
        {ups.map((u, i) => {
          const last = !now && i === ups.length - 1;
          return (
            <li key={u.level} className="list-none"><div className={`flex items-center gap-3 ${box(last)}`}>
              <span className={ring(last)}><b className="text-xl">{u.level}</b><span className="mt-0.5 text-xs font-bold">ดั้ง</span></span>
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1"><b className="text-base text-[#17643a]">✓ สอบผ่าน {u.label}</b>{last && <Latest />}</span>
                <span className="block text-sm text-[#4f6683]">{thaiDate(u.passed_on)}</span>
              </span>
            </div></li>
          );
        })}
        {now && <li className="list-none"><div className={`flex items-center gap-3 ${box(false)}`}>
          <span className={ring(false)}><b className="text-xl">{now}</b><span className="mt-0.5 text-xs font-bold">ดั้ง</span></span>
          <span className="min-w-0 flex-1 text-[#173f73]"><b className="block text-base text-[#0f3570]">ระดับปัจจุบัน {now} ดั้ง</b><span className="block text-sm">ตามทำเนียบดั้งสมาคม · ไม่มีรายละเอียดการสอบเลื่อนดั้งในประกาศ</span></span>
        </div></li>}
      </ol>
      <p className="border-t border-[#ecdcae] px-4 py-2.5 text-sm text-[#4f6683]">ข้อมูลจาก{steps.length ? "ทำเนียบคิว" : ""}{steps.length && dan ? "และ" : ""}{dan ? "ประกาศรายชื่อดั้งของ" : ""}สมาคม · แสดงเฉพาะขั้นที่มีข้อมูล · รุ่นที่ลงแข่งไม่นับเป็นการสอบผ่าน</p>
    </section>
  );
}
