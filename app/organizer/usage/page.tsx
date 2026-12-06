"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import Gate from "../_lib/Gate";
import { OrganizerArea } from "../_lib/lock";
import { staffDb } from "../_lib/staff";

// สถิติการใช้งาน (owner request, 6 Dec 2026): how often each feature is used, counted per use (one person viewing
// stats three times = 3), plus which athletes have / haven't downloaded their certificate for an event.

type Usage = {
  from: string;
  features: { feature: string; n: number }[];
  days: { day: string; n: number }[];
  events: { id: string; title: string }[];
  cert: null | {
    event: string; title: string;
    groups: { grp: "award" | "participation"; total: number; downloaded: number; times: number }[];
    missing: { name: string; division: string; pool: string | null; grp: "award" | "participation" }[];
  };
};

const LABEL: Record<string, string> = {
  cert_download: "📜 ดาวน์โหลดใบประกาศ",
  report_download: "⬇ ดาวน์โหลดผลแข่ง / วอลล์ลิสต์ (PNG·PDF)",
  receipt_download: "🧾 ดาวน์โหลดใบรับเงิน",
  view_athlete_profile: "👤 ดูโปรไฟล์ / สถิตินักกีฬา",
  view_news: "📰 ข่าวสาร",
  view_results: "🏆 ผลการแข่งขัน",
  view_wall_history: "📋 วอลล์ลิสต์ย้อนหลัง",
  view_live_results: "⏱ ผลแข่งสด / ตารางอันดับ",
  view_tournaments: "🗓 รายการแข่งขัน",
  view_directory: "🎖 ทำเนียบนักกีฬา",
  view_stats: "📊 อันดับและสถิติ",
  view_head_to_head: "⚔ สถิติการพบกัน",
  view_go_fan: "⭐ GO FAN",
  view_institution: "🏫 หน้าสถาบัน",
  view_payout_docs: "💰 เอกสารการรับเงิน",
  view_prizes: "🏅 รางวัลและบัญชีรับเงิน",
  view_account: "🔐 บัญชีของฉัน",
  view_login: "🔑 หน้าเข้าสู่ระบบ",
  view_home: "🏠 หน้าแรก",
  view_other: "หน้าอื่นๆ",
};
const PERIODS = [{ d: 1, label: "วันนี้" }, { d: 7, label: "7 วัน" }, { d: 30, label: "30 วัน" }];
const dayText = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString("th-TH", { day: "numeric", month: "short" });

export default function UsagePage() {
  return <Gate><OrganizerArea><UsageBoard /></OrganizerArea></Gate>;
}

