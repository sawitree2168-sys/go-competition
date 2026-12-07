// ผลงานจากทำเนียบคิวสมาคม (อันดับ/รางวัลรายงาน ไม่มีผลรายเกม) — แสดงในโปรไฟล์นักกีฬาที่ยังไม่มีผลรายเกมของรุ่นคิว
import { thaiDate } from "@/lib/division-display";

export type KyuPlacing = { d: string | null; e: string; p: number | null; s?: number | null; t: string };
export type KyuPlacingsData = { kyu_no: string; kyu_level: string | null; updated: string | null; results: KyuPlacing[] } | null;

const MEDAL: Record<number, string> = {
  1: "border-[#e3b23c] bg-[#fff3d1] text-[#7a540c]",
  2: "border-[#b9c2cf] bg-[#f3f5f8] text-[#4a5566]",
  3: "border-[#cd8a52] bg-[#fbe9da] text-[#6b3a12]",
};
/** "CP ALL CUP 2026(11/7/69)" → "CP ALL CUP 2026" */
const eventName = (e: string) => e.replace(/\s*\(\s*\d{1,2}\/\d{1,2}\/\d{2,4}\s*\)\s*$/, "").trim();

export default function KyuPlacings({ data }: { data: KyuPlacingsData }) {
  const list = data?.results ?? [];
  if (!data || !list.length) return null;
  const row = (r: KyuPlacing, k: number) => (
    <li key={`${r.d}-${r.e}-${k}`} className="flex items-start gap-3 rounded-xl border-2 border-[#d5e2f3] bg-white p-3">
      <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-full border-2 text-center text-sm font-bold leading-tight ${MEDAL[r.p ?? 0] ?? "border-[#c6d3e6] bg-[#f3f6fb] text-[#0b3f86]"}`}>
        {r.p ? <>ที่<br />{r.p}</> : "🏅"}
      </span>
      <span className="min-w-0 flex-1">
        <b className="block text-[15px] text-[#0a1f4d] sm:text-base">{r.t}</b>
        <span className="block break-words text-sm text-[#334]">{eventName(r.e)}</span>
        {r.d && <span className="block text-xs text-[#5b6f88]">{thaiDate(r.d)}</span>}
      </span>
    </li>
  );
  return (
    <section className="mt-4 rounded-2xl border-[2.5px] border-[#2f6fc4] bg-white p-3.5 shadow-[0_3px_0_#c7d9f2]" aria-label="ผลงานจากทำเนียบคิวสมาคม">
      <h2 className="text-[17px] font-bold text-[#0f3570]">🏅 ผลงานจากทำเนียบคิวสมาคม ({list.length})</h2>
      <p className="mb-3 text-xs text-[#5b6f88]">เลขทะเบียนคิว {data.kyu_no}{data.kyu_level ? ` · ระดับ ${data.kyu_level}${/^\d+$/.test(data.kyu_level) ? " คิว" : ""}` : ""} · อันดับ/รางวัลที่สมาคมบันทึก (ไม่มีผลรายเกม จึงไม่นับในสถิติชนะ–แพ้)</p>
      <ul className="grid gap-2 sm:grid-cols-2">{list.slice(0, 8).map(row)}</ul>
      {list.length > 8 && (
        <details className="mt-2">
          <summary className="cursor-pointer text-sm font-semibold text-[#0b4f9e]">ดูทั้งหมด ({list.length - 8} รายการ)</summary>
          <ul className="mt-2 grid gap-2 sm:grid-cols-2">{list.slice(8).map((r, k) => row(r, k + 8))}</ul>
        </details>
      )}
    </section>
  );
}
