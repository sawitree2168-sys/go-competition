"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { staffDb } from "../_lib/staff";
import { divisionLabel, thaiDate } from "@/lib/division-display";

type Row = {
  registration_id: string; athlete_id: string; go_id: string; name: string; division_id: string; division: string;
  kyu_no: string | null; matches: number; required_label: string | null;
  reason: { e?: string | null; d?: string | null; t?: string | null } | null;
  target: { id: string; name: string; top: boolean } | null;
  status: "below" | "ok" | "not_found" | "ambiguous" | "off";
  exempt: { reason: string; at: string } | null;
};
type Data = { rule: "one_step" | "association" | "off"; event_date: string | null; sync: { last_ok: string | null; people: number }; rows: Row[] };

const RULE: Record<Data["rule"], string> = {
  one_step: "ได้ที่ 1–3 แล้วต้องเลื่อนขึ้น 1 รุ่น",
  association: "ระดับที่ควรแข่งในทำเนียบคิวสมาคม",
  off: "ปิดการตรวจ",
};
const eventName = (e?: string | null) => (e ?? "").replace(/\s*\([^)]*\)\s*$/, "").trim();

/**
 * ตรวจรุ่นก่อนแข่ง: เทียบรายชื่อที่ลงแข่งกับทำเนียบคิวสมาคม (อัปเดตทุกวัน) ตามกติกาของงาน
 * เห็นคนที่ลงรุ่นต่ำกว่าที่ควร พร้อมหลักฐาน → ย้ายรุ่น หรือ ยกเว้น (ใส่เหตุผล)
 */
