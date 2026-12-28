"use client";

import { useCallback, useEffect, useState } from "react";
import { ErrorNote, staffDb, useAction } from "./staff";

/** เปิด / ปิดระบบใบเหลืองของงานนี้ (ปิดเป็นค่าเริ่มต้น). Hidden until the database part is installed. */
export default function YellowCardSwitch({ eventId }: { eventId: string }) {
  const [state, setState] = useState<{ on: boolean; cards: number } | null>(null);
  const action = useAction();
  const load = useCallback(async () => {
    const { data } = await staffDb()!.rpc("gt_staff_yellow_card_settings_v1", { p_tournament: eventId });
    if (data?.ok) setState({ on: Boolean(data.on), cards: Number(data.cards) });
  }, [eventId]);
  useEffect(() => { queueMicrotask(load); }, [load]);
  if (!state) return null;
  const toggle = async () => {
    const msg = state.on
      ? `ปิดใบเหลืองของงานนี้?${state.cards ? `\nใบที่ให้ไปแล้ว ${state.cards} ใบจะถูกซ่อน (ไม่ลบ)` : ""}`
      : "เปิดใช้ใบเหลืองกับทุกรุ่นของงานนี้?\nควรแจ้งกติกาให้นักกีฬาทราบก่อนเริ่มแข่ง";
    if (!window.confirm(msg)) return;
    if (await action.run(() => staffDb()!.rpc("gt_staff_set_yellow_cards_v1", { p_tournament: eventId, p_on: !state.on }))) await load();
  };
  return (
    <section aria-label="ใบเหลือง" className={`space-y-2 rounded-2xl border-2 p-3 ${state.on ? "border-[#b98900] bg-[#fffbe8] text-[#3d2e00]" : "border-[var(--gt-line)] bg-[var(--gt-surface)]"}`}>
      <div className="flex flex-wrap items-center gap-3">
        <p className="mr-auto font-bold">ใบเหลือง: {state.on ? `เปิดใช้อยู่ · ให้ไปแล้ว ${state.cards} ใบ` : "ปิดอยู่"}</p>
        <button type="button" role="switch" aria-checked={state.on} disabled={action.busy} onClick={() => void toggle()} className="min-h-11 rounded-xl border-2 border-[#b98900] bg-white px-4 font-bold text-[#3d2e00] disabled:opacity-60">{state.on ? "ปิดใบเหลือง" : "เปิดใช้ใบเหลือง"}</button>
      </div>
      <p className="text-sm">กรรมการกดให้ได้คนละไม่เกิน 3 ใบ สะสมทุกรอบในรุ่นเดียวกัน และแสดงข้างชื่อนักกีฬา · ระบบไม่หักคะแนนและไม่เปลี่ยนผลเอง กรรมการเป็นผู้ตัดสิน</p>
      <ErrorNote text={action.error} />
    </section>
  );
}
