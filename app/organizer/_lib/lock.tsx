"use client";

/**
 * ล็อกส่วนผู้จัด — สถานะเก็บที่เซิร์ฟเวอร์ (gt_organizer_lock_state_v1)
 * ระหว่างล็อก RPC ส่วนผู้จัดทั้งหมดถูกปฏิเสธที่ฐานข้อมูล (ORGANIZER_LOCKED) ส่วนหน้านี้แค่แสดงหน้าจอล็อกให้ตรงกัน
 * ปลดล็อก = ยืนยันรหัสผ่านบัญชีกับ Supabase Auth แล้วเรียก gt_organizer_unlock_v1 ซึ่งตรวจว่าเพิ่งยืนยันรหัสผ่านจริง
 * ไม่มีรหัสผ่านใดถูกเก็บหรือฝังในหน้าเว็บ
 */
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { staffDb, useStaff } from "./staff";

export const LOCK_CHANGED_EVENT = "gt:organizer-lock-changed";

export type LockState = { status: "loading" } | { status: "locked" | "unlocked"; hasPassword: boolean };

export function useOrganizerLock() {
  const staff = useStaff();
  const [state, setState] = useState<LockState>({ status: "loading" });
  const refresh = useCallback(async () => {
    const db = staffDb();
    if (!db) return;
    const r = await db.rpc("gt_organizer_lock_state_v1");
    // ถ้าอ่านสถานะไม่ได้ ให้ถือว่าล็อกไว้ก่อน (ปลอดภัยกว่า)
    if (r.error || !r.data) { setState({ status: "locked", hasPassword: true }); return; }
    const d = r.data as { locked: boolean; has_password: boolean };
    setState({ status: d.locked ? "locked" : "unlocked", hasPassword: d.has_password });
  }, []);
  useEffect(() => { if (staff.status === "staff") queueMicrotask(refresh); }, [staff.status, refresh]);
  // กลับมาที่แท็บนี้ (เช่น ล็อกจากอีกแท็บ) ให้ตรวจใหม่
  useEffect(() => {
    const f = () => { if (document.visibilityState === "visible" && staff.status === "staff") void refresh(); };
    const g = () => { if (staff.status === "staff") void refresh(); };
    document.addEventListener("visibilitychange", f);
    window.addEventListener("pageshow", f);
    window.addEventListener(LOCK_CHANGED_EVENT, g);
    return () => { document.removeEventListener("visibilitychange", f); window.removeEventListener("pageshow", f); window.removeEventListener(LOCK_CHANGED_EVENT, g); };
  }, [refresh, staff.status]);
  const lock = useCallback(async (from: string) => {
    const r = await staffDb()!.rpc("gt_organizer_lock_v1", { p_from: from });
    if (r.error) throw new Error(r.error.message);
    setState((s) => ({ status: "locked", hasPassword: s.status === "loading" ? true : s.hasPassword }));
    window.dispatchEvent(new Event(LOCK_CHANGED_EVENT));
  }, []);
  return { state, refresh, lock };
}

