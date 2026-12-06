// ใบรับเงิน A4 → PDF ข้อความจริง ฟอนต์ Sarabun ฝังในไฟล์ (lib/payout-receipt-pdf.mjs วาดเหมือนกันทั้งดาวน์โหลดและพิมพ์)
// ลายมือชื่อเว้นว่างเสมอ: ระบบไม่ลงชื่อแทนใคร และการดาวน์โหลด/พิมพ์ไม่ได้แปลว่ารับเงินแล้ว
import { buildReceiptPdf } from "@/lib/payout-receipt-pdf.mjs";
import { receiptModel } from "@/lib/payout-receipt.mjs";
import { track } from "@/lib/track";

export type ReceiptItem = {
  doc_no: string; kind: "referee" | "prize"; title: string; detail: string | null; amount: number; tournament: string; event_date: string | null;
  id_name: string | null; address: string | null; phone: string | null; method: "cash" | "transfer" | null;
  bank_name: string | null; account_name: string | null; account_no: string | null;
  guardian: boolean; guardian_name: string | null; guardian_relation: string | null;
  payer_name?: string | null; payer_detail?: string | null; payer_signer?: string | null; receive_date?: string | null; work_date?: string | null;
};

let fonts: Promise<{ regular: string; bold: string }> | null = null;
const b64 = async (url: string) => {
  const res = await fetch(url);
  if (!res.ok) throw new Error("font");
  const bytes = new Uint8Array(await res.arrayBuffer());
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};
const loadFonts = () => (fonts ??= Promise.all([b64("/fonts/sarabun/Sarabun-Regular.ttf"), b64("/fonts/sarabun/Sarabun-Bold.ttf")])
  .then(([regular, bold]) => ({ regular, bold }))
  .catch((e) => { fonts = null; throw e; }));

export async function receiptPdfBlob(it: ReceiptItem): Promise<Blob> {
  const [{ jsPDF }, f] = await Promise.all([import("jspdf"), loadFonts()]);
  return buildReceiptPdf({ jsPDF, ...f }, it).output("blob");
}

export async function downloadReceipt(it: ReceiptItem) {
  track("receipt_download");
  const url = URL.createObjectURL(await receiptPdfBlob(it));
  const a = document.createElement("a"); a.href = url; a.download = receiptModel(it).fileName; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

/** Opens the same PDF in a new tab to print at 100% (A4, nothing near the paper edge). The tab is opened first so pop-up blockers allow it. */
export async function printReceipt(it: ReceiptItem) {
  const win = window.open("", "_blank");
  try {
    const url = URL.createObjectURL(await receiptPdfBlob(it));
    if (win) win.location.href = url; else location.href = url;
    setTimeout(() => URL.revokeObjectURL(url), 10 * 60000);
  } catch (e) { win?.close(); throw e; }
}
