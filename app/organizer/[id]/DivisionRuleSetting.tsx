"use client";

import { useState } from "react";
import { ErrorNote, staffDb, useAction } from "../_lib/staff";

type Rule = "one_step" | "association" | "off";
const RULES: { k: Rule; title: string; desc: string }[] = [
  { k: "one_step", title: "ได้ที่ 1–3 แล้วต้องเลื่อนขึ้น 1 รุ่น", desc: "เช่น ได้ที่ 1 รุ่น 7–8 คิว → รายการต่อไปแข่ง 5–6 คิว · นับเฉพาะผลก่อนวันแข่งงานนี้" },
  { k: "association", title: "ใช้ “ระดับที่ควรแข่ง” ในทำเนียบคิวสมาคม", desc: "ตามคอลัมน์ระดับที่ควรแข่งในชีทสมาคม (รวมผลสอบวัดระดับ)" },
  { k: "off", title: "ไม่ตรวจรุ่น", desc: "ไม่เตือนตอนสมัคร และไม่แสดงในหน้าตรวจรุ่นก่อนแข่ง" },
];

/** กติกาตรวจรุ่นของงาน (gt_tournaments.division_check_rule) · ระบบแค่เตือน ผู้จัดตัดสิน */
export default function DivisionRuleSetting({ id, rule, onSaved }: { id: string; rule: string | null; onSaved: () => Promise<void> | void }) {
  const current: Rule = rule === "one_step" || rule === "off" ? rule : "association";
  const [value, setValue] = useState<Rule>(current);
  const action = useAction();
  const save = async () => {
    const res = await action.run(() => staffDb()!.rpc("gt_staff_set_division_check_rule_v1", { p_tournament: id, p_rule: value }));
    if (res) await onSaved();
  };
  return (
    <fieldset className="gt-card space-y-2 p-4 text-sm">
      <legend className="sr-only">กติกาตรวจรุ่น</legend>
      <p className="font-semibold">กติกาตรวจรุ่นที่ควรแข่ง (เตือนตอนสมัคร + หน้าตรวจรุ่นก่อนแข่ง)</p>
      {RULES.map((r) => (
        <label key={r.k} className="flex min-h-11 cursor-pointer items-start gap-2 rounded-xl border border-[var(--gt-line)] px-3 py-2">
          <input type="radio" name={`div-rule-${id}`} value={r.k} checked={value === r.k} onChange={() => setValue(r.k)} className="mt-1 h-5 w-5" />
          <span><span className="block font-semibold">{r.title}</span><span className="block">{r.desc}</span></span>
        </label>
      ))}
      <ErrorNote text={action.error} />
      {value !== current && <button type="button" onClick={save} disabled={action.busy} className="gt-cta-btn min-h-11 px-5 font-semibold">{action.busy ? "กำลังบันทึก…" : "บันทึกกติกา"}</button>}
      <p className="text-[var(--gt-muted)]">ระบบแค่เตือน ผู้ปกครองยังส่งใบสมัครได้ · ผู้จัดตัดสินที่หน้า “จับคู่ / ลงผล” → ตรวจรุ่นก่อนแข่ง</p>
    </fieldset>
  );
}
