"use client";
/* eslint-disable @next/next/no-img-element -- private signed images */

import { useEffect, useState } from "react";
import { staffDb } from "@/app/organizer/_lib/staff";
import { BUCKET, DOC_STATUS, PAY_STATUS, RECEIPT_STATUS } from "@/lib/payout-docs.mjs";

export type PayoutItem = {
  id: string; tournament_id: string; tournament: string; event_date: string | null; kind: "referee" | "staff" | "prize"; recipient_label: string;
  title: string; detail: string | null; amount: number; doc_no: string;
  id_name: string | null; address: string | null; phone: string | null; method: "cash" | "transfer" | null;
  bank_name: string | null; account_name: string | null; account_no: string | null;
  guardian: boolean; guardian_name: string | null; guardian_relation: string | null; id_copy_path: string | null; submitted_at: string | null;
  doc_status: "incomplete" | "review" | "fix" | "approved"; doc_note: string | null; fix_fields: string[]; doc_reviewed_at: string | null;
  receipt_status: "none" | "review" | "approved"; receipt_note: string | null; signed_receipt_path: string | null; receipt_by_staff: boolean;
  pay_status: "unpaid" | "paid"; paid_on: string | null; paid_amount: number | null; paid_method: "cash" | "transfer" | null; transfer_proof_path: string | null;
  paid_recorded_at: string | null; go_id: string | null; has_account: boolean;
  payer_name: string | null; payer_detail: string | null; payer_signer: string | null; receive_date: string | null; work_date: string | null;
  receipt_missing: string[]; cancelled_at: string | null; cancel_reason: string | null;
  /** ผู้จัด/แอดมินกรอกหรือแนบหลักฐานแทนผู้รับ */
  filled_by_staff?: boolean; filled_at?: string | null;
  /** โอนแล้วที่หน้า "รางวัล / โอนเงิน" (เงินรางวัลเท่านั้น · มาจากเซิร์ฟเวอร์เมื่อรายการนี้ยังไม่บันทึกจ่าย) */
  prize_transfer?: { paid_at: string; paid_on: string; paid_amount: number | null; slip_path: string | null } | null;
  /** เติมโดย withPrizeTransfer: การจ่ายมาจากหน้ารางวัล · สลิปอยู่ bucket ไหน */
  paid_source?: "payout" | "prize" | null; transfer_proof_bucket?: string;
};

export const PRIZE_SLIP_BUCKET = "gt-payment-slips";

/** ใช้ "โอนแล้ว + สลิป" จากหน้ารางวัลเป็นสถานะการจ่าย ถ้ายังไม่ได้บันทึกจ่ายในเอกสารการรับเงินเอง (บันทึกที่นี่มาก่อนเสมอ) */
export function withPrizeTransfer(it: PayoutItem): PayoutItem {
  const pz = it.prize_transfer;
  if (it.pay_status === "paid") return { ...it, paid_source: "payout", transfer_proof_bucket: BUCKET };
  if (!pz || it.kind !== "prize") return { ...it, paid_source: null, transfer_proof_bucket: BUCKET };
  return { ...it, pay_status: "paid", paid_on: pz.paid_on, paid_amount: pz.paid_amount ?? it.amount, paid_method: "transfer",
    transfer_proof_path: pz.slip_path, transfer_proof_bucket: PRIZE_SLIP_BUCKET, paid_recorded_at: pz.paid_at, paid_source: "prize" };
}

const TONE: Record<string, string> = {
  muted: "border-[#c6d3e6] bg-[#f3f6fb] text-[#47607f]",
  wait: "border-[#e3b23c] bg-[#fff6d8] text-[#7a540c]",
  bad: "border-[#e6a3a3] bg-[#fff1f1] text-[#a1251b]",
  ok: "border-[#7cc49a] bg-[#eefaf2] text-[#17643a]",
};

export function Chip({ group, value }: { group: "doc" | "receipt" | "pay"; value: string }) {
  const map = (group === "doc" ? DOC_STATUS : group === "receipt" ? RECEIPT_STATUS : PAY_STATUS) as Record<string, { label: string; tone: string }>;
  const s = map[value] ?? { label: value, tone: "muted" };
  const head = group === "doc" ? "เอกสาร" : group === "receipt" ? "ใบรับเงินลงนาม" : "การจ่ายเงิน";
  return (
    <span className={`inline-flex min-h-8 items-center gap-1 rounded-full border-2 px-2.5 text-sm font-semibold ${TONE[s.tone]}`}>
      <span className="font-medium opacity-80">{head}:</span> {s.label}
    </span>
  );
}

/** Private file opened with a 10-minute link (server checks who may read it). */
export function SignedFile({ path, label, big, bucket = BUCKET }: { path: string | null; label: string; big?: boolean; bucket?: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    if (!path) return;
    staffDb()?.storage.from(bucket).createSignedUrl(path, 600).then(({ data }) => {
      if (!live) return;
      if (data?.signedUrl) setUrl(data.signedUrl); else setFailed(true);
    });
    return () => { live = false; };
  }, [path, bucket]);
  if (!path) return null;
  if (failed) return <p className="text-sm text-[var(--gt-bad)]">เปิด{label}ไม่ได้ (ไม่มีสิทธิ์หรือไฟล์หาย)</p>;
  if (!url) return <p className="text-sm text-[var(--gt-muted)]">กำลังโหลด{label}…</p>;
  if (path.endsWith(".pdf")) return (
    <a href={url} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-xl border-2 border-[#bcd1eb] bg-white px-3 font-semibold text-[#0b4f9e]">📄 เปิด{label} (PDF)</a>
  );
  return (
    <a href={url} target="_blank" rel="noreferrer" className="inline-block">
      <img src={url} alt={label} className={`${big ? "max-h-72 w-full" : "h-28 w-40"} rounded-xl border-2 border-[#bcd1eb] bg-[#f4f8ff] object-contain`} />
      <span className="mt-1 block text-xs text-[var(--gt-muted)]">แตะเพื่อดูขนาดเต็ม</span>
    </a>
  );
}

export const thaiDate = (d: string | null) => (d ? new Date(`${d.slice(0, 10)}T00:00:00+07:00`).toLocaleDateString("th-TH", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Bangkok" }) : "");
