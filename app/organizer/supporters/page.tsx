"use client";
/* eslint-disable @next/next/no-img-element -- private signed images */
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import Gate from "../_lib/Gate";
import { isPlatformAdmin, staffDb, useStaff } from "../_lib/staff";
import { levelFor, thb } from "@/lib/supporters.mjs";

// ตรวจสลิปผู้สนับสนุน (owner request, 26 Dec 2026) — platform admin only. Every decision can be undone.
type Gift = { id: string; amount: number; confirmed_amount: number | null; slip_path: string; status: "pending" | "confirmed" | "rejected"; note: string; created_at: string; display_name: string; anonymous: boolean; total: number; same_slip: boolean; auto_result: string | null; by_system: boolean };
type Data = { settings: { open: boolean; qr_path: string | null; account_label: string; auto_confirm: boolean }; gifts: Gift[] };
const BUCKET = "gt-payment-slips";
const TYPES: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };
const input = "min-h-11 w-full rounded-xl border-2 border-[var(--gt-line)] bg-[var(--gt-surface)] px-3 text-base";

export default function Page() { return <Gate><Admin /></Gate>; }

function Signed({ path, alt }: { path: string; alt: string }) {
  const [url, setUrl] = useState("");
  useEffect(() => { let live = true; staffDb()?.storage.from(BUCKET).createSignedUrl(path, 3600).then(({ data }) => { if (live) setUrl(data?.signedUrl ?? ""); }); return () => { live = false; }; }, [path]);
  return url ? <a href={url} target="_blank" rel="noreferrer"><img src={url} alt={alt} className="h-40 w-32 rounded-lg border border-[var(--gt-line)] object-contain" /></a> : <span className="text-sm">กำลังโหลดรูป…</span>;
}

function Admin() {
  const allowed = isPlatformAdmin(useStaff());
  const [data, setData] = useState<Data | null>(null);
  const [tab, setTab] = useState<"pending" | "done">("pending");
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const r = await staffDb()!.rpc("gt_supporter_admin_v1");
    if (r.error) setNote({ text: r.error.message, bad: true }); else setData(r.data as Data);
  }, []);
  useEffect(() => { if (allowed) queueMicrotask(() => void load()); }, [allowed, load]);
  if (!allowed) return <p className="gt-card mt-6 p-6 text-center">หน้านี้สำหรับเจ้าของระบบเท่านั้น</p>;

  const act = async (fn: () => PromiseLike<{ error: { message: string } | null }>, ok: string) => {
    setBusy(true); setNote(null);
    const r = await fn();
    setNote(r.error ? { text: r.error.message, bad: true } : { text: ok });
    await load(); setBusy(false);
  };
  const review = (id: string, p_action: string, ok: string, p_amount: number | null = null, p_note = "") =>
    act(() => staffDb()!.rpc("gt_supporter_review_v1", { p_id: id, p_action, p_amount, p_note }), ok);
  const pending = data?.gifts.filter((g) => g.status === "pending") ?? [], done = data?.gifts.filter((g) => g.status !== "pending") ?? [];

  return <div className="sp-admin space-y-4">
    <header className="sp-admin-hero"><div><p className="sp-eyebrow">ผู้ดูแลระบบ</p><h1>ตรวจสลิปผู้สนับสนุน</h1><p>เปิด “ตรวจสลิปอัตโนมัติ” แล้วระบบทำให้เอง หน้านี้จะเหลือเฉพาะรายการที่ต้องให้คุณดู · ตรวจเอง: 1. เปิดแอปธนาคารดูว่าเงินเข้าจริง → 2. ใส่ยอดที่เข้า → 3. กด “เงินเข้าแล้ว” ตราจะขึ้นเอง กดผิดย้อนกลับได้</p></div>
      <Link href="/supporters" target="_blank" className="sp-btn-outline">เปิดหน้าระดับผู้สนับสนุน ↗</Link></header>
    {note && <p role={note.bad ? "alert" : "status"} className={note.bad ? "sp-note-bad" : "sp-note-ok"}>{note.text}</p>}
    {data && <>
      <Settings key={JSON.stringify(data.settings)} s={data.settings} busy={busy} act={act} />
      <nav className="sp-tabs" aria-label="มุมมอง"><button type="button" aria-pressed={tab === "pending"} className={tab === "pending" ? "sp-btn-gold" : "sp-btn-outline"} onClick={() => setTab("pending")}>รอตรวจ ({pending.length})</button><button type="button" aria-pressed={tab === "done"} className={tab === "done" ? "sp-btn-gold" : "sp-btn-outline"} onClick={() => setTab("done")}>ตรวจแล้ว ({done.length})</button></nav>
      {(tab === "pending" ? pending : done).map((g) => <GiftCard key={g.id} g={g} busy={busy} review={review} />)}
      {!(tab === "pending" ? pending : done).length && <p className="gt-card p-6 text-center">ไม่มีรายการ</p>}
    </>}
  </div>;
}

