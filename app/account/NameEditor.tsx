"use client";

import { useCallback, useEffect, useState } from "react";
import { staffDb } from "@/app/organizer/_lib/staff";

type Frozen = { title: string; division: string; name: string };
type Info = { ok: boolean; name?: string; frozen?: Frozen[]; changes_24h?: number; foreign?: boolean; name_en?: string | null; both?: boolean };

const MAX_PER_DAY = 3;
const latin = (s: string | null | undefined) => /^[A-Za-z .'-]+$/.test(s ?? "");
const input = "mt-1 min-h-12 w-full rounded-xl border border-[var(--gt-line)] bg-[var(--gt-surface-2)] px-3 text-base";
const option = "flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-[var(--gt-line)] px-3 text-base has-[:checked]:border-[var(--gt-cta)] has-[:checked]:bg-[var(--gt-cta-soft)]";

/**
 * ชื่อของนักกีฬา + ภาษาใบประกาศ (ครูเล็ก 25 ธ.ค. 2569)
 * ไทย = ชื่อไทยเป็นชื่อหลัก ใช้จับคู่ · ชื่ออังกฤษมีไว้สำหรับใบประกาศ · ต่างชาติเท่านั้นที่ใช้ชื่ออังกฤษเป็นชื่อหลัก
 * ระบบเก็บชื่อเดิมทุกครั้ง ผู้จัดย้อนกลับได้ · ใบประกาศที่ผู้จัดยืนยันผลแล้วใช้ชื่อไทย ณ ตอนยืนยัน
 */
export default function NameEditor({ onSaved }: { onSaved: (name: string) => void }) {
  const [info, setInfo] = useState<Info | null>(null);
  const [open, setOpen] = useState(false);
  const [foreign, setForeign] = useState(false);
  const [thai, setThai] = useState("");
  const [english, setEnglish] = useState("");
  const [both, setBoth] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState("");

  const load = useCallback(async () => {
    const { data } = await staffDb()!.rpc("gt_my_name_settings_v1");
    setInfo((data ?? { ok: false }) as Info);
  }, []);
  useEffect(() => { queueMicrotask(load); }, [load]);

  if (!info?.ok) return null;
  const left = Math.max(0, MAX_PER_DAY - (info.changes_24h ?? 0));
  const frozen = info.frozen ?? [];
  const needThai = latin(info.name) && !info.foreign;

  const start = () => {
    setForeign(Boolean(info.foreign)); setThai(latin(info.name) ? "" : info.name ?? ""); setEnglish(info.name_en ?? (latin(info.name) ? info.name ?? "" : ""));
    setBoth(Boolean(info.both)); setErr(""); setDone(""); setOpen(true);
  };
  const save = async (e: React.FormEvent) => {
    e.preventDefault(); setErr("");
    const th = thai.replace(/\s+/g, " ").trim(), en = english.replace(/\s+/g, " ").trim();
    if (!foreign && /[A-Za-z]/.test(th)) return setErr("ช่องนี้ใช้ชื่อภาษาไทยค่ะ");
    if ((foreign || both) && !latin(en)) return setErr("กรุณาพิมพ์ชื่อ–นามสกุลภาษาอังกฤษ");
    const next = foreign ? en : th;
    if (next !== info.name && !window.confirm(`เปลี่ยนชื่อเป็น\n\n“${next}”\n\nชื่อนี้จะใช้บนโปรไฟล์ และการจับคู่แข่งขัน`)) return;
    setBusy(true);
    const { data, error } = await staffDb()!.rpc("gt_my_name_settings_save_v1", { p_foreign: foreign, p_name: th, p_name_en: en || null, p_both: both });
    setBusy(false);
    if (error) { setErr(/[ก-๙]/.test(error.message) ? error.message.replace(/^[^ก-๙]*:\s*/, "") : "บันทึกไม่สำเร็จ กรุณาลองใหม่"); return; }
    const name = (data as { name?: string } | null)?.name ?? next;
    setOpen(false); setDone(foreign || !both ? "บันทึกแล้ว" : "บันทึกแล้ว · โหลดใบประกาศได้ทั้งไทยและอังกฤษ");
    if (name !== info.name) onSaved(name);
    await load();
  };

  return (
    <section className="gt-card space-y-3 p-3 sm:p-4" aria-labelledby="my-name-h">
      <div className="flex flex-wrap items-center gap-2">
        <h2 id="my-name-h" className="mr-auto font-bold">ชื่อของคุณ และใบประกาศ</h2>
        {!open && <button type="button" onClick={start} className={`${needThai ? "gt-cta-btn" : "gt-outline-btn"} min-h-11 px-4 text-sm font-semibold`}>{needThai ? "ใส่ชื่อภาษาไทย" : "✎ แก้ไข"}</button>}
      </div>
      {!open && <div>
        <p className="break-words text-lg font-semibold">{info.name}</p>
        {info.both && <p className="break-words text-base">{info.name_en}</p>}
        <p className="text-sm text-[var(--gt-muted)]">ใบประกาศ: {info.foreign ? "ภาษาอังกฤษ" : info.both ? "ทั้งไทยและอังกฤษ" : "ภาษาไทย"}</p>
      </div>}
      {needThai && <p className="rounded-xl border border-[#e3b23c] bg-[#fff8e6] p-3 text-base text-[#4a3608]">ชื่อคุณเป็นภาษาอังกฤษ ระบบจะบันทึกเป็น<b>ชื่อ–นามสกุลภาษาไทย</b> ยกเว้นนักกีฬาต่างชาติ</p>}
      {open && (
        <form onSubmit={save} className="space-y-3">
          <fieldset className="grid gap-2 sm:grid-cols-2"><legend className="sr-only">ประเภทนักกีฬา</legend>
            <label className={option}><input type="radio" name="nat" checked={!foreign} onChange={() => setForeign(false)} className="h-5 w-5" />นักกีฬาไทย</label>
            <label className={option}><input type="radio" name="nat" checked={foreign} onChange={() => setForeign(true)} className="h-5 w-5" />นักกีฬาต่างชาติ (Foreign player)</label>
          </fieldset>
          {!foreign && <>
            <label className="block text-base font-semibold">ชื่อ–นามสกุล ภาษาไทย
              <input value={thai} onChange={(e) => setThai(e.target.value)} maxLength={100} required className={input} placeholder="เช่น สมชาย ใจดี" />
              <span className="text-sm font-normal text-[var(--gt-muted)]">ไม่ต้องใส่ ด.ช. ด.ญ. นาย นางสาว</span></label>
            <fieldset className="space-y-2"><legend className="mb-1 text-base font-semibold">ต้องการใบประกาศแบบไหน</legend>
              <label className={option}><input type="radio" name="cert" checked={!both} onChange={() => setBoth(false)} className="h-5 w-5" />ภาษาไทยอย่างเดียว</label>
              <label className={option}><input type="radio" name="cert" checked={both} onChange={() => setBoth(true)} className="h-5 w-5" />ทั้ง 2 แบบ ไทยและอังกฤษ</label>
            </fieldset>
          </>}
          {(foreign || both) && <label className="block text-base font-semibold">{foreign ? "Full name in English" : "ชื่อ–นามสกุล ภาษาอังกฤษ"}
            <input value={english} onChange={(e) => setEnglish(e.target.value)} maxLength={100} required className={input} placeholder="Somchai Jaidee" autoCapitalize="words" />
            <span className="text-sm font-normal text-[var(--gt-muted)]">{foreign ? "As in your passport" : "สะกดตามพาสปอร์ต"}</span></label>}
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={busy} className="gt-cta-btn min-h-12 px-6 font-semibold">{busy ? "กำลังบันทึก…" : "บันทึก"}</button>
            <button type="button" onClick={() => setOpen(false)} className="gt-outline-btn min-h-12 px-4 font-semibold">ยกเลิก</button>
          </div>
          <p className="text-sm text-[var(--gt-muted)]">แก้ชื่อได้วันละ {MAX_PER_DAY} ครั้ง วันนี้เหลือ {left} ครั้ง · แก้ผิด ผู้จัดเปลี่ยนกลับให้ได้</p>
        </form>
      )}
      {err && <p role="alert" className="text-base font-semibold text-[var(--gt-bad)]">{err}</p>}
      {done && <p role="status" className="text-base font-semibold text-[var(--gt-good,#1e7b3c)]">✓ {done}</p>}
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
