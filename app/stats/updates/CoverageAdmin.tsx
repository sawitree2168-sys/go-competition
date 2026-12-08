"use client";

// เฉพาะผู้ดูแลระบบ: ตั้งผู้จัด · รุ่นที่ควรมีในรายการนี้ · ยืนยันว่า "ครบทุกรุ่น" (ผู้ปกครองจะเห็นว่าไม่ต้องส่งซ้ำ)
import { useState } from "react";
import { staffDb } from "@/app/organizer/_lib/staff";
import type { StatsCoverage } from "@/lib/stats-updates";

const k = (s: string) => s.replace(/\s+/g, " ").trim().toLowerCase().replace(/×/g, "x").replace(/–/g, "-");

export default function CoverageAdmin({ item, onSaved }: { item: StatsCoverage; onSaved: (c: StatsCoverage) => void }) {
  const [open, setOpen] = useState(false);
  const [org, setOrg] = useState(item.organizer ?? "");
  const [expected, setExpected] = useState([...item.ok, ...item.wait, ...item.missing].join(", "));
  const [complete, setComplete] = useState(item.complete);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const save = async () => {
    setBusy(true); setMsg("");
    const list = expected.split(/[,\n]/).map((x) => x.trim()).filter(Boolean);
    const { data, error } = await staffDb()!.rpc("gt_admin_photo_event_status_v1", { p_event_id: item.event_id, p_organizer: org, p_expected: list, p_complete: complete });
    setBusy(false);
    if (error || !data?.ok) { setMsg("บันทึกไม่ได้"); return; }
    const have = new Set([...item.ok, ...item.wait].map(k));
    onSaved({ ...item, organizer: org.trim() || null, complete, missing: list.filter((d) => !have.has(k(d))) });
    setMsg("บันทึกแล้ว · หน้าสาธารณะอัปเดตภายใน 1 นาที"); setOpen(false);
  };
  if (!open) return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" onClick={() => setOpen(true)} className="min-h-10 rounded-lg border-2 border-dashed border-[#0b3f86] bg-white px-3 text-[13px] font-semibold text-[#0b3f86]">⚙ แอดมิน: ผู้จัด / รุ่นที่ควรมี / ยืนยันครบ</button>
      {msg && <span role="status" className="text-[13px] font-semibold text-[#17643a]">{msg}</span>}
    </div>
  );
  return (
    <div className="space-y-2 rounded-xl border-2 border-dashed border-[#0b3f86] bg-[#f5f8fd] p-3 text-[14px]">
      <p className="m-0 font-bold">⚙ เฉพาะแอดมิน (คนทั่วไปไม่เห็นส่วนนี้)</p>
      <label className="block font-semibold">ผู้จัดแข่งขัน
        <input className="mt-1 block min-h-11 w-full rounded-lg border-2 border-[#c9d4e5] bg-white px-2" value={org} onChange={(e) => setOrg(e.target.value)} placeholder="เช่น TOP CLASS GO" /></label>
      <label className="block font-semibold">รุ่นทั้งหมดของรายการนี้ (คั่นด้วย ,)
        <textarea className="mt-1 block w-full rounded-lg border-2 border-[#c9d4e5] bg-white p-2" rows={2} value={expected} onChange={(e) => setExpected(e.target.value)} />
        <span className="block font-normal text-[#47607f]">รุ่นที่ยังไม่มีผลและยังไม่มีใครส่ง จะขึ้นเป็น ✗ ยังขาด ให้ผู้ปกครองเห็น</span></label>
      <label className="flex min-h-11 items-center gap-2 font-semibold"><input type="checkbox" className="h-5 w-5" checked={complete} onChange={(e) => setComplete(e.target.checked)} /> ✓ ยืนยันว่ารายการนี้ได้รับผลครบทุกรุ่นแล้ว</label>
      <div className="flex gap-2">
        <button type="button" disabled={busy} onClick={() => void save()} className="min-h-11 rounded-lg bg-[#0b3f86] px-4 font-bold text-white disabled:opacity-60">{busy ? "กำลังบันทึก…" : "บันทึก"}</button>
        <button type="button" onClick={() => setOpen(false)} className="min-h-11 rounded-lg border-2 border-[#c9d4e5] bg-white px-4">ยกเลิก</button>
      </div>
      {msg && <p role="alert" className="m-0 font-semibold text-[#a1251b]">{msg}</p>}
    </div>
  );
}