/** ยืนยันรหัสผ่านบัญชีใหม่ แล้วปลดล็อกที่เซิร์ฟเวอร์ · รหัสผิดหรือยกเลิก = ไม่มีอะไรเปลี่ยน */
export function UnlockDialog({ open, hasPassword, onClose, onUnlocked }: { open: boolean; hasPassword: boolean; onClose: () => void; onUnlocked: () => void }) {
  const staff = useStaff();
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { if (open) { queueMicrotask(() => { setPw(""); setError(""); input.current?.focus(); }); } }, [open]);
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape" && !busy) onClose(); };
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [open, busy, onClose]);
  if (!open) return null;
  const email = staff.status === "staff" ? staff.session.user.email ?? "" : "";

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pw || busy) return;
    setBusy(true); setError("");
    const db = staffDb()!;
    const auth = await db.auth.signInWithPassword({ email, password: pw });
    if (auth.error) {
      setBusy(false); setPw("");
      setError(/invalid/i.test(auth.error.message) ? "รหัสผ่านไม่ถูกต้อง" : /rate|too many/i.test(auth.error.message) ? "ลองหลายครั้งเกินไป กรุณารอสักครู่" : `ยืนยันไม่สำเร็จ: ${auth.error.message}`);
      return;
    }
    const r = await db.rpc("gt_organizer_unlock_v1");
    setBusy(false); setPw("");
    if (r.error) { setError(/REAUTH/.test(r.error.message) ? "ยืนยันรหัสผ่านไม่สำเร็จ กรุณาลองใหม่" : `ปลดล็อกไม่สำเร็จ: ${r.error.message}`); return; }
    window.dispatchEvent(new Event(LOCK_CHANGED_EVENT));
    onUnlocked();
  };

  return (
    <div className="fixed inset-0 z-[1100] flex items-end justify-center bg-black/55 p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-labelledby="unlock-title"
      onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <form onSubmit={submit} className="w-full max-w-md rounded-t-2xl bg-white p-5 text-black shadow-2xl sm:rounded-2xl">
        <div className="flex items-start gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/organizer-ui/icon-shield.png" alt="" width={44} height={50} className="mt-1 h-[50px] w-[44px] shrink-0 object-contain" />
          <div className="min-w-0">
            <h2 id="unlock-title" className="font-['Kanit','Prompt',sans-serif] text-[22px] font-semibold leading-tight">กลับหน้าผู้จัด</h2>
            <p className="mt-1 font-['Sarabun','Prompt',sans-serif] text-base text-slate-700">ส่วนผู้จัดมีการตั้งค่าและข้อมูลการเงิน กรุณายืนยันรหัสผ่านของบัญชี <b className="break-all">{email}</b></p>
          </div>
        </div>
        {hasPassword ? (
          <label className="mt-4 block font-['Prompt',sans-serif] text-[15px] font-medium">รหัสผ่าน
            <input ref={input} type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} disabled={busy}
              className="mt-1 block min-h-12 w-full rounded-xl border-2 border-[#c9d4e5] bg-white px-3 text-base font-normal text-black focus:border-[#0b3d91] focus:outline-none" />
          </label>
        ) : (
          <p className="mt-4 rounded-xl bg-[#fdf3dc] p-3 font-['Sarabun','Prompt',sans-serif] text-base">บัญชีนี้ยังไม่มีรหัสผ่าน (เข้าสู่ระบบด้วย Google) ตั้งรหัสผ่านได้ที่ <Link href="/login/reset" className="font-semibold underline">ตั้งรหัสผ่าน</Link> แล้วกลับมายืนยันอีกครั้ง</p>
        )}
        {error && <p role="alert" className="mt-3 rounded-lg bg-[#fdecea] px-3 py-2 font-['Sarabun','Prompt',sans-serif] text-base text-[#8a1c12]">{error}</p>}
        <div className="mt-4 grid grid-cols-2 gap-2 font-['Prompt',sans-serif]">
          <button type="button" onClick={onClose} disabled={busy} className="min-h-12 rounded-xl border-2 border-[#c9d4e5] bg-white text-base font-medium text-black">ยกเลิก</button>
          <button type="submit" disabled={busy || !pw || !hasPassword} className="min-h-12 rounded-xl bg-[#0b3d91] text-base font-medium text-white disabled:opacity-50">{busy ? "กำลังตรวจสอบ…" : "ยืนยันรหัสผ่าน"}</button>
        </div>
      </form>
    </div>
  );
}

/** หน้าส่วนผู้จัดทุกหน้าห่อด้วยตัวนี้: ล็อกอยู่ → แสดงหน้าจอล็อกแทนเนื้อหา */
export function OrganizerArea({ eventId, children }: { eventId?: string | null; children: React.ReactNode }) {
  const { state, refresh } = useOrganizerLock();
  const [ask, setAsk] = useState(false);
  if (state.status === "loading") return <p className="py-16 text-center text-slate-500">กำลังตรวจสอบสิทธิ์…</p>;
  if (state.status === "unlocked") return <>{children}</>;
  return (
    <div className="mx-auto mt-6 max-w-lg rounded-2xl border border-[#dbe3ef] bg-white p-6 text-center text-black shadow-sm">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/organizer-ui/icon-lock.png" alt="" width={56} height={65} className="mx-auto h-[65px] w-[56px] object-contain" />
      <h1 className="mt-3 font-['Kanit','Prompt',sans-serif] text-[24px] font-semibold">ส่วนผู้จัดถูกล็อกอยู่</h1>
      <p className="mt-2 font-['Sarabun','Prompt',sans-serif] text-base text-slate-700">การตั้งค่าและข้อมูลการเงินเปิดได้หลังยืนยันรหัสผ่าน · หน้าจับคู่และลงผลยังใช้งานได้ตามปกติ</p>
      <div className="mt-5 grid gap-2 font-['Prompt',sans-serif] sm:grid-cols-2">
        {eventId && <Link href={`/organizer/${eventId}/pairing`} className="grid min-h-12 place-items-center rounded-xl bg-[linear-gradient(180deg,#f6d77a,#d9a93a)] px-4 text-base font-medium text-[#1a1a1a]">ไปหน้าจับคู่ / ลงผล</Link>}
        <button type="button" onClick={() => setAsk(true)} className={`min-h-12 rounded-xl border-2 border-[#0b3d91] bg-white px-4 text-base font-medium text-[#0b3d91] ${eventId ? "" : "sm:col-span-2"}`}>🔒 ปลดล็อกด้วยรหัสผ่าน</button>
      </div>
      <UnlockDialog open={ask} hasPassword={state.hasPassword} onClose={() => setAsk(false)} onUnlocked={() => { setAsk(false); void refresh(); }} />
    </div>
  );
}
