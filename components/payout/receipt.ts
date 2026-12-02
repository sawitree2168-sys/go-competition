// ใบรับเงิน A4 (แนวตั้ง) วาดบน canvas ด้วยฟอนต์ Prompt → PDF หรือพิมพ์
// ช่องวันที่รับเงินจริงและลายมือชื่อเว้นว่างเสมอ: ระบบไม่สร้างลายมือชื่อแทนผู้รับ และการดาวน์โหลดไม่ได้แปลว่ารับเงินแล้ว
import { KIND_LABEL, METHOD_LABEL, PRIVACY_NOTE, bahtText, formatBaht } from "@/lib/payout-docs.mjs";

export type ReceiptItem = {
  doc_no: string; kind: "referee" | "prize"; title: string; detail: string | null; amount: number; tournament: string; event_date: string | null;
  id_name: string | null; address: string | null; phone: string | null; method: "cash" | "transfer" | null;
  bank_name: string | null; account_name: string | null; account_no: string | null;
  guardian: boolean; guardian_name: string | null; guardian_relation: string | null;
};

const W = 1654, H = 2339; // A4 at 200 dpi
const NAVY = "#0b3f86", GOLD = "#c9971f", INK = "#14213d", MUTED = "#5b6f88", LINE = "#9fb4d3";

let fontsReady: Promise<unknown> | null = null;
const ensureFonts = () => (fontsReady ??= Promise.all(["400", "500", "600", "700"].map((w) => document.fonts.load(`${w} 40px Prompt`, "ใบรับเงินABC123"))).catch(() => null));