export default function DivisionCheck({ id }: { id: string }) {
  const [data, setData] = useState<Data | null>(null);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [showAll, setShowAll] = useState(false);

  const load = useCallback(async () => {
    const { data, error } = await staffDb()!.rpc("gt_staff_division_check_v1", { p_tournament: id });
    if (error) { setErr("โหลดผลตรวจไม่สำเร็จ: " + error.message); return; }
    setErr(""); setData(data as Data);
  }, [id]);
  useEffect(() => { queueMicrotask(load); }, [load]);

  const move = async (r: Row) => {
    if (!r.target) return;
    if (!window.confirm(`ย้าย ${r.name}\nจาก ${divisionLabel(r.division)} → ${divisionLabel(r.target.name)} ?\n\nอย่าลืมแก้รุ่นในชีตสมัครด้วย`)) return;
    setBusy(r.registration_id); setMsg(""); setErr("");
    const { error } = await staffDb()!.rpc("gt_staff_division_move_v1", { p_registration: r.registration_id, p_division: r.target.id });
    setBusy("");
    if (error) { setErr(error.message.replace(/^.*?:\s*/, "")); return; }
    setMsg(`ย้าย ${r.name} ไปรุ่น ${divisionLabel(r.target.name)} แล้ว`);
    await load();
  };
  const exempt = async (r: Row, on: boolean) => {
    const reason = on ? window.prompt(`ให้ ${r.name} แข่งรุ่น ${divisionLabel(r.division)} ต่อ · เหตุผล (เช่น ผู้จัดอนุญาต / ผลรายการอื่นไม่นับ)`) : "";
    if (on && !reason) return;
    setBusy(r.registration_id); setMsg(""); setErr("");
    const { error } = await staffDb()!.rpc("gt_staff_division_exempt_v1", { p_registration: r.registration_id, p_reason: reason, p_on: on });
    setBusy("");
    if (error) { setErr(error.message.replace(/^.*?:\s*/, "")); return; }
    await load();
  };

  const rows = data?.rows ?? [];
  const below = rows.filter((r) => r.status === "below" && !r.exempt);
  const exempted = rows.filter((r) => r.status === "below" && r.exempt);
  const found = rows.filter((r) => r.status === "ok" || r.status === "below").length;
  const notFound = rows.filter((r) => r.status === "not_found" || r.status === "ambiguous");

  return (
    <section id="division-check" className="scroll-mt-4 space-y-3 rounded-2xl border-2 border-[#d6e0f0] bg-white p-4 text-black shadow-sm" aria-labelledby="division-check-h">
      <div className="flex flex-wrap items-center gap-2">
        <h2 id="division-check-h" className="mr-auto rounded-xl bg-gradient-to-r from-[#0a2a63] to-[#1452b8] px-4 py-2 text-lg font-bold text-white">ตรวจรุ่นก่อนแข่ง</h2>
        <button type="button" onClick={() => { setMsg(""); void load(); }} className="inline-flex min-h-11 items-center rounded-xl border-2 border-[#0b3f86] px-4 font-semibold text-[#0b3f86]">↻ ตรวจใหม่</button>
      </div>
      {data && (
        <p className="text-sm text-[#334]">
          กติกางานนี้: <b>{RULE[data.rule]}</b> · <Link href={`/organizer/${id}/settings`} className="underline">เปลี่ยนกติกา</Link>
          {" · "}ทำเนียบคิว {data.sync.people.toLocaleString("th-TH")} คน{data.sync.last_ok ? ` (อัปเดต ${new Date(data.sync.last_ok).toLocaleString("th-TH", { dateStyle: "medium", timeStyle: "short" })})` : " (ยังไม่ได้ดึงข้อมูล)"}
        </p>
      )}
      {data?.rule === "off" && <p className="rounded-xl bg-[#f6f8fb] p-3 text-sm">ปิดการตรวจรุ่นของงานนี้อยู่</p>}
      {data && data.rule !== "off" && (
        <>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Stat label="ควรเลื่อนรุ่น" value={below.length} tone={below.length ? "warn" : "ok"} />
            <Stat label="ยกเว้นแล้ว" value={exempted.length} />
            <Stat label="พบในทำเนียบ" value={found} />
            <Stat label="ไม่พบชื่อ" value={notFound.length} />
          </div>
          {below.length === 0 && <p className="rounded-xl bg-[#e7f6ec] p-3 text-sm font-semibold text-[#1e7b3c]">✓ ไม่พบคนที่ลงรุ่นต่ำกว่าที่ควรแข่ง</p>}
          <ul className="space-y-2">
            {[...below, ...exempted].map((r) => (
              <li key={r.registration_id} className={`rounded-xl border-2 p-3 ${r.exempt ? "border-[#c9d6ea] bg-[#f6f8fb]" : "border-[#f0b45a] bg-[#fff7e6]"}`}>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="min-w-0 basis-full sm:basis-0 sm:flex-1">
                    <b className="block break-words text-base">{r.name}</b>
                    <span className="block text-sm">ลง <b>{divisionLabel(r.division)}</b> → ควรแข่ง <b>{r.target ? divisionLabel(r.target.name) : r.required_label}</b></span>
                    <span className="block text-sm text-[#5c3b04]">หลักฐาน: {r.reason?.t}{r.reason?.e ? ` · ${eventName(r.reason.e)}` : ""}{r.reason?.d ? ` (${thaiDate(r.reason.d)})` : ""} · ทำเนียบ {r.kyu_no}</span>
                    {r.exempt && <span className="block text-sm text-[#334]">ยกเว้นแล้ว: {r.exempt.reason}</span>}
                  </span>
                  <span className="flex flex-wrap gap-2">
                    {!r.exempt && r.target && <button type="button" disabled={busy === r.registration_id} onClick={() => move(r)} className="inline-flex min-h-11 items-center rounded-xl bg-gradient-to-r from-[#0a2a63] to-[#1452b8] px-4 font-semibold text-white disabled:opacity-60">ย้ายไป {divisionLabel(r.target.name)}</button>}
                    {!r.exempt
                      ? <button type="button" disabled={busy === r.registration_id} onClick={() => exempt(r, true)} className="inline-flex min-h-11 items-center rounded-xl border-2 border-[#0b3f86] bg-white px-4 font-semibold text-[#0b3f86]">ให้แข่งรุ่นเดิม</button>
                      : <button type="button" disabled={busy === r.registration_id} onClick={() => exempt(r, false)} className="inline-flex min-h-11 items-center rounded-xl border-2 border-[#c0392b] bg-white px-4 font-semibold text-[#c0392b]">ยกเลิกการยกเว้น</button>}
                  </span>
                </div>
              </li>
            ))}
          </ul>
          {notFound.length > 0 && (
            <details open={showAll} onToggle={(e) => setShowAll((e.target as HTMLDetailsElement).open)} className="rounded-xl border border-[#d6e0f0] p-3 text-sm">
              <summary className="cursor-pointer font-semibold">ไม่พบชื่อในทำเนียบคิว ({notFound.length}) · ตรวจเองถ้าจำเป็น</summary>
              <p className="mt-1 text-[#556]">ส่วนมากเป็นนักกีฬาหน้าใหม่ หรือสะกดชื่อไม่ตรงกับทำเนียบ</p>
              {showAll && <ul className="mt-2 columns-1 gap-4 sm:columns-2">{notFound.map((r) => <li key={r.registration_id}>{r.name} · {divisionLabel(r.division)}{r.status === "ambiguous" ? " · ชื่อซ้ำในทำเนียบ" : ""}</li>)}</ul>}
            </details>
          )}
        </>
      )}
      {msg && <p role="status" className="text-sm font-semibold text-[#1e7b3c]">✓ {msg} · อย่าลืมแก้รุ่นในชีตสมัคร</p>}
      {err && <p role="alert" className="text-sm font-semibold text-[#c0392b]">{err}</p>}
      <p className="text-sm text-[#556]">ระบบแค่เตือน ผู้จัดตัดสินเอง · ย้ายรุ่นได้จนกว่าจะจับคู่จริงรอบแรก · <Link href="/kyu-check" className="underline" target="_blank">เปิดหน้าเช็ครุ่นสาธารณะ</Link></p>
    </section>
  );
}

function Stat({ label, value, tone }: { label: string; value: number; tone?: "warn" | "ok" }) {
  return (
    <div className={`rounded-xl p-3 text-center ${tone === "warn" ? "bg-[#fff3d6]" : tone === "ok" ? "bg-[#e7f6ec]" : "bg-[#f3f7fd]"}`}>
      <p className="text-sm text-[#556]">{label}</p>
      <p className="text-2xl font-extrabold tabular-nums">{value}</p>
    </div>
  );
}
