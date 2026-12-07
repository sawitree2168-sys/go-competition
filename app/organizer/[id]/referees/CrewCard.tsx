"use client";
/* eslint-disable @next/next/no-img-element -- athlete photos from storage */

// การ์ดกรรมการ / สต๊าฟ ในหน้าจัดการกรรมการ: รูป · ประเภท · เอกสารรับเงินของคนนี้ (ยังขาดอะไร) · โอนแล้ว + แนบสลิป
// "โอนแล้ว" บันทึกลงเอกสารการรับเงินรายการเดียวกัน (gt_staff_payout_paid_v1) — หน้าเอกสารการรับเงินเห็นทันที ไม่ต้องบันทึกซ้ำ
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { staffDb } from "../../_lib/staff";
import { Chip, SignedFile, thaiDate, type PayoutItem } from "@/components/payout/bits";
import { BUCKET, MAX_FILE, fileExt, formatBaht, payoutError } from "@/lib/payout-docs.mjs";
import { MISSING_LABEL, payoutMissing } from "@/lib/payout-missing.mjs";

const todayIso = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);

export function Avatar({ src, name, size = 56 }: { src?: string | null; name: string; size?: number }) {
  const [bad, setBad] = useState(false);
  const initial = name.trim().slice(0, 1) || "?";
  return src && !bad
    ? <a href={src} target="_blank" rel="noreferrer" title="แตะเพื่อดูรูปใหญ่" className="shrink-0"><img src={src} alt={name} onError={() => setBad(true)} style={{ width: size, height: size }} className="rounded-full border-[3px] border-[#e3b23c] object-cover" /></a>
    : <span aria-hidden="true" style={{ width: size, height: size }} className="grid shrink-0 place-items-center rounded-full border-[3px] border-[#c9d6ea] bg-[#eef3fb] text-xl font-bold text-[#0b3f86]">{initial}</span>;
}

