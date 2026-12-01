"use client";

import { useEffect, useState } from "react";
import { divisionLabel, divisionSortValue } from "@/lib/division-display";
import { ErrorNote, staffDb, useAction } from "../staff";
import { nameOf, type DivisionData } from "./types";

type Reg = DivisionData["regs"][number];

/**
 * แก้ไขหน้างาน (ครูเล็ก 1 Dec 2026: "สมัครมาผิดรุ่น" / ถอนตัว — staff do it, children cannot send requests).
 * ย้ายรุ่น: only while the player has no game or bye in this division. ถอนตัว: points stay, no more pairings.
 */
export default function OnsiteEdit({ data, reg, played, reload }: { data: DivisionData; reg: Reg; played: boolean; reload: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [divisions, setDivisions] = useState<{ id: string; name: string }[]>([]);
  const [target, setTarget] = useState("");
  const [note, setNote] = useState("");
  const action = useAction();
  const name = nameOf(reg);

  useEffect(() => {
    if (!open || divisions.length) return;
    void staffDb()?.from("gt_divisions").select("id,name").eq("tournament_id", data.division.tournament_id).then(({ data: rows }) => {
      const list = ((rows ?? []) as { id: string; name: string }[]).filter((d) => d.id !== data.division.id)
        .sort((a, b) => divisionSortValue(a.name) - divisionSortValue(b.name));
      setDivisions(list);
    });
  }, [open, divisions.length, data.division.id, data.division.tournament_id]);

  const move = async () => {
    const to = divisions.find((d) => d.id === target);
    if (!to || !window.confirm(`ย้าย ${name}\nจาก ${divisionLabel(data.division.name)} → ${divisionLabel(to.name)}?`)) return;
    const res = await action.run<{ ok: boolean; target_started?: boolean; target_has_pools?: boolean }>(() =>
      staffDb()!.rpc("gt_staff_move_registration_v1", { p_division: data.division.id, p_athlete: reg.athlete_id, p_new_division: to.id }));
    if (!res) return;
    const warn = [res.data?.target_started ? `${divisionLabel(to.name)} เริ่มแข่งแล้ว — ${name} จะเริ่มรอบถัดไปด้วย 0 แต้ม` : "",
      res.data?.target_has_pools ? `${divisionLabel(to.name)} แบ่งสายไว้แล้ว — กดสุ่มสายใหม่ก่อนจับคู่` : ""].filter(Boolean).join(" · ");
    window.alert(`ย้าย ${name} ไป ${divisionLabel(to.name)} แล้ว${warn ? `\n⚠ ${warn}` : ""}`);
    await reload();
  };
  const withdraw = async () => {
    if (!window.confirm(`ถอนตัว ${name}?\nแต้มที่ได้แล้วยังอยู่ · ไม่จับคู่อีกตั้งแต่รอบถัดไป · คืนชื่อได้`)) return;
    const res = await action.run(() => staffDb()!.rpc("gt_staff_set_withdrawn_v1", { p_division: data.division.id, p_athlete: reg.athlete_id, p_withdrawn: true }));
    if (!res) return;
    setNote(`ถอนตัว ${name} แล้ว ถ้าจับคู่รอบนี้ไปแล้ว ให้กด “คู่ชนะบาย” ที่โต๊ะของ ${name}`);
    await reload();
  };

  return (
    <>
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-label={`แก้ไขหน้างาน ${name}`}
        className="ml-auto grid h-9 w-9 shrink-0 place-items-center rounded-full border border-[var(--gt-line)] text-sm">✏️</button>
      {open && (
        <div className="basis-full space-y-2 rounded-xl border-2 border-[var(--gt-gold)] bg-[var(--gt-gold-soft)] p-3">
          <p className="font-semibold">แก้ไขหน้างาน · {name}</p>
          {played ? (
            <p className="text-xs text-[var(--gt-muted)]">แข่งในรุ่นนี้ไปแล้ว จึงย้ายรุ่นไม่ได้ (ถอนตัวได้)</p>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <label className="text-sm">ย้ายไป
                <select value={target} onChange={(e) => setTarget(e.target.value)} className="ml-2 min-h-11 rounded-lg border border-[var(--gt-line)] bg-white px-2">
                  <option value="">เลือกรุ่นที่ถูกต้อง</option>
                  {divisions.map((d) => <option key={d.id} value={d.id}>{divisionLabel(d.name)}</option>)}
                </select>
              </label>
              <button type="button" onClick={() => void move()} disabled={!target || action.busy} className="gt-gold-btn min-h-11 px-4 text-sm disabled:opacity-50">ย้ายรุ่น</button>
            </div>
          )}
          <button type="button" onClick={() => void withdraw()} disabled={action.busy} className="min-h-11 rounded-xl border-2 border-[var(--gt-bad)] bg-white px-4 text-sm font-semibold text-[var(--gt-bad)] disabled:opacity-50">ถอนตัว</button>
          {note && <p role="status" className="text-sm font-semibold">{note}</p>}
          <ErrorNote text={action.error} />
        </div>
      )}
    </>
  );
}
