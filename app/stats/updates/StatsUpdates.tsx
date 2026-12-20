"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { historyWallHref } from "@/lib/history-wall-href";
import type { StatsCoverage, StatsOutcomes, StatsUpdatesData } from "@/lib/stats-updates";
import CoverageAdmin from "./CoverageAdmin";
import FitZoom from "@/components/FitZoom";
import Outcomes from "./Outcomes";
import styles from "./StatsUpdates.module.css";
import { staffDb } from "@/app/organizer/_lib/staff";

const TZ = "Asia/Bangkok";
const card = "rounded-[20px] border-[3px] bg-white p-5";
const pill = (on: boolean, tone = "#0b3f86") => ({ borderColor: tone, background: on ? tone : "#fff", color: on ? "#fff" : tone });
const key = (s: string) => s.normalize("NFC").replace(/\s+/g, "").toLocaleLowerCase("th");
const thDate = (iso: string | null, o: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" }) =>
  iso ? new Date(iso.length === 10 ? `${iso}T00:00:00+07:00` : iso).toLocaleDateString("th-TH", { timeZone: TZ, ...o }) : "";
const thTime = (iso: string) => new Date(iso).toLocaleTimeString("th-TH", { timeZone: TZ, hour: "2-digit", minute: "2-digit" }) + " น.";
/** yyyy-mm-dd in Bangkok */
const bkkDay = (d: Date) => new Date(d.getTime() + 7 * 3600e3).toISOString().slice(0, 10);

type Period = "day" | "week" | "month";
const HEART = <svg width="24" height="24" viewBox="0 0 24 24" fill="#e0457b" aria-hidden="true"><path d="M12 21s-7.5-4.6-9.5-9.3C1.1 8.3 3.3 5 6.6 5c2 0 3.4 1.1 4.4 2.5C12 6.1 13.4 5 15.4 5c3.3 0 5.5 3.3 4.1 6.7C19.5 16.4 12 21 12 21z" /></svg>;

export default function StatsUpdates({ data, outcomes }: { data: StatsUpdatesData; outcomes: StatsOutcomes | null }) {
  const [admin, setAdmin] = useState(false);
  const [coverage, setCoverage] = useState(data.coverage);
  useEffect(() => {
    let live = true;
    const db = staffDb();
    db?.auth.getSession().then(async ({ data: s }) => {
      if (!s.session) return;
      const { data: a } = await db.rpc("gt_my_access_v1");
      if (live && a?.platform_role) setAdmin(true);
    });
    return () => { live = false; };
  }, []);
  return (
    // มือถือ: เห็นภาพรวมทั้งหน้าแบบคอมในจอเดียว (ครูเล็กเลือก 20 ธ.ค. 2569) ขยายด้วย + ได้
    <div className="mx-auto max-w-[1240px]">
    <FitZoom minWidth={840}>
    <div className={`${styles.canvas} space-y-5 font-['Prompt',sans-serif] text-[#0b2a5c]`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="m-0 min-w-0 flex-[999_1_280px] text-[17px] text-[#47607f]">ดูผลของภาพที่ส่งมา และช่วยเติมรุ่นที่ยังขาด ภาพทุกภาพต้องผ่านการตรวจก่อนเข้าสถิตินักกีฬา</p>
        <Link href="/results/submit" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-[14px] bg-[#f5c542] px-6 text-[18px] font-bold text-[#0b2a5c] no-underline">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M12 16V4M7 9l5-5 5 5M5 20h14" /></svg>ส่งผลการแข่งขัน</Link>
      </div>
      <Outcomes data={outcomes} />
      <Coverage items={coverage} admin={admin} onChanged={(c) => setCoverage((list) => list.map((x) => (x.event_id === c.event_id ? c : x)))} />
      <Thanks data={data} />
      <section className={`${card} flex flex-wrap items-center justify-between gap-4 border-[#0b3f86]`}>
        <div className="min-w-0 flex-[999_1_280px]">
          <h2 className="m-0 text-[22px] font-bold">มีผลการแข่งขันรายการอื่น? ช่วยกันเติมสถิติได้</h2>
          <p className="m-0 mt-1 text-[16px] text-[#47607f]">ส่งภาพวอลล์ลิสต์ทั้งรุ่น เมื่อนำเข้าสถิติแล้ว ชื่อของคุณจะขึ้นเป็นเครดิตขอบคุณ (เลือกไม่ออกนามได้)</p>
        </div>
        <Link href="/results/submit" className="inline-flex min-h-12 items-center justify-center rounded-[14px] bg-[#f5c542] px-6 text-[18px] font-bold text-[#0b2a5c] no-underline">ส่งผลการแข่งขัน →</Link>
      </section>
      <p className="text-center text-xs text-[#47607f]">ข้อมูล ณ {thDate(data.generated_at, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })} · อัปเดตทุก 1 นาที</p>
    </div>
    </FitZoom>
    </div>
  );
}

function covState(e: StatsCoverage): "done" | "missing" | "wait" | "has" {
  if (e.complete) return "done";
  if (e.missing.length) return "missing";
  if (e.wait.length) return "wait";
  return "has";
}

function Coverage({ items, admin, onChanged }: { items: StatsCoverage[]; admin: boolean; onChanged: (c: StatsCoverage) => void }) {
  const [tab, setTab] = useState<"all" | "done" | "open">("all");
  const [q, setQ] = useState("");
  const [more, setMore] = useState(6);
  const rows = items.map((e) => ({ e, st: covState(e) }));
  const k = key(q);
  const shown = rows.filter(({ e, st }) => (tab === "all" || (tab === "done" ? st === "done" : st !== "done"))
    && (!k || key(e.event).includes(k) || key(e.organizer ?? "").includes(k) || [...e.ok, ...e.wait, ...e.missing].some((d) => key(d).includes(k))));
  const tabs: [typeof tab, string, number, string][] = [
    ["all", "ทั้งหมด", rows.length, "#0b3f86"], ["done", "✓ ครบทุกรุ่น", rows.filter((r) => r.st === "done").length, "#17643a"], ["open", "ยังไม่ยืนยันว่าครบ", rows.filter((r) => r.st !== "done").length, "#a1251b"]];
  return (
    <section className={`${card} flex flex-col gap-3 border-[#17643a]`} aria-labelledby="cov-h">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="cov-h" className="m-0 flex items-center gap-2 text-[22px] font-bold">
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#17643a" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 11l3 3 8-8" /><path d="M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9" /></svg>
          เช็กก่อนส่ง · รุ่นที่มีผู้แจ้งข้อมูลแล้ว</h2>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="สถานะรายการ">
          {tabs.map(([t, label, n, tone]) => <button key={t} type="button" aria-pressed={tab === t} onClick={() => { setTab(t); setMore(6); }} style={pill(tab === t, tone)}
            className="min-h-11 rounded-xl border-2 px-4 text-[15px] font-semibold">{label} ({n})</button>)}
        </div>
      </div>
      <p className="m-0 rounded-xl bg-blue-50 p-3 text-[15px] text-[#47607f]">แต่ละงานอาจมีรุ่นอื่นที่เรายังไม่ทราบ รู้เฉพาะรุ่นของลูกก็ช่วยส่งได้ค่ะ</p>
      <input type="search" value={q} onChange={(e) => { setQ(e.target.value); setMore(6); }} aria-label="ค้นหารายการแข่งขัน"
        placeholder="พิมพ์ชื่อรายการที่จะส่ง เช่น Rayong / เยาวชน / Congress"
        className="min-h-12 w-full rounded-xl border-2 border-[#17643a] bg-white px-3.5 text-[17px] text-[#0b2a5c]" />
      {shown.length === 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-dashed border-[#e7b93e] bg-[#fffaf0] p-4">
          <p className="m-0 text-[16px] font-semibold">{q ? "ยังไม่มีรายการนี้ในระบบ · ส่งผลเข้ามาได้เลยค่ะ" : "ไม่มีรายการในหมวดนี้"}</p>
          {q && <Link href="/results/submit" className="inline-flex min-h-11 items-center rounded-xl bg-[#f5c542] px-4 font-bold text-[#0b2a5c] no-underline">ส่งผลรายการใหม่ →</Link>}
        </div>
      ) : (
        <div className="grid grid-cols-2 items-start gap-3">
          {shown.slice(0, more).map(({ e, st }) => {
            const tone = st === "done" ? "#7cc49a" : st === "missing" ? "#e6a3a3" : st === "wait" ? "#8fb3e6" : "#c9d4e5";
            const badge = st === "done" ? ["✓ ครบทุกรุ่น", "#17643a"] : st === "missing" ? [`ยังขาด ${e.missing.length} รุ่น`, "#a1251b"] : st === "wait" ? ["📥 ได้รับภาพ · รอตรวจ", "#0b3f86"] : [`มีผล ${e.ok.length} รุ่น`, "#47607f"];
            return (
              <article key={e.event_id} className="flex min-w-0 flex-col gap-2 rounded-2xl border-2 p-4" style={{ borderColor: tone, background: st === "done" ? "#f6fcf8" : "#fff" }}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="m-0 text-[18px] font-bold leading-snug">{e.event}</h3>
                    <p className="m-0 mt-0.5 text-[14px] text-[#47607f]">{thDate(e.date)}{e.organizer ? ` · ${e.organizer}` : ""}</p>
                  </div>
                  <span className="inline-flex min-h-8 shrink-0 items-center whitespace-nowrap rounded-full px-2.5 text-[13px] font-bold text-white" style={{ background: badge[1] }}>{badge[0]}</span>
                </div>
                <details className={styles.divisions} open={k ? true : undefined}>
                  <summary>ดูรุ่นที่มีข้อมูล ({new Set([...e.ok, ...e.wait, ...e.missing]).size})</summary>
                  <table className={`${styles.coverageTable} w-full table-fixed text-left text-sm`}><colgroup><col style={{width:"34%"}}/><col style={{width:"44%"}}/><col style={{width:"22%"}}/></colgroup><thead className="bg-blue-50"><tr><th className="p-2">รุ่นที่ทราบ</th><th className="p-2">สถานะข้อมูล</th><th className="p-2"><span className="sr-only">ส่งข้อมูล</span></th></tr></thead><tbody>
                    {([...e.ok.map(name => ({name,look:"ok" as const})), ...e.wait.filter(d=>!e.ok.includes(d)).map(name => ({name,look:"wait" as const})), ...e.missing.filter(d=>!e.ok.includes(d)&&!e.wait.includes(d)).map(name => ({name,look:"none" as const}))]).map(({name,look}) => <tr key={name} className="border-t border-blue-100"><th scope="row" className="p-2 font-semibold">{name}</th><td className="p-2">{look === "ok" ? "มีผลในระบบแล้ว" : look === "wait" ? "ได้รับภาพ · รอตรวจความครบ" : "ยังไม่มีภาพที่ใช้ได้"}</td><td className="p-2"><Link href={look === "ok" ? historyWallHref(e.event_id,name) : `/results/submit?title=${encodeURIComponent(e.event)}&unit=${encodeURIComponent(name)}`} className="inline-flex min-h-11 items-center whitespace-nowrap rounded-lg border border-blue-300 px-2 font-semibold">{look === "ok" ? "ดูผล" : "ส่งเพิ่ม"}</Link></td></tr>)}
                  </tbody></table>
                </details>
                <Link href={`/results/submit?title=${encodeURIComponent(e.event)}`} className="inline-flex min-h-11 items-center justify-center self-start rounded-xl bg-[#f5c542] px-4 text-[15px] font-bold text-[#0b2a5c] no-underline">ไม่พบรุ่นของลูก? ส่งภาพ →</Link>
                {admin && <CoverageAdmin item={e} onSaved={onChanged} />}
              </article>
            );
          })}
        </div>
      )}
      {shown.length > more && <button type="button" onClick={() => setMore((n) => n + 12)} className="min-h-11 w-full rounded-xl border-2 border-[#17643a] bg-white font-semibold text-[#17643a]">ดูเพิ่ม ({shown.length - more} รายการ)</button>}
    </section>
  );
}

function Thanks({ data }: { data: StatsUpdatesData }) {
  const [period, setPeriod] = useState<Period>("week");
  const now = new Date();
  const today = bkkDay(now);
  const dow = (new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7; // Monday = 0
  const weekStart = bkkDay(new Date(new Date(`${today}T00:00:00+07:00`).getTime() - dow * 864e5));
  const weekEnd = bkkDay(new Date(new Date(`${weekStart}T00:00:00+07:00`).getTime() + 6 * 864e5));
  const month = today.slice(0, 7);
  const inPeriod = (iso: string) => { const d = bkkDay(new Date(iso)); return period === "day" ? d === today : period === "week" ? d >= weekStart && d <= weekEnd : d.slice(0, 7) === month; };
  // ส่งล่าสุดก่อน · คนเดียวกันรวมเป็นหนึ่งการ์ด (นับจำนวนรุ่น)
  const list = useMemo(() => {
    const m = new Map<string, { name: string; at: string; divisions: number; events: Set<string> }>();
    for (const t of data.thanks) {
      if (!inPeriod(t.at)) continue;
      const k = key(t.name);
      const x = m.get(k);
      if (x) { x.divisions += t.divisions; x.events.add(t.event); if (t.at > x.at) x.at = t.at; }
      else m.set(k, { name: t.name, at: t.at, divisions: t.divisions, events: new Set([t.event]) });
    }
    return [...m.values()].sort((a, b) => b.at.localeCompare(a.at));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.thanks, period, today]);
  const note = period === "day" ? `วันนี้ · ${thDate(today, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}`
    : period === "week" ? `สัปดาห์นี้ · ${thDate(weekStart, { day: "numeric", month: "short" })} – ${thDate(weekEnd, { day: "numeric", month: "short", year: "numeric" })}`
    : `เดือนนี้ · ${thDate(`${month}-01`, { month: "long", year: "numeric" })}`;
  return (
    <section className={`${card} flex flex-col gap-3 border-[#d4a634]`} aria-labelledby="thanks-h">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="thanks-h" className="m-0 flex items-center gap-2 text-[22px] font-bold">{HEART}ขอบคุณผู้ร่วมส่งข้อมูล</h2>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="ช่วงเวลา">
          {([["day", "วันนี้"], ["week", "สัปดาห์นี้"], ["month", "เดือนนี้"]] as const).map(([p, label]) => (
            <button key={p} type="button" aria-pressed={period === p} onClick={() => setPeriod(p)} style={pill(period === p)} className="min-h-11 rounded-xl border-2 px-5 text-[15px] font-semibold">{label}</button>
          ))}
        </div>
      </div>
      <p className="m-0 text-[15px] text-[#47607f]">{note} · ส่งล่าสุดอยู่ก่อน · ไม่ประสงค์ออกนามจะแสดงเป็น “ผู้ปกครองท่านหนึ่ง”</p>
      {list.length === 0 ? <p className="m-0 rounded-xl bg-[#fff8e3] p-4 text-center text-[15px] text-[#7a540c]">ยังไม่มีผลที่นำเข้าสถิติใน{period === "day" ? "วันนี้" : period === "week" ? "สัปดาห์นี้" : "เดือนนี้"} · ลองดู “{period === "day" ? "สัปดาห์นี้" : "เดือนนี้"}”</p> : (
        <div className="grid grid-cols-3 gap-2.5">
          {list.map((t) => (
            <div key={t.name} className="min-w-0 rounded-[14px] border-2 border-[#f0d58a] bg-[#fff8e3] px-3 py-2.5">
              <p className="m-0 break-words text-[16px] font-bold">{t.name}</p>
              <p className="m-0 mt-0.5 text-[13px] text-[#7a540c]">{period === "day" ? thTime(t.at) : thDate(t.at, { day: "numeric", month: "short" })} · {t.divisions} รุ่น · {t.events.size} รายการ</p>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
