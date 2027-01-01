"use client";

import { useCallback, useEffect, useState } from "react";
import { ErrorNote, staffDb, useAction } from "../../_lib/staff";
import { divisionLabel, divisionSortValue } from "@/lib/division-display";

type Row = { id: string; name: string; seats: number | null; confirmed: number; taken: number };

/** จำนวนรับแต่ละรุ่น: − / + then บันทึก, one division at a time. */
export default function SeatSettings({ id }: { id: string }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    const r = await staffDb()!.rpc("gt_staff_division_seats_v1", { p_tournament: id });
    if (r.error) return setError("โหลดจำนวนรับไม่สำเร็จ กรุณาโหลดหน้าใหม่");
    setRows(((r.data ?? []) as Row[]).sort((a, b) => divisionSortValue(a.name) - divisionSortValue(b.name)));
  }, [id]);
  useEffect(() => { queueMicrotask(load); }, [load]);
  if (error) return <ErrorNote text={error} />;
  if (!rows) return <p className="text-slate-500">กำลังโหลด…</p>;
  return (
    <div className="space-y-3">
      <ul className="list-disc space-y-1 rounded-xl bg-[#eef3fb] py-3 pl-8 pr-3">
        <li><b>เพิ่มจำนวนรับ:</b> คนที่เป็นสำรองเลื่อนขึ้นเองทันที</li>
        <li><b>ลดจำนวนรับ:</b> ลดต่ำกว่าคนที่สมัครแล้วไม่ได้</li>
      </ul>
      {rows.map((r) => <SeatRow key={`${r.id}|${r.seats}`} row={r} reload={load} />)}
    </div>
  );
}

function SeatRow({ row, reload }: { row: Row; reload: () => Promise<void> }) {
  const was = row.seats ?? 32;
  const [n, setN] = useState(String(was));
  const action = useAction();
  const v = Number(n), valid = Number.isInteger(v) && v >= 1 && v <= 2000, reserves = Math.max(0, row.taken - was);
  const step = (d: number) => setN(String(Math.min(2000, Math.max(1, (valid ? v : was) + d))));
  const save = async () => {
    const res = await action.run<{ ok: boolean; error?: string; taken?: number }>(() => staffDb()!.rpc("gt_staff_set_division_seats_v1", { p_division: row.id, p_seats: v }));
    if (!res) return;
    if (!res.data?.ok) return action.setError(res.data?.error === "BELOW_ENTRIES" ? `ลดไม่ได้ เพราะมีคนสมัครแล้ว ${res.data.taken} คน` : "จำนวนรับต้องเป็น 1–2,000 คน");
    await reload();
  };
  const btn = "grid h-12 w-12 shrink-0 place-items-center rounded-xl border-2 border-[#0b3d91] bg-white text-2xl font-bold text-[#0b3d91]";
  return (
    <section className="rounded-2xl border-2 border-[#c9d4e5] p-3" aria-label={`จำนวนรับ ${divisionLabel(row.name)}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <h3 className="text-lg font-bold">{divisionLabel(row.name)}</h3>
        <p className="text-[15px] text-slate-600">สมัครแล้ว {row.taken} คน{reserves ? <b className="text-[#b45309]"> · สำรอง {reserves}</b> : ""}</p>
      </div>
      <div className="mt-2 flex items-center gap-2">
        <button type="button" onClick={() => step(-1)} aria-label="ลด 1 คน" className={btn}>−</button>
        <input value={n} onChange={(e) => setN(e.target.value.replace(/\D/g, ""))} inputMode="numeric" aria-label="จำนวนรับ" className="h-12 w-20 min-w-0 rounded-xl border-2 border-[#c9d4e5] bg-white text-center text-xl font-bold" />
        <button type="button" onClick={() => step(1)} aria-label="เพิ่ม 1 คน" className={btn}>+</button>
        <button type="button" onClick={save} disabled={action.busy || !valid || v === row.seats} className="gt-cta-btn min-h-12 min-w-0 flex-1 px-3 disabled:opacity-50">{action.busy ? "กำลังบันทึก…" : v === row.seats ? "บันทึก" : "บันทึก"}</button>
      </div>
      {reserves > 0 && valid && v > was && <p className="mt-2 font-semibold text-[#15803d]">สำรองจะได้ที่แข่งเพิ่ม {Math.min(reserves, v - was)} คน</p>}
      <ErrorNote text={action.error} />
    </section>
  );
}