const font = (w: number, px: number) => `${w} ${px}px Prompt, "Noto Sans Thai", sans-serif`;
const thaiDate = (d: string | null) => (d ? new Date(`${d.slice(0, 10)}T00:00:00+07:00`).toLocaleDateString("th-TH", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Bangkok" }) : "");

/** Wraps text to the width; returns the y after the last line. */
function wrap(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, max: number, lh: number, maxLines = 3) {
  const lines: string[] = [];
  let line = "";
  for (const ch of Array.from(text)) {
    const test = line + ch;
    if (ctx.measureText(test).width > max && line) { lines.push(line); line = ch; } else line = test;
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) { lines.length = maxLines; lines[maxLines - 1] = lines[maxLines - 1].slice(0, -1) + "…"; }
  for (const l of lines) { ctx.fillText(l, x, y); y += lh; }
  return y;
}

function dots(ctx: CanvasRenderingContext2D, x1: number, x2: number, y: number) {
  ctx.save(); ctx.strokeStyle = LINE; ctx.setLineDash([3, 7]); ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(x1, y); ctx.lineTo(x2, y); ctx.stroke(); ctx.restore();
}

export async function drawReceipt(canvas: HTMLCanvasElement, it: ReceiptItem) {
  await ensureFonts();
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, W, H);
  const L = 130, R = W - 130;

  // header band
  ctx.fillStyle = NAVY; ctx.fillRect(0, 0, W, 210);
  ctx.fillStyle = GOLD; ctx.fillRect(0, 210, W, 12);
  ctx.fillStyle = "#fff"; ctx.textBaseline = "alphabetic";
  ctx.font = font(700, 76); ctx.fillText("ใบรับเงิน", L, 125);
  ctx.font = font(500, 34); ctx.fillStyle = "#f3d27a"; ctx.fillText("GO TOURNAMENT", L, 178);
  ctx.textAlign = "right"; ctx.fillStyle = "#fff";
  ctx.font = font(500, 32); ctx.fillText("เลขที่เอกสาร", R, 100);
  ctx.font = font(700, 44); ctx.fillText(it.doc_no, R, 158);
  ctx.textAlign = "left";

  let y = 320;
  const row = (label: string, value: string, bold = false) => {
    ctx.font = font(500, 34); ctx.fillStyle = MUTED; ctx.fillText(label, L, y);
    ctx.font = font(bold ? 600 : 400, 36); ctx.fillStyle = INK;
    y = wrap(ctx, value || "—", L + 330, y, R - L - 330, 54) + 14;
  };
  row("ชื่องาน", it.title, true);
  if (it.tournament && it.tournament !== it.title) row("รายการแข่งขัน", it.tournament);
  if (it.event_date) row("วันที่แข่งขัน", thaiDate(it.event_date));
  row("ชื่อผู้รับเงิน", it.id_name ?? "", true);
  row("ที่อยู่", it.address ?? "");
  row("เบอร์โทรศัพท์", it.phone ?? "");
  if (it.guardian) row("ผู้ปกครองรับแทน", `${it.guardian_name ?? ""}${it.guardian_relation ? ` (${it.guardian_relation})` : ""}`);

  // table
  y += 30;
  const tTop = y, colAmt = R - 380;
  ctx.fillStyle = "#eef4ff"; ctx.fillRect(L, tTop, R - L, 80);
  ctx.strokeStyle = NAVY; ctx.lineWidth = 3; ctx.strokeRect(L, tTop, R - L, 80);
  ctx.font = font(600, 34); ctx.fillStyle = NAVY;
  ctx.fillText("รายการ", L + 30, tTop + 53);
  ctx.textAlign = "right"; ctx.fillText("จำนวนเงิน (บาท)", R - 30, tTop + 53); ctx.textAlign = "left";
  y = tTop + 80 + 66;
  ctx.font = font(600, 36); ctx.fillStyle = INK; ctx.fillText(KIND_LABEL[it.kind], L + 30, y);
  ctx.textAlign = "right"; ctx.fillText(formatBaht(it.amount), R - 30, y); ctx.textAlign = "left";
  y += 56;
  if (it.detail) { ctx.font = font(400, 32); ctx.fillStyle = MUTED; y = wrap(ctx, it.detail, L + 30, y, colAmt - L - 60, 48); }
  y += 20;
  const tBottom = Math.max(y, tTop + 330);
  ctx.strokeRect(L, tTop + 80, R - L, tBottom - tTop - 80);
  ctx.beginPath(); ctx.moveTo(colAmt, tTop); ctx.lineTo(colAmt, tBottom); ctx.stroke();
  // total
  ctx.fillStyle = "#fff7df"; ctx.fillRect(L, tBottom, R - L, 150);
  ctx.strokeStyle = GOLD; ctx.strokeRect(L, tBottom, R - L, 150);
  ctx.font = font(600, 36); ctx.fillStyle = INK; ctx.fillText("รวมเป็นเงิน", L + 30, tBottom + 62);
  ctx.textAlign = "right"; ctx.font = font(700, 44); ctx.fillText(formatBaht(it.amount), R - 30, tBottom + 64); ctx.textAlign = "left";
  ctx.font = font(500, 34); ctx.fillStyle = NAVY; ctx.fillText(`(${bahtText(it.amount)})`, L + 30, tBottom + 122);
  y = tBottom + 150 + 80;

  // payment method (bank details on their own lines so the account number never breaks)
  row("วิธีรับเงิน", it.method ? METHOD_LABEL[it.method] : "—", true);
  if (it.method === "transfer") {
    row("ธนาคาร", it.bank_name ?? "");
    row("ชื่อบัญชี", it.account_name ?? "");
    row("เลขที่บัญชี", it.account_no ?? "", true);
  }
  y += 26;

  // statement + blank date / signatures (never filled in by the system)
  ctx.font = font(400, 36); ctx.fillStyle = INK;
  y = wrap(ctx, "ข้าพเจ้าได้รับเงินตามรายการข้างต้นไว้ถูกต้องครบถ้วนแล้ว", L, y, R - L, 54) + 40;
  ctx.font = font(500, 34); ctx.fillText("วันที่รับเงินจริง", L, y);
  dots(ctx, L + 280, L + 760, y + 6);
  y += 130;
  const sig = (x: number, label: string, name: string) => {
    ctx.font = font(400, 34); ctx.fillStyle = INK; ctx.textAlign = "left";
    ctx.fillText("ลงชื่อ", x, y); dots(ctx, x + 95, x + 430, y + 6); ctx.fillText(label, x + 445, y);
    ctx.textAlign = "center"; ctx.fillStyle = MUTED; ctx.font = font(400, 32);
    ctx.fillText(name ? `( ${name} )` : "( ................................ )", x + 262, y + 58); ctx.textAlign = "left";
  };
  sig(L, "ผู้รับเงิน", it.id_name ?? "");
  // payer signs on the right so the page never runs into the footer
  sig(L + 720, "ผู้จ่ายเงิน", "");
  if (it.guardian) { y += 140; sig(L, "ผู้ปกครองผู้รับแทน", it.guardian_name ?? ""); }

  // footer
  ctx.fillStyle = "#f4f8ff"; ctx.fillRect(0, H - 190, W, 190);
  ctx.fillStyle = GOLD; ctx.fillRect(0, H - 190, W, 6);
  ctx.font = font(500, 30); ctx.fillStyle = NAVY; ctx.fillText(PRIVACY_NOTE, L, H - 118);
  ctx.font = font(400, 28); ctx.fillStyle = MUTED;
  ctx.fillText("ใบรับเงินมีผลเมื่อผู้รับลงนามด้วยตนเอง · การดาวน์โหลดหรือพิมพ์เอกสารไม่ได้แปลว่าได้รับเงินแล้ว", L, H - 66);
}

const fileName = (it: ReceiptItem) => `ใบรับเงิน ${it.doc_no} ${it.id_name ?? ""}.pdf`.replace(/[<>:"/\\|?*]/g, "-");

export async function receiptPdfBlob(it: ReceiptItem): Promise<Blob> {
  const canvas = document.createElement("canvas");
  await drawReceipt(canvas, it);
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  pdf.addImage(canvas.toDataURL("image/jpeg", 0.92), "JPEG", 0, 0, 210, 297);
  return pdf.output("blob");
}

export async function downloadReceipt(it: ReceiptItem) {
  const blob = await receiptPdfBlob(it);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a"); a.href = url; a.download = fileName(it); document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

/** Prints one A4 page (for signing at the venue). */
export async function printReceipt(it: ReceiptItem) {
  const canvas = document.createElement("canvas");
  await drawReceipt(canvas, it);
  const src = canvas.toDataURL("image/png");
  const frame = document.createElement("iframe");
  frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
  document.body.append(frame);
  const doc = frame.contentDocument!;
  doc.open();
  const safeTitle = fileName(it).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  doc.write(`<!doctype html><html><head><title>${safeTitle}</title><style>@page{size:A4;margin:0}html,body{margin:0}img{width:210mm;height:297mm;display:block}</style></head><body><img src="${src}"></body></html>`);
  doc.close();
  const img = doc.querySelector("img")!;
  await new Promise((ok) => { if (img.complete) ok(null); else img.onload = () => ok(null); });
  frame.contentWindow!.focus();
  frame.contentWindow!.print();
  setTimeout(() => frame.remove(), 60000);
}