/** กล่องค่าตอบแทนของคนนี้ (ใช้เอกสารการรับเงินรายการล่าสุดของงานนี้) */
export function PayBox({ eventId, kind, payout, onChanged }: { eventId: string; kind: "referee" | "staff"; payout: PayoutItem | null | undefined; onChanged: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  const docsLink = `/organizer/payouts?event=${eventId}&kind=${kind}`;
  if (payout === undefined) return null;
  if (!payout) return (
    <div className="rounded-xl border-2 border-dashed border-[#e3b23c] bg-[#fffaf0] p-3 text-sm">
      ยังไม่มีเอกสารรับเงินของคนนี้ · <Link href={docsLink} className="font-semibold text-[#0b3f86] underline">เพิ่มที่หน้าเอกสารการรับเงิน →</Link>
    </div>
  );
  const it = payout;
  const miss = payoutMissing(it);
  const paid = it.pay_status === "paid";

  const markPaid = async (file?: File) => {
    setBusy(true); setMsg(null);
    let path: string | null = null;
    if (file) {
      const ext = fileExt(file);
      if (!ext) { setBusy(false); setMsg({ text: "รองรับเฉพาะรูปภาพหรือ PDF", bad: true }); return; }
      if (file.size > MAX_FILE) { setBusy(false); setMsg({ text: "ไฟล์ใหญ่เกิน 10 MB", bad: true }); return; }
      path = `staff/${it.id}/${crypto.randomUUID()}.${ext}`;
      const up = await staffDb()!.storage.from(BUCKET).upload(path, file, { contentType: file.type, upsert: false });
      if (up.error) { setBusy(false); setMsg({ text: "อัปโหลดสลิปไม่สำเร็จ", bad: true }); return; }
    }
    const { data, error } = await staffDb()!.rpc("gt_staff_payout_paid_v1", { p_id: it.id, p_paid: true, p_date: paid ? it.paid_on : todayIso(),
      p_amount: Number(paid ? it.paid_amount ?? it.amount : it.amount), p_method: paid ? it.paid_method ?? "transfer" : "transfer", p_proof: path });
    setBusy(false);
    if (error || !data?.ok) { setMsg({ text: payoutError(data?.error, error?.message), bad: true }); return; }
    setMsg({ text: file ? "บันทึกโอนแล้ว + แนบสลิปแล้ว · ผู้รับเห็นสลิปในการ์ดของตัวเอง" : "บันทึกว่าโอนแล้ว" });
    await onChanged();
  };
  const undo = async () => {
    if (!window.confirm("ยกเลิกการบันทึกว่าโอนแล้ว? (สลิปที่แนบจะถูกนำออกด้วย)")) return;
    setBusy(true); setMsg(null);
    const { data, error } = await staffDb()!.rpc("gt_staff_payout_paid_v1", { p_id: it.id, p_paid: false });
    setBusy(false);
    if (error || !data?.ok) { setMsg({ text: payoutError(data?.error, error?.message), bad: true }); return; }
    await onChanged();
  };
  const fileBtn = (label: ReactNode, cls: string) => (
    <label className={`inline-flex min-h-11 cursor-pointer items-center justify-center rounded-xl px-4 text-center font-semibold ${cls} ${busy ? "pointer-events-none opacity-60" : ""}`}>
      {label}
      <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void markPaid(f); }} />
    </label>
  );

  return (
    <div className="space-y-2 rounded-xl border-2 border-[#e3b23c] bg-[#fffaf0] p-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="font-bold text-[#0a1f4d]">ค่าตอบแทน {formatBaht(it.amount)} บาท</p>
        <Link href={docsLink} className="text-sm font-semibold text-[#0b3f86] underline">{it.doc_no} · เปิดเอกสาร →</Link>
      </div>
      <div className="flex flex-wrap gap-1.5"><Chip group="doc" value={it.doc_status} /><Chip group="receipt" value={it.receipt_status} /><Chip group="pay" value={it.pay_status} /></div>
      {miss.length === 0
        ? <p className="text-sm font-semibold text-[#17643a]">✓ ส่งเอกสารครบแล้ว{it.doc_status === "review" || it.receipt_status === "review" ? " · รอตรวจที่หน้าเอกสารการรับเงิน" : ""}</p>
        : <p className="text-sm font-bold text-[#a1251b]">ยังขาด: {miss.map((k) => MISSING_LABEL[k as keyof typeof MISSING_LABEL]).join(" · ")}</p>}
      {paid ? (
        <div className="space-y-2">
          <p className="rounded-lg border-2 border-[#7cc49a] bg-[#eefaf2] px-3 py-2 text-sm font-semibold text-[#17643a]">✓ โอนแล้ว {formatBaht(it.paid_amount ?? it.amount)} บาท · {thaiDate(it.paid_on)}</p>
          {it.transfer_proof_path ? <SignedFile path={it.transfer_proof_path} label="สลิปการโอน" /> : <p className="text-sm text-[#7a540c]">ยังไม่ได้แนบสลิป</p>}
          <div className="flex flex-wrap gap-2">
            {fileBtn(it.transfer_proof_path ? "🔄 เปลี่ยนสลิป" : "📎 แนบสลิป", "border-2 border-dashed border-[#0b4f9e] bg-white text-[#0b3f86]")}
            <button type="button" disabled={busy} onClick={() => void undo()} className="min-h-11 rounded-xl border-2 border-[#c9d6ea] bg-white px-3 text-sm">ยกเลิกโอนแล้ว</button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          {fileBtn(busy ? "กำลังบันทึก…" : "💸 โอนแล้ว + แนบสลิป", "bg-[#0b3f86] text-white")}
          <button type="button" disabled={busy} onClick={() => void markPaid()} className="min-h-11 rounded-xl border-2 border-[#0b3f86] bg-white px-4 font-semibold text-[#0b3f86] disabled:opacity-60">โอนแล้ว (ยังไม่มีสลิป)</button>
        </div>
      )}
      {msg && <p role={msg.bad ? "alert" : "status"} className={`rounded-lg px-3 py-2 text-sm font-semibold ${msg.bad ? "bg-[#fff1f1] text-[#7d1d15]" : "bg-[#e7f6ec] text-[#1e7b3c]"}`}>{msg.text}</p>}
    </div>
  );
}
