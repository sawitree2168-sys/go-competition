"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { staffDb } from "../_lib/staff";

type Item = { id: number; keep: string; drop: string; name: string; evidence: string; matches: number; merged_at: string; undone_at: string | null; undo_reason: string | null };
const when = (s: string) => new Date(s).toLocaleString("th-TH", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Bangkok" });

/** GO IDs merged as one person. The old data is kept, so a wrong merge (siblings, twins, same name) can be split again. */
export default function IdentityMergeAdmin() {
  const [items, setItems] = useState<Item[] | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const load = useCallback(async () => {
    const { data, error } = await staffDb()!.rpc("gt_admin_identity_merges_v1");
    if (error) setMsg("โหลดรายการรวมรหัสไม่สำเร็จ กรุณาลองใหม่");
    setItems(error ? [] : (data as Item[]) ?? []);
  }, []);
  useEffect(() => { queueMicrotask(() => { void load(); }); }, [load]);
  const undo = async (it: Item) => {
    setBusy(true); setMsg("");
    const { data, error } = await staffDb()!.rpc("gt_admin_identity_merge_undo_v1", { p_id: it.id, p_reason: reason.trim() });
    setBusy(false);
    if (error || !data?.ok) { setMsg("แยกกลับไม่สำเร็จ ข้อมูลยังไม่เปลี่ยน กรุณาลองใหม่"); return; }
    setOpen(null); setReason("");
    setMsg(`แยก ${it.name} กลับเป็น 2 รหัสแล้ว: ${it.keep} และ ${it.drop}`);
    await load();
  };
  return (
    <section id="identity-merges" className="gt-card scroll-mt-24 space-y-3 p-4" aria-labelledby="identity-merges-h">
      <h2 id="identity-merges-h" className="font-bold">รหัส GO ที่รวมเป็นคนเดียวกัน</h2>
      <p className="text-sm text-[var(--gt-muted)]">เก็บประวัติเดิมก่อนรวมไว้ทั้งหมด · ถ้ามีคนแย้งว่าเป็นคนละคน กด “แยกกลับ” ได้ทีละคน · ผลแข่งที่เพิ่มหลังรวมจะอยู่กับรหัสที่ใช้ต่อ</p>
      {items === null ? <p className="text-[var(--gt-muted)]">กำลังโหลด…</p> : items.length === 0 ? <p className="text-[var(--gt-muted)]">ยังไม่มีการรวมรหัส</p> : (
        <ul className="space-y-2">
          {items.map((it) => (
            <li key={it.id} className="space-y-1 rounded-xl border-2 border-[var(--gt-line)] p-3">
              <p className="font-bold">{it.name}</p>
              <p className="text-sm">ใช้ต่อ: <Link className="font-semibold underline" href={`/athletes/history/${it.keep}`}>{it.keep}</Link> · รหัสเดิมที่รวมเข้ามา: {it.drop} · {it.matches} กระดาน</p>
              <p className="break-words text-sm text-[var(--gt-muted)]">เหตุผล: {it.evidence}</p>
              <p className="text-xs text-[var(--gt-muted)]">รวมเมื่อ {when(it.merged_at)}</p>
              {it.undone_at ? <p className="text-sm font-semibold">แยกกลับแล้ว {when(it.undone_at)}{it.undo_reason ? ` · ${it.undo_reason}` : ""}</p>
                : open === it.id ? (
                  <div className="space-y-2 pt-1">
                    <label className="block text-sm font-semibold">เหตุผลที่แยกกลับ (อย่างน้อย 5 ตัวอักษร)
                      <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="เช่น เป็นพี่น้องกัน คนละคน" className="mt-1 min-h-12 w-full rounded-xl border border-[var(--gt-line)] bg-[var(--gt-surface-2)] px-3 text-base font-normal" />
                    </label>
                    <div className="flex flex-wrap gap-2">
                      <button type="button" disabled={busy || reason.trim().length < 5} onClick={() => void undo(it)} className="min-h-11 rounded-xl border border-red-400 px-4 font-semibold text-red-700 disabled:opacity-50">{busy ? "กำลังแยก…" : "ยืนยันแยกกลับ"}</button>
                      <button type="button" disabled={busy} onClick={() => { setOpen(null); setReason(""); }} className="gt-outline-btn min-h-11 px-4">ไม่แยก</button>
                    </div>
                  </div>
                ) : <button type="button" onClick={() => { setOpen(it.id); setReason(""); }} className="gt-outline-btn min-h-11 px-4 text-sm font-semibold">แยกกลับ</button>}
            </li>
          ))}
        </ul>
      )}
      {msg && <p role="status" className="rounded-xl bg-[var(--gt-cta-soft)] p-3 text-sm">{msg}</p>}
    </section>
  );
}
