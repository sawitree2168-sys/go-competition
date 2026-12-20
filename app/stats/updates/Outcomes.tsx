"use client";

// ผลของภาพที่ผู้ปกครอง/คุณครูส่งมา: ที่ยังไม่ตรวจอยู่กล่อง "กำลังตรวจ" · ตรวจแล้วทั้งใช้ได้และใช้ไม่ได้ รวมในตารางเดียว จัดตามงาน
import Link from "next/link";
import { useState } from "react";
import { historyWallHref } from "@/lib/history-wall-href";
import { buddhistYear, type StatsOutcome, type StatsOutcomes } from "@/lib/stats-updates";
import css from "./StatsUpdates.module.css";

const REASON = {
  award: "เป็นภาพรางวัลหรือใบประกาศ ต้องใช้ภาพตารางผลทั้งรุ่น",
  partial: "ตารางเห็นไม่ครบทุกคนหรือทุกรอบ",
  nowall: "ยังไม่มีตารางผลที่เห็นครบทั้งรุ่น",
};
const PAGE = 10;
const key = (s: string) => s.normalize("NFC").replace(/\s+/g, "").replace(/×/g, "x").replace(/–/g, "-").toLocaleLowerCase("th");
const day = (d: string) => new Date(`${d}T00:00:00+07:00`).toLocaleDateString("th-TH", { timeZone: "Asia/Bangkok", day: "numeric", month: "short", year: "numeric" });
const good = (r: StatsOutcome) => r.outcome === "imported" || r.outcome === "have";
const divisionName = (r: StatsOutcome) => (r.division ?? "ไม่ได้ระบุรุ่น").replace(/^กระดาน\s*/, "").replace(/(\d)\s*[xX×]\s*(\d)/, "$1×$2");
const wallHref = (r: StatsOutcome) => (r.event_id ? historyWallHref(r.event_id, r.division) : `/tournaments/${r.tournament_id}/competition?tab=standings`);

type Group = { id: string; event: string; date: string | null; rows: StatsOutcome[] };
/** รวมรุ่นของงานเดียวกัน โดยงานที่อัปเดตล่าสุดอยู่บน */
function byEvent(rows: StatsOutcome[]): Group[] {
  const m = new Map<string, Group>();
  for (const r of rows) {
    const id = r.event_id ?? r.tournament_id ?? key(r.event);
    const g = m.get(id) ?? { id, event: r.event, date: null, rows: [] };
    g.date ??= r.date; g.rows.push(r); m.set(id, g);
  }
  for (const g of m.values()) g.rows.sort((a, b) => Number(good(b)) - Number(good(a)) || divisionName(a).localeCompare(divisionName(b), "th", { numeric: true }));
  return [...m.values()];
}