function Settings({ s, busy, act }: { s: Data["settings"]; busy: boolean; act: (fn: () => PromiseLike<{ error: { message: string } | null }>, ok: string) => Promise<void> }) {
  const [label, setLabel] = useState(s.account_label);
  const save = (open: boolean, qr: string | null, ok: string) => act(() => staffDb()!.rpc("gt_supporter_settings_save_v1", { p_open: open, p_label: label, p_qr: qr }), ok);
  const upload = (file: File) => act(async () => {
    if (!TYPES[file.type]) return { error: { message: "QR ต้องเป็นรูป JPG, PNG หรือ WEBP" } };
    const path = `supporter-qr/${crypto.randomUUID()}.${TYPES[file.type]}`;
    const up = await staffDb()!.storage.from(BUCKET).upload(path, file, { contentType: file.type });
    return up.error ? { error: up.error } : staffDb()!.rpc("gt_supporter_settings_save_v1", { p_open: s.open, p_label: label, p_qr: path });
  }, "บันทึกรูป QR แล้ว");
  return <section className="gt-card space-y-3 p-4">
    <h2 className="text-lg font-bold">การรับเงิน: {s.open ? "เปิดรับอยู่" : "ปิดอยู่"}</h2>
    <div className="flex flex-wrap items-center gap-3">{s.qr_path && <Signed path={s.qr_path} alt="QR รับเงิน" />}
      <label className="gt-outline-btn inline-flex min-h-11 cursor-pointer items-center px-4 font-semibold">{s.qr_path ? "เปลี่ยนรูป QR" : "ใส่รูป QR รับเงิน"}<input type="file" className="sr-only" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void upload(f); }} /></label></div>
    <label className="block text-sm font-semibold">ชื่อบัญชีที่ให้ผู้โอนเห็น<input className={input} maxLength={120} value={label} onChange={(e) => setLabel(e.target.value)} /></label>
    <div className="flex flex-wrap gap-2"><button type="button" className="sp-btn-outline" disabled={busy || label === s.account_label} onClick={() => void save(s.open, null, "บันทึกชื่อบัญชีแล้ว")}>บันทึกชื่อบัญชี</button>
      <button type="button" className={s.open ? "sp-btn-danger" : "sp-btn-gold"} disabled={busy || (!s.open && !s.qr_path)} onClick={() => { if (window.confirm(s.open ? "ปิดรับการสนับสนุน?" : "เปิดรับการสนับสนุนบนเว็บจริง?")) void save(!s.open, null, s.open ? "ปิดรับแล้ว" : "เปิดรับแล้ว"); }}>{s.open ? "ปิดรับ" : "เปิดรับการสนับสนุน"}</button></div>
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--gt-line)] pt-3">
      <p className="min-w-0 flex-1 basis-56"><b>ตรวจสลิปอัตโนมัติ: {s.auto_confirm ? "เปิดอยู่" : "ปิดอยู่"}</b><br /><span className="text-sm">ระบบเช็กยอดเงิน บัญชีผู้รับ และสลิปซ้ำ แล้วให้ตราเอง ย้อนกลับได้ทุกรายการ · ควรใช้บัญชีที่รับเฉพาะเงินสนับสนุน เพื่อไม่ให้สลิปค่าเรียนหรือค่าสมัครถูกนับเป็นเงินสนับสนุน</span></p>
      <button type="button" className={s.auto_confirm ? "sp-btn-outline" : "sp-btn-gold"} disabled={busy} onClick={() => { if (s.auto_confirm || window.confirm("เปิดตรวจสลิปอัตโนมัติ? ต้องสมัคร EasySlip และใส่กุญแจเชื่อมต่อในเว็บก่อน")) void act(() => staffDb()!.rpc("gt_supporter_set_auto_v1", { p_on: !s.auto_confirm }), s.auto_confirm ? "ปิดตรวจอัตโนมัติแล้ว" : "เปิดตรวจอัตโนมัติแล้ว"); }}>{s.auto_confirm ? "ปิด" : "เปิดใช้"}</button></div>
  </section>;
}

