"use client";
/* eslint-disable @next/next/no-img-element -- local previews */

import { useEffect, useState } from "react";
import { staffDb } from "@/app/organizer/_lib/staff";
import type { PayoutItem } from "@/components/payout/bits";
import { BUCKET, FIELD_LABEL, KIND_LABEL, MAX_FILE, fileExt, payoutError } from "@/lib/payout-docs.mjs";

const BANKS = ["กสิกรไทย", "ไทยพาณิชย์", "กรุงเทพ", "กรุงไทย", "กรุงศรีอยุธยา", "ทหารไทยธนชาต (ttb)", "ออมสิน", "ธ.ก.ส.", "ยูโอบี", "ซีไอเอ็มบี", "เกียรตินาคินภัทร", "แลนด์ แอนด์ เฮ้าส์", "อื่น ๆ"];
const input = "min-h-11 w-full rounded-xl border-2 border-[var(--gt-line)] bg-white px-3 text-base";

type Form = { id_name: string; address: string; phone: string; method: "" | "cash" | "transfer"; bank_name: string; account_name: string; account_no: string;
  guardian: boolean; guardian_name: string; guardian_relation: string };

const fromItem = (it: PayoutItem): Form => ({
  id_name: it.id_name ?? it.recipient_label ?? "", address: it.address ?? "", phone: it.phone ?? "", method: it.method ?? "",
  bank_name: it.bank_name ?? "", account_name: it.account_name ?? "", account_no: it.account_no ?? "",
  guardian: it.guardian, guardian_name: it.guardian_name ?? "", guardian_relation: it.guardian_relation ?? "",
});

/** ช่องแนบไฟล์: เลือกไฟล์ หรือคัดลอกรูปจากไลน์แล้วกด Ctrl+V / วางในกรอบ */
function FilePick({ label, hint, file, setFile, has }: { label: string; hint: string; file: File | null; setFile: (f: File | null) => void; has: boolean }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    if (!file || !file.type.startsWith("image/")) { queueMicrotask(() => setUrl("")); return; }
    const u = URL.createObjectURL(file); queueMicrotask(() => setUrl(u));
    return () => URL.revokeObjectURL(u);
  }, [file]);
  return (
    <div tabIndex={0} onPaste={(e) => { const f = [...e.clipboardData.files][0]; if (f) { e.preventDefault(); setFile(f); } }}
      className="space-y-2 rounded-xl border-2 border-dashed border-[#0b4f9e] bg-white p-3 outline-none focus:border-[var(--gt-gold)]">
      <p className="font-bold">{label} {has && !file && <span className="text-sm font-semibold text-[#17643a]">· ✓ มีไฟล์ในระบบแล้ว (แนบใหม่เพื่อแทนที่)</span>}</p>
      <p className="text-xs text-[var(--gt-muted)]">{hint}</p>
      <div className="flex flex-wrap items-center gap-2">
        <label className="inline-flex min-h-11 cursor-pointer items-center rounded-xl bg-[#0b3f86] px-4 font-semibold text-white">
          📎 {file ? "เปลี่ยนไฟล์" : "เลือกไฟล์"}
          <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="sr-only" onChange={(e) => { setFile(e.target.files?.[0] ?? null); e.target.value = ""; }} />
        </label>
        <span className="text-sm text-[var(--gt-muted)]">หรือคัดลอกรูปจากไลน์ แล้วคลิกในกรอบนี้กด Ctrl+V</span>
        {file && <button type="button" onClick={() => setFile(null)} className="gt-outline-btn min-h-10 px-3 text-sm">นำออก</button>}
      </div>
      {file && (url ? <img src={url} alt={label} className="max-h-56 rounded-lg border-2 border-[var(--gt-line)] object-contain" />
        : <p className="text-sm font-semibold">📄 {file.name}</p>)}
    </div>
  );
}

