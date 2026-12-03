"use client";

import { useCallback, useEffect, useState } from "react";
import { staffDb } from "@/app/organizer/_lib/staff";

type Frozen = { title: string; division: string; name: string };
type Info = { ok: boolean; name?: string; frozen?: Frozen[]; changes_24h?: number };

const MAX_PER_DAY = 3;

/**
 * นักกีฬาแก้ชื่อ–นามสกุลของตัวเอง (ใช้บนโปรไฟล์และใบประกาศ) · ระบบเก็บชื่อเดิมทุกครั้ง ผู้จัดย้อนกลับได้
 * ใบประกาศของรุ่นที่ผู้จัดยืนยันผลแล้ว ใช้ชื่อ ณ ตอนยืนยัน
 */
export default function NameEditor({ onSaved }: { onSaved: (name: string) => void }) {
  const [info, setInfo] = useState<Info | null>(null);
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState("");

  const load = useCallback(async () => {
    const { data } = await staffDb()!.rpc("gt_my_athlete_name_v1");
    setInfo((data ?? { ok: false }) as Info);
  }, []);
  useEffect(() => { queueMicrotask(load); }, [load]);

  if (!info?.ok) return null;
  const left = Math.max(0, MAX_PER_DAY - (info.changes_24h ?? 0));
  const frozen = info.frozen ?? [];

  const start = () => { setValue(info.name ?? ""); setErr(""); setDone(""); setOpen(true); };
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const next = value.replace(/\s+/g, " ").trim();
    if (next === info.name) { setOpen(false); return; }
    if (!window.confirm(`เปลี่ยนชื่อเป็น\n\n“${next}”\n\nชื่อนี้จะใช้บนโปรไฟล์ ผลการแข่งขัน และใบประกาศ`)) return;
    setBusy(true); setErr("");
    const { data, error } = await staffDb()!.rpc("gt_my_athlete_rename_v1", { p_name: next });
    setBusy(false);
    if (error) { setErr(error.message.replace(/^.*?:\s*/, "") || "บันทึกไม่สำเร็จ กรุณาลองใหม่"); return; }
    const name = (data as { name?: string } | null)?.name ?? next;
    setOpen(false); setDone(`บันทึกแล้ว · ชื่อใหม่: ${name}`);
    onSaved(name);
    await load();
  };

  return (
    <section className="gt-card space-y-2 p-3 sm:p-4" aria-labelledby="my-name-h">
      <div className="flex flex-wrap items-center gap-2">
        <h2 id="my-name-h" className="mr-auto font-bold">ชื่อ–นามสกุล (ใช้บนใบประกาศ)</h2>
        {!open && <button type="button" onClick={start} disabled={left === 0} className="gt-outline-btn min-h-11 px-4 text-sm font-semibold disabled:opacity-50">✎ แก้ไขชื่อ</button>}
      </div>
      {!open && <p className="break-words text-lg font-semibold">{info.name}</p>}
      {open && (
        <form onSubmit={save} className="space-y-2">
          <label className="block space-y-1">
            <span className="text-sm font-semibold">ชื่อและนามสกุล (ภาษาไทย ไม่ต้องใส่ ด.ช. ด.ญ. นาย นางสาว)</span>
            <input value={value} onChange={(e) => setValue(e.target.value)} maxLength={100} autoFocus required
              className="min-h-12 w-full rounded-xl border border-[var(--gt-line)] bg-[var(--gt-surface-2)] px-3 text-base" placeholder="เช่น สมชาย ใจดี" />
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={busy} className="gt-cta-btn min-h-11 px-5 text-sm font-semibold">{busy ? "กำลังบันทึก…" : "บันทึกชื่อ"}</button>
            <button type="button" onClick={() => setOpen(false)} className="gt-outline-btn min-h-11 px-4 text-sm font-semibold">ยกเลิก</button>
          </div>
        </form>
      )}
      {err && <p role="alert" className="text-sm font-semibold text-[var(--gt-bad)]">{err}</p>}
      {done && <p role="status" className="text-sm font-semibold text-[var(--gt-good,#1e7b3c)]">✓ {done}</p>}
      <p className="text-sm text-[var(--gt-muted)]">
        แก้ได้เองเมื่อพิมพ์ชื่อผิดหรือเป็นภาษาอังกฤษ · วันละไม่เกิน {MAX_PER_DAY} ครั้ง (เหลือ {left} ครั้ง) · ระบบเก็บชื่อเดิมไว้ ผู้จัดย้อนกลับได้
        · ถ้าเข้าสู่ระบบด้วยชื่อ ให้ใช้ชื่อใหม่ หรือใช้รหัส GO แทน
      </p>
      {frozen.length > 0 && (
        <div className="rounded-xl bg-[var(--gt-surface-2)] p-2 text-sm">
          <p className="font-semibold">ใบประกาศที่ผู้จัดยืนยันผลแล้ว (ใช้ชื่อตอนยืนยัน ไม่เปลี่ยนตามการแก้ไข)</p>
          <ul className="mt-1 list-disc pl-5">{frozen.map((f) => <li key={f.title + f.division}>{f.title} · {f.division}: <b>{f.name}</b></li>)}</ul>
          <p className="mt-1 text-[var(--gt-muted)]">ถ้าชื่อบนใบประกาศนี้ผิด แจ้งผู้จัดให้ยืนยันผลใหม่</p>
        </div>
      )}
    </section>
  );
}
