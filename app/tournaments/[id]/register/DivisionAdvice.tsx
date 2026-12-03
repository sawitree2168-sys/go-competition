"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { staffDb } from "@/app/organizer/_lib/staff";
import { divisionLabel, thaiDate } from "@/lib/division-display";

type Advice = {
  rule: "one_step" | "association" | "off";
  found?: boolean;
  required_label?: string | null;
  reason?: { e?: string | null; d?: string | null; t?: string | null } | null;
  target?: { id: string; name: string; top: boolean } | null;
  divisions?: { id: string; below: boolean }[];
};

/**
 * ตอนสมัคร: ดูทำเนียบคิวสมาคมแล้วบอกรุ่นที่ควรแข่ง (ระบบแค่เตือน ส่งใบสมัครได้ · ผู้จัดตัดสิน)
 * กติกาเลือกต่องาน: one_step = ได้ที่ 1–3 แล้วเลื่อนขึ้น 1 ขั้น · association = ระดับที่ควรแข่งในทำเนียบ
 */
export default function DivisionAdvice({ eventId, name, division, onPick }: { eventId: string; name: string; division: string; onPick: (id: string) => void }) {
  const [advice, setAdvice] = useState<Advice | null>(null);

  useEffect(() => {
    const n = name.trim();
    if (n.length < 4 || !n.includes(" ")) { queueMicrotask(() => setAdvice(null)); return; }
    let live = true;
    const t = setTimeout(async () => {
      const { data } = await staffDb()!.rpc("gt_public_division_advice_v1", { p_tournament: eventId, p_name: n });
      if (live) setAdvice((data ?? null) as Advice | null);
    }, 400);
    return () => { live = false; clearTimeout(t); };
  }, [eventId, name]);

  if (!advice?.found || !advice.target || !advice.required_label) return null;
  const below = (advice.divisions ?? []).find((d) => d.id === division)?.below ?? false;
  const r = advice.reason ?? {};
  const why = advice.rule === "one_step"
    ? <>ได้ <b>{r.t}</b>{r.e ? <> ในรายการ {r.e.replace(/\s*\([^)]*\)\s*$/, "")}</> : null}{r.d ? <> ({thaiDate(r.d)})</> : null} · กติกางานนี้: ได้ที่ 1–3 แล้วเลื่อนขึ้น 1 รุ่น</>
    : <>{r.t}</>;

  return (
    <div className={`rounded-xl border-2 p-3 text-sm ${below ? "border-[#d97706] bg-[#fff7e6] text-[#5c3b04]" : "border-[#c9d6ea] bg-[#f3f7fd] text-[#0a1f4d]"}`} role={below ? "alert" : "status"}>
      <p className="font-bold">{below ? "⚠️ รุ่นที่เลือกอาจต่ำกว่าที่ควรแข่ง" : "ℹ️ จากทำเนียบคิวสมาคม"}</p>
      <p className="mt-1">{why}</p>
      <p className="mt-1">ควรแข่งรุ่น <b>{divisionLabel(advice.target.name)}</b>{advice.target.top ? " (รุ่นสูงสุดของงานนี้)" : ""}</p>
      {below && (
        <>
          <p className="mt-1">ส่งใบสมัครรุ่นเดิมได้ แต่ผู้จัดอาจให้เลื่อนไปรุ่น {divisionLabel(advice.target.name)}</p>
          <button type="button" onClick={() => onPick(advice.target!.id)} className="mt-2 inline-flex min-h-11 items-center rounded-xl border-2 border-[#0b3f86] bg-white px-4 font-semibold text-[#0b3f86]">
            เปลี่ยนเป็นรุ่น {divisionLabel(advice.target.name)}
          </button>
        </>
      )}
      <p className="mt-2 text-[13px] opacity-80">ข้อมูลจากทำเนียบคิวสมาคม อาจยังไม่รวมผลล่าสุด · <Link href="/kyu-check" className="underline">ตรวจรุ่นที่ควรแข่ง</Link></p>
    </div>
  );
}