/** แอดมิน / ผู้จัดกรอกข้อมูลและแนบหลักฐานแทนผู้รับ (คนที่ส่งหลักฐานมาทางไลน์ส่วนตัว) */
export default function StaffFill({ it, onDone, onClose }: { it: PayoutItem; onDone: () => Promise<void>; onClose: () => void }) {
  const [form, setForm] = useState<Form>(() => fromItem(it));
  const [idCopy, setIdCopy] = useState<File | null>(null);
  const [receipt, setReceipt] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));
  const transfer = form.method === "transfer";
  const changed = JSON.stringify(form) !== JSON.stringify(fromItem(it));
  const voidsReceipt = changed && !!it.signed_receipt_path && !receipt;

  const upload = async (file: File) => {
    const ext = fileExt(file);
    if (!ext) throw new Error("รองรับเฉพาะรูปภาพหรือ PDF");
    if (file.size > MAX_FILE) throw new Error("ไฟล์ใหญ่เกิน 10 MB");
    const path = `staff/${it.id}/${crypto.randomUUID()}.${ext}`;
    const { error } = await staffDb()!.storage.from(BUCKET).upload(path, file, { contentType: file.type || undefined, upsert: false });
    if (error) throw new Error("อัปโหลดไฟล์ไม่สำเร็จ");
    return path;
  };

  const save = async () => {
    if (voidsReceipt && !window.confirm("ข้อมูลผู้รับเปลี่ยน ใบรับเงินที่แนบไว้จะถูกยกเลิก (ต้องเซ็นใบใหม่) — บันทึกต่อ?")) return;
    setBusy(true); setMsg(null);
    try {
      const idPath = idCopy ? await upload(idCopy) : null;
      const rPath = receipt ? await upload(receipt) : null;
      const data = {
        ...form,
        bank_name: transfer ? form.bank_name : null, account_name: transfer ? form.account_name : null, account_no: transfer ? form.account_no : null,
        guardian_name: form.guardian ? form.guardian_name : null, guardian_relation: form.guardian ? form.guardian_relation : null,
      };
      const { data: r, error } = await staffDb()!.rpc("gt_staff_payout_fill_v1", { p_id: it.id, p_data: data, p_id_copy: idPath, p_receipt: rPath });
      if (error || !r?.ok) { setMsg({ text: payoutError(r?.error, error?.message), bad: true }); setBusy(false); return; }
      const missing = (r.missing ?? []) as string[];
      setIdCopy(null); setReceipt(null);
      setMsg(missing.length === 0
        ? { text: `บันทึกแล้ว ✓ เอกสารผ่านการตรวจ${r.receipt_status === "approved" ? " · ใบรับเงินผ่านการตรวจ" : " · ยังไม่มีใบรับเงินที่ลงนาม"}` }
        : { text: `บันทึกแล้ว · ยังขาด: ${missing.map((k) => FIELD_LABEL[k as keyof typeof FIELD_LABEL] ?? k).join(", ")}` });
      await onDone();
    } catch (e) { setMsg({ text: e instanceof Error ? e.message : "บันทึกไม่สำเร็จ", bad: true }); }
    setBusy(false);
  };

  return (
    <section className="space-y-3 rounded-2xl border-2 border-[var(--gt-gold)] bg-[var(--gt-gold-soft)] p-3" aria-label="กรอกแทนผู้รับ">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-lg font-bold">✍ กรอกข้อมูล / แนบหลักฐานแทนผู้รับ</h3>
          <p className="text-sm">{KIND_LABEL[it.kind]} · {it.recipient_label} · {it.doc_no} — ใช้เมื่อผู้รับส่งหลักฐานมาทางไลน์ส่วนตัว</p>
        </div>
        <button type="button" onClick={onClose} className="gt-outline-btn min-h-10 px-3 text-sm">ปิด</button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block space-y-1"><span className="text-sm font-semibold">ชื่อ–นามสกุลตามบัตรประชาชน (ผู้รับเงิน)</span><input className={input} value={form.id_name} onChange={(e) => set("id_name", e.target.value)} /></label>
        <label className="block space-y-1"><span className="text-sm font-semibold">เบอร์โทร</span><input className={input} inputMode="tel" value={form.phone} onChange={(e) => set("phone", e.target.value)} /></label>
        <label className="block space-y-1 sm:col-span-2"><span className="text-sm font-semibold">ที่อยู่</span><textarea className={`${input} min-h-20 py-2`} value={form.address} onChange={(e) => set("address", e.target.value)} /></label>
        <label className="block space-y-1"><span className="text-sm font-semibold">วิธีรับเงิน</span>
          <select className={input} value={form.method} onChange={(e) => set("method", e.target.value as Form["method"])}><option value="">เลือก</option><option value="transfer">โอนเงิน</option><option value="cash">เงินสด</option></select></label>
        {transfer && <>
          <label className="block space-y-1"><span className="text-sm font-semibold">ธนาคาร</span>
            <select className={input} value={form.bank_name} onChange={(e) => set("bank_name", e.target.value)}><option value="">เลือกธนาคาร</option>{BANKS.map((b) => <option key={b}>{b}</option>)}{form.bank_name && !BANKS.includes(form.bank_name) && <option>{form.bank_name}</option>}</select></label>
          <label className="block space-y-1"><span className="text-sm font-semibold">ชื่อบัญชี</span><input className={input} value={form.account_name} onChange={(e) => set("account_name", e.target.value)} /></label>
          <label className="block space-y-1"><span className="text-sm font-semibold">เลขบัญชี</span><input className={input} inputMode="numeric" value={form.account_no} onChange={(e) => set("account_no", e.target.value)} /></label>
        </>}
      </div>
      <label className="flex min-h-11 items-center gap-2 font-semibold"><input type="checkbox" className="h-5 w-5" checked={form.guardian} onChange={(e) => set("guardian", e.target.checked)} /> ผู้ปกครองรับเงินแทน</label>
      {form.guardian && <div className="grid gap-3 sm:grid-cols-2">
        <label className="block space-y-1"><span className="text-sm font-semibold">ชื่อผู้ปกครอง (ตามบัตร)</span><input className={input} value={form.guardian_name} onChange={(e) => set("guardian_name", e.target.value)} /></label>
        <label className="block space-y-1"><span className="text-sm font-semibold">ความสัมพันธ์</span><input className={input} placeholder="เช่น บิดา มารดา" value={form.guardian_relation} onChange={(e) => set("guardian_relation", e.target.value)} /></label>
      </div>}

      <FilePick label="สำเนาบัตรประชาชน (ที่ลงนามแล้ว)" hint={form.guardian ? "ใช้บัตรของผู้ปกครองที่รับแทน" : "บัตรของผู้รับเงิน"} file={idCopy} setFile={setIdCopy} has={!!it.id_copy_path} />
      <FilePick label="ใบรับเงินที่ลงนามแล้ว" hint="รูปถ่ายหรือ PDF ของใบรับเงินที่ผู้รับเซ็นแล้ว · แนบแล้วนับว่าผ่านการตรวจ" file={receipt} setFile={setReceipt} has={!!it.signed_receipt_path} />

      {voidsReceipt && <p role="alert" className="rounded-xl bg-[#fff1f1] p-2 text-sm font-semibold text-[#7d1d15]">⚠ ข้อมูลผู้รับเปลี่ยน ใบรับเงินที่แนบไว้จะถูกยกเลิก — แนบใบที่เซ็นใหม่มาด้วยได้เลย</p>}
      <p className="text-xs text-[var(--gt-muted)]">บันทึกบางส่วนได้ ไม่ต้องครบในครั้งเดียว · ข้อมูลครบ + มีสำเนาบัตร = เอกสารผ่านการตรวจทันที · ไม่เปลี่ยนสถานะการจ่ายเงิน (บันทึกจ่าย/แนบสลิปที่กล่อง “การจ่ายเงิน”) · ผู้รับเห็นข้อมูลนี้ในหน้าเอกสารการรับเงินของตัวเอง</p>
      <button type="button" disabled={busy} onClick={() => void save()} className="gt-cta-btn min-h-12 w-full px-6 font-bold disabled:opacity-60 sm:w-auto">{busy ? "กำลังบันทึก…" : "💾 บันทึกแทนผู้รับ"}</button>
      {msg && <p role={msg.bad ? "alert" : "status"} className={`rounded-xl p-3 text-sm font-semibold ${msg.bad ? "bg-[#fff1f1] text-[#7d1d15]" : "bg-[#eefaf2] text-[#17643a]"}`}>{msg.text}</p>}
    </section>
  );
}
