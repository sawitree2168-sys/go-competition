"use client";
// ใบเสร็จรับเงินค่าสมัคร → PDF ในเบราว์เซอร์ (ฟอนต์ Sarabun ชุดเดียวกับใบรับเงิน)
import { buildFeeReceiptPdf, feeReceiptFileName } from "@/lib/fee-receipt.mjs";
import { loadFonts } from "@/components/payout/receipt";
import { saveFile } from "@/lib/save-file";

export type FeeLine = { registration_id?: string | null; name: string; division: string; amount: number };
export type FeeExtra = { label: string; amount: number };
export type FeeReceipt = {
  id: string; tournament_id: string; receipt_no: string; issued_to: "school" | "teacher" | "parent" | "other";
  payer_name: string; payer_address: string | null; paid_by: string | null; academy_id: string | null; academy_name?: string | null;
  lines: FeeLine[]; extras: FeeExtra[]; total: number; issue_date: string; paid_on: string | null; method: "cash" | "transfer" | null; note: string | null;
  receiver_name: string | null; receiver_title: string | null; signature_data: string | null; signed_on: string | null;
  signed_file_path?: string | null; has_signed_file?: boolean; share_code?: string | null;
  created_at: string; cancelled_at: string | null; cancel_reason: string | null;
  event_title: string; event_date: string | null; venue: string | null; receiver_org: string; receiver_detail: string | null;
};

const imgSize = (src: string) => new Promise<{ w: number; h: number }>((ok) => { const i = new Image(); i.onload = () => ok({ w: i.naturalWidth, h: i.naturalHeight }); i.onerror = () => ok({ w: 3, h: 1 }); i.src = src; });

export async function feeReceiptBlob(r: FeeReceipt): Promise<Blob> {
  const [{ jsPDF }, f] = await Promise.all([import("jspdf"), loadFonts()]);
  const signature = r.signature_data ? { data: r.signature_data, ...(await imgSize(r.signature_data)) } : null;
  return buildFeeReceiptPdf({ jsPDF, ...f }, { ...r, signature }).output("blob") as Blob;
}
export async function downloadFeeReceipt(r: FeeReceipt) { saveFile(await feeReceiptBlob(r), feeReceiptFileName(r)); }
export async function openFeeReceipt(r: FeeReceipt) {
  const win = window.open("", "_blank");
  const url = URL.createObjectURL(await feeReceiptBlob(r));
  if (win) win.location.href = url; else location.href = url;
  setTimeout(() => URL.revokeObjectURL(url), 10 * 60000);
}