function GiftCard({ g, busy, review }: { g: Gift; busy: boolean; review: (id: string, a: string, ok: string, amount?: number | null, note?: string) => Promise<void> }) {
  const [amount, setAmount] = useState(String(g.amount));
  const [reason, setReason] = useState("");
  const after = levelFor(g.total + (Number(amount) || 0)), now = levelFor(g.total);
  return <article className="gt-card flex flex-wrap gap-4 p-4">
    <Signed path={g.slip_path} alt={`สลิปของ ${g.display_name}`} />
    <div className="min-w-0 flex-1 basis-56 space-y-2">
      <p className="text-lg font-bold break-words">{g.display_name}{g.anonymous ? " (ไม่ออกนาม)" : ""}</p>
      <p className="text-sm">แจ้งโอน {thb(g.amount)} บาท · {new Date(g.created_at).toLocaleString("th-TH", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Bangkok" })}<br />ยอดที่ยืนยันแล้ว {thb(g.total)} บาท{now ? ` (LV.${now.n})` : ""}</p>
      {g.same_slip && <p className="sp-note-bad">รูปสลิปนี้เหมือนกับอีกรายการหนึ่ง กรุณาตรวจให้ดีก่อนยืนยัน</p>}
      {g.status === "pending" && g.auto_result && <p className="sp-note-ok">ระบบไม่ตัดสินให้: {g.auto_result}</p>}
      {g.status === "pending" ? <>
        <label className="block text-sm font-semibold">ยอดที่เงินเข้าจริง (บาท)<input className={input} inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, "").slice(0, 7))} /></label>
        <button type="button" className="sp-btn-gold" disabled={busy || !Number(amount)} onClick={() => void review(g.id, "confirm", `ยืนยัน ${thb(Number(amount))} บาทแล้ว`, Number(amount))}>เงินเข้าแล้ว{after ? ` → LV.${after.n}` : ""}</button>
        <label className="block text-sm font-semibold">ถ้าไม่ผ่าน บอกเหตุผลให้ผู้ส่งเห็น<input className={input} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="เช่น ยังไม่พบเงินเข้า" /></label>
        <button type="button" className="sp-btn-outline" disabled={busy || !reason.trim()} onClick={() => void review(g.id, "reject", "แจ้งไม่ผ่านแล้ว", null, reason.trim())}>ไม่ผ่าน</button>
      </> : <><p className="font-semibold">{g.status === "confirmed" ? `ยืนยันแล้ว ${thb(g.confirmed_amount ?? 0)} บาท` : `ไม่ผ่าน: ${g.note}`}{g.by_system ? " · โดยระบบ" : ""}</p>
        <button type="button" className="sp-btn-outline" disabled={busy} onClick={() => void review(g.id, "undo", "ย้อนกลับไปรอตรวจแล้ว")}>ย้อนกลับ</button></>}
    </div>
  </article>;
}