function UsageBoard() {
  const [days, setDays] = useState(7);
  const [event, setEvent] = useState<string | null>(null);
  const [data, setData] = useState<Usage | null>(null);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    const r = await staffDb()?.rpc("gt_staff_usage_v1", { p_days: days, p_event: event });
    if (!r || r.error) { setError("โหลดสถิติไม่สำเร็จ กรุณาลองใหม่"); return; }
    setError(""); setData(r.data as Usage);
  }, [days, event]);
  useEffect(() => { queueMicrotask(() => void load()); }, [load]);

  const total = data?.features.reduce((s, f) => s + f.n, 0) ?? 0;
  const top = Math.max(1, ...(data?.features.map((f) => f.n) ?? [1]));
  const dayTop = Math.max(1, ...(data?.days.map((d) => d.n) ?? [1]));
  const award = data?.cert?.groups.find((g) => g.grp === "award");
  const part = data?.cert?.groups.find((g) => g.grp === "participation");

  return (
    <div className="mx-auto max-w-3xl space-y-5 px-3 py-4">
      <div>
        <Link href="/organizer" className="text-sm text-[var(--gt-muted)] underline-offset-2 hover:underline">← รายการแข่งขัน</Link>
        <h1 className="mt-1 text-xl font-bold">📈 สถิติการใช้งานเว็บไซต์</h1>
        <p className="text-sm text-[var(--gt-muted)]">นับทุกครั้งที่มีคนเปิดหน้าหรือกดดาวน์โหลด (คนเดียวดูซ้ำ 3 ครั้ง = 3 ครั้ง) · เริ่มนับตั้งแต่ 6 ธ.ค. 2569 · ไม่นับหน้าผู้จัดและกรรมการ</p>
      </div>

      <div className="flex flex-wrap gap-2" role="group" aria-label="ช่วงเวลา">
        {PERIODS.map((p) => (
          <button key={p.d} type="button" aria-pressed={days === p.d} onClick={() => setDays(p.d)}
            className={`min-h-11 rounded-xl border-2 px-4 font-bold ${days === p.d ? "border-[#0b53ad] bg-[#0b53ad] text-white" : "border-[#94b2d7] bg-white text-[#12335e]"}`}>{p.label}</button>
        ))}
        <button type="button" onClick={() => void load()} className="min-h-11 rounded-xl border-2 border-[#94b2d7] bg-white px-4 font-bold text-[#12335e]">↻ อัปเดต</button>
      </div>
      {error && <p role="alert" className="rounded-xl border-2 border-[#e6a3a3] bg-[#fff1f1] p-3 text-[#7d1d15]">{error}</p>}
      {!data && !error && <p className="py-10 text-center text-[var(--gt-muted)]">กำลังโหลด…</p>}

      {data && <>
        <section className="rounded-2xl border-[3px] border-[#bcd1eb] bg-white p-4 text-[#12335e]">
          <h2 className="text-lg font-bold">การใช้งานแต่ละฟังก์ชัน · รวม {total.toLocaleString("th-TH")} ครั้ง</h2>
          {!data.features.length && <p className="mt-2 text-sm text-[#4c6283]">ยังไม่มีข้อมูลในช่วงนี้</p>}
          <ul className="mt-3 space-y-2">
            {data.features.map((f) => (
              <li key={f.feature}>
                <div className="flex justify-between gap-2 text-sm"><span className="font-semibold">{LABEL[f.feature] ?? f.feature}</span><b>{f.n.toLocaleString("th-TH")} ครั้ง</b></div>
                <div className="mt-1 h-2.5 rounded-full bg-[#e3ebf6]"><div className="h-2.5 rounded-full bg-[#0b53ad]" style={{ width: `${(f.n / top) * 100}%` }} /></div>
              </li>
            ))}
          </ul>
        </section>

        {data.days.length > 1 && <section className="rounded-2xl border-[3px] border-[#bcd1eb] bg-white p-4 text-[#12335e]">
          <h2 className="text-lg font-bold">รายวัน</h2>
          <div className="mt-3 flex h-40 items-end gap-1.5" role="img" aria-label="จำนวนครั้งรายวัน">
            {data.days.map((d) => (
              <div key={d.day} className="flex min-w-0 flex-1 flex-col items-center gap-1">
                <span className="text-[11px] font-bold">{d.n}</span>
                <div className="w-full rounded-t-md bg-[#e3b23c]" style={{ height: `${Math.max(4, (d.n / dayTop) * 110)}px` }} />
                <span className="truncate text-[10px] text-[#4c6283]">{dayText(d.day)}</span>
              </div>
            ))}
          </div>
        </section>}

        <section className="rounded-2xl border-[3px] border-[#e3b23c] bg-[#fffaf0] p-4 text-[#12335e]">
          <h2 className="text-lg font-bold">📜 ใบประกาศ: ใครโหลดแล้วบ้าง</h2>
          {data.events.length > 1 && <label className="mt-2 block text-sm font-semibold">รายการแข่งขัน
            <select className="mt-1 min-h-11 w-full rounded-xl border-2 border-[#bcd1eb] bg-white px-3" value={data.cert?.event ?? ""} onChange={(e) => setEvent(e.target.value || null)}>
              {data.events.map((e) => <option key={e.id} value={e.id}>{e.title}</option>)}
            </select></label>}
          {!data.cert ? <p className="mt-2 text-sm">ยังไม่มีรายการที่เปิดให้ดาวน์โหลดใบประกาศ</p> : <>
            <p className="mt-1 text-sm text-[#4c6283]">{data.cert.title} · นับทั้งช่วงที่เปิดให้โหลด (ไม่ขึ้นกับช่วงเวลาด้านบน)</p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {[{ g: award, label: "ใบได้รับรางวัล" }, { g: part, label: "ใบเข้าร่วม" }].map(({ g, label }) => (
                <div key={label} className="rounded-xl border-2 border-[#bcd1eb] bg-white p-3 text-center">
                  <p className="text-sm font-semibold">{label}</p>
                  <p className="text-2xl font-bold">{g?.downloaded ?? 0}<span className="text-base font-semibold text-[#4c6283]"> / {g?.total ?? 0} คน</span></p>
                  <p className="text-xs text-[#4c6283]">โหลดรวม {g?.times ?? 0} ครั้ง</p>
                </div>
              ))}
            </div>
            <details className="mt-3 rounded-xl border-2 border-[#bcd1eb] bg-white p-3">
              <summary className="min-h-11 cursor-pointer font-bold">ยังไม่ได้โหลด {data.cert.missing.length} คน (แตะเพื่อดูรายชื่อ)</summary>
              <ul className="mt-2 max-h-96 space-y-1 overflow-y-auto text-sm">
                {data.cert.missing.map((m, i) => (
                  <li key={`${m.name}-${i}`} className="flex justify-between gap-2 border-b border-[#e3ebf6] py-1">
                    <span>{m.name}</span>
                    <span className="shrink-0 text-[#4c6283]">{m.division}{m.pool ? ` สาย ${m.pool}` : ""} · {m.grp === "award" ? "🏅 รางวัล" : "เข้าร่วม"}</span>
                  </li>
                ))}
              </ul>
            </details>
          </>}
        </section>
      </>}
    </div>
  );
}