export default function Outcomes({ data }: { data: StatsOutcomes | null }) {
  const [tab, setTab] = useState<"all" | "good" | "bad">("all");
  const [year, setYear] = useState("");
  const [q, setQ] = useState("");
  const [more, setMore] = useState(PAGE);
  const rows = data?.rows ?? [];
  const waiting = rows.filter((r) => r.outcome === "waiting");
  const done = rows.filter((r) => r.outcome !== "waiting");
  const years = [...new Set(done.map((r) => r.date?.slice(0, 4)).filter(Boolean) as string[])].sort().reverse();
  const k = key(q);
  const athlete = (r: StatsOutcome) => (k.length > 1 ? r.athletes?.find((a) => key(a).includes(k)) : undefined);
  const shown = byEvent(done.filter((r) => (tab === "all" || good(r) === (tab === "good")) && (!year || r.date?.startsWith(year))
    && (!k || key(r.event).includes(k) || key(r.division ?? "").includes(k) || r.credits.some((c) => key(c).includes(k)) || athlete(r))));
  const ok = done.filter(good).length;

  if (!data) return <section className="rounded-[20px] border-[3px] border-[#0b3f86] bg-white p-5 text-center text-[16px]">ยังโหลดผลการตรวจไม่ได้ กรุณาเปิดหน้านี้ใหม่อีกครั้งค่ะ</section>;
  return (
    <section className="flex flex-col gap-3 rounded-[20px] border-[3px] border-[#0b3f86] bg-white p-3.5 sm:p-5" aria-labelledby="out-h">
      <h2 id="out-h" className="m-0 text-[18px] font-bold sm:text-[22px]">ผลการตรวจภาพที่ส่งเข้ามา</h2>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="ผลการตรวจ">
        {([["all", "ทั้งหมด", done.length, "#0b3f86"], ["good", "✓ สำเร็จ", ok, "#17643a"], ["bad", "✕ ใช้ไม่ได้", done.length - ok, "#a1251b"]] as const).map(([t, label, n, tone]) => (
          <button key={t} type="button" aria-pressed={tab === t} onClick={() => { setTab(t); setMore(PAGE); }}
            style={{ borderColor: tone, background: tab === t ? tone : "#fff", color: tab === t ? "#fff" : tone }}
            className="min-h-11 rounded-xl border-2 px-3 text-[14px] font-semibold sm:px-4 sm:text-[15px]">{label} {n}</button>))}
      </div>
      <div className="flex gap-2">
        <input type="search" value={q} onChange={(e) => { setQ(e.target.value); setMore(PAGE); }} aria-label="ค้นหาผลการตรวจ" placeholder="ค้นหาชื่องาน รุ่น หรือนักกีฬา"
          className="min-h-12 min-w-0 flex-1 rounded-xl border-2 border-[#0b3f86] bg-white px-3.5 text-[16px] text-[#0b2a5c]" />
        {years.length > 1 && <select value={year} onChange={(e) => setYear(e.target.value)} aria-label="ปี" className="min-h-12 rounded-xl border-2 border-[#c9d4e5] bg-white px-2 text-[16px] text-[#0b2a5c]">
          <option value="">ทุกปี</option>{years.map((y) => <option key={y} value={y}>{buddhistYear(Number(y))}</option>)}</select>}
      </div>

      {shown.length === 0 ? <p className="m-0 rounded-xl bg-[#f5f8fd] p-5 text-center text-[16px] text-[#47607f]">{done.length ? "ไม่พบรายการที่ตรงกับคำค้น" : "ยังไม่มีภาพที่ตรวจเสร็จค่ะ"}</p> : (
        <div className={css.table}>
          <div className={css.head} aria-hidden="true"><span>รายการแข่งขัน</span><div className={css.headRow}><span>รุ่น</span><span>ผล</span><span>รายละเอียด</span><span>ดู / ส่งใหม่</span></div></div>
          {shown.slice(0, more).map((g) => (
            <article key={g.id} className={css.event}>
              <div className={css.name}><b>{g.event}</b>{g.date && <small>{day(g.date)}</small>}</div>
              <div>
                {g.rows.map((r) => {
                  const hit = athlete(r);
                  return (
                    <div key={r.division ?? ""} className={css.row}>
                      <span className={css.division}>{divisionName(r)}</span>
                      <span className={`${css.chip} ${good(r) ? css.ok : css.bad}`}>{good(r) ? "✓ สำเร็จ" : "✕ ใช้ไม่ได้"}</span>
                      <span className={css.note}>
                        {good(r) ? <>{r.people} คน · {r.games} เกม{r.credits.length > 0 ? <> <em>♥ {r.credits.join(", ")}</em></> : " · มีผลในระบบแล้ว ไม่ต้องส่งเพิ่ม"}</> : REASON[r.reason ?? "nowall"]}
                        {hit && <><br /><em>พบ {hit}</em></>}
                      </span>
                      {good(r) ? <Link href={wallHref(r)} className={`${css.act} ${css.view}`}>ดูผล</Link>
                        : <Link href={`/results/submit?title=${encodeURIComponent(g.event)}&unit=${encodeURIComponent(r.division ?? "")}`} className={`${css.act} ${css.again}`}>ส่งภาพใหม่</Link>}
                    </div>);
                })}
              </div>
            </article>))}
        </div>)}
      {shown.length > more && <button type="button" onClick={() => setMore((n) => n + 12)} className="min-h-11 w-full rounded-xl border-2 border-[#0b3f86] bg-white font-semibold text-[#0b3f86]">ดูเพิ่ม ({shown.length - more} งาน)</button>}
      {data.unmatched > 0 && tab !== "good" && !k && <p className="m-0 text-[14px] leading-relaxed text-[#47607f]">อีก {data.unmatched} ชุดใช้ไม่ได้ เพราะไม่มีตารางผลและไม่ทราบว่าเป็นงานใด หากเป็นของท่าน ส่งภาพตารางผลพร้อมชื่องานมาใหม่ได้ค่ะ</p>}

      {waiting.length > 0 && (
        <div className={css.waiting}>
          <h3>⏳ กำลังตรวจ {waiting.length} รุ่น · ไม่ต้องส่งซ้ำ</h3>
          <ul>{byEvent(waiting).map((g) => <li key={g.id}><span>{g.event}</span><b>{g.rows.map(divisionName).join(", ")}</b></li>)}</ul>
        </div>)}
    </section>
  );
}
