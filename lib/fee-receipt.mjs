// ใบเสร็จรับเงินค่าสมัครแข่งขัน (ผู้จัดออกให้ครู/โรงเรียน/ผู้ปกครอง นำไปเบิก) — A4 แนวตั้ง · ฟอนต์ Sarabun ฝังในไฟล์
// รายชื่อนักกีฬายาวเกินหน้าแรก → ต่อหน้าถัดไปพร้อมหัวตาราง · ลายเซ็นผู้รับเงิน: รูปที่เซ็นออนไลน์ (ถ้ามี) หรือเว้นว่างให้เซ็นเอง
// Runs in the browser and in Node (tests): pass the jsPDF class and the two Sarabun fonts as base64.
import { thaiLongDate, thaiMarks } from "./payout-receipt.mjs";
import { bahtText, formatBaht } from "./payout-docs.mjs";

const NAVY = [11, 63, 134], GOLD = [201, 151, 31], INK = [20, 33, 61], MUTED = [91, 111, 136], LINE = [159, 180, 211], SOFT = [238, 244, 255], CREAM = [255, 247, 223], DEEP = [10, 47, 110], GREEN = [18, 107, 44], BROWN = [92, 67, 12];
const PT = 0.352778;
const L = 20, R = 190;

export const ISSUED_TO = { school: "โรงเรียน / สถาบัน", teacher: "ครู", parent: "ผู้ปกครอง", other: "อื่น ๆ" };
export const PAY_METHOD = { cash: "เงินสด", transfer: "โอนเงิน" };

/** รวมยอดจากรายการนักกีฬา + รายการอื่น (ทศนิยม 2 ตำแหน่ง) */
export function feeTotal(r) {
  const sum = [...(r.lines ?? []), ...(r.extras ?? [])].reduce((n, l) => n + (Number(l.amount) || 0), 0);
  return Math.round(sum * 100) / 100;
}

/** ช่องที่ยังขาดก่อนออกใบเสร็จได้ */
export function feeMissing(r) {
  const miss = [];
  if (!String(r.payer_name ?? "").trim()) miss.push("ได้รับเงินจาก");
  if (!(r.lines ?? []).length && !(r.extras ?? []).length) miss.push("รายการ");
  if (!(feeTotal(r) > 0)) miss.push("จำนวนเงิน");
  if (!r.paid_on) miss.push("วันที่รับเงิน");
  if (!PAY_METHOD[r.method]) miss.push("วิธีชำระ");
  if (!String(r.receiver_name ?? "").trim()) miss.push("ชื่อผู้รับเงิน");
  return miss;
}

/** คนไม่ซ้ำชื่อ: สมัคร 2 รุ่น = 2 รายการ แต่ 1 คน */
export const feePeople = (r) => new Set((r.lines ?? []).map((l) => String(l.name ?? "").trim())).size;

export const feeReceiptFileName = (r) => `ใบเสร็จรับเงิน ${r.receipt_no ?? ""} ${r.payer_name ?? ""}`.trim().replace(/[<>:"/\\|?*]/g, "-") + ".pdf";

/**
 * @param {{ jsPDF: any, regular: string, bold: string }} env
 * @param {object} r receipt: receipt_no, issue_date, payer_name, payer_address, paid_by, issued_to, event_title, event_date, venue,
 *   lines [{name, division, amount}], extras [{label, amount}], paid_on, method, note, receiver_org, receiver_detail, receiver_name, receiver_title,
 *   signature {data, w, h} (PNG/JPEG data URL, optional), signed_on
 */
export function buildFeeReceiptPdf(env, r) {
  const pdf = new env.jsPDF({ orientation: "portrait", unit: "mm", format: "a4", compress: true });
  pdf.addFileToVFS("Sarabun-Regular.ttf", env.regular); pdf.addFont("Sarabun-Regular.ttf", "Sarabun", "normal");
  pdf.addFileToVFS("Sarabun-Bold.ttf", env.bold); pdf.addFont("Sarabun-Bold.ttf", "Sarabun", "bold");
  pdf.setProperties({ title: `ใบเสร็จรับเงิน ${r.receipt_no ?? ""}`, subject: "ค่าสมัครเข้าร่วมการแข่งขัน", creator: "GO TOURNAMENT" });

  const font = (size, bold) => { pdf.setFont("Sarabun", bold ? "bold" : "normal"); pdf.setFontSize(size); };
  const width = (s, size, bold) => { font(size, bold); return pdf.getTextWidth(thaiMarks(String(s ?? "")).plain); };
  const text = (s, x, y, { size = 12, bold = false, c = INK, align = "left", maxW = 0 } = {}) => {
    let str = String(s ?? "");
    if (!str) return;
    if (maxW) while (width(str, size, bold) > maxW && str.length > 2) str = str.slice(0, -2) + "…";
    font(size, bold); pdf.setTextColor(c[0], c[1], c[2]);
    const { plain, moved } = thaiMarks(str);
    const w = pdf.getTextWidth(plain);
    const x0 = align === "right" ? x - w : align === "center" ? x - w / 2 : x;
    pdf.text(plain, x0, y);
    const unit = (size * PT) / 1000;
    for (const mk of moved) pdf.text(mk.ch, x0 + pdf.getTextWidth(plain.slice(0, mk.index)) + mk.dx * unit, y - mk.dy * unit);
  };
  const hr = (y, c = LINE, w = 0.3, x1 = L, x2 = R) => { pdf.setDrawColor(c[0], c[1], c[2]); pdf.setLineWidth(w); pdf.line(x1, y, x2, y); };
  const dotted = (x1, x2, y) => { pdf.setDrawColor(LINE[0], LINE[1], LINE[2]); pdf.setLineWidth(0.3); pdf.setLineDashPattern([0.6, 1.2], 0); pdf.line(x1, y, x2, y); pdf.setLineDashPattern([], 0); };
  const box = (x, y, w, h, fill, stroke, lw = 0.4) => {
    if (fill) pdf.setFillColor(fill[0], fill[1], fill[2]);
    if (stroke) { pdf.setDrawColor(stroke[0], stroke[1], stroke[2]); pdf.setLineWidth(lw); }
    pdf.rect(x, y, w, h, fill && stroke ? "FD" : fill ? "F" : "S");
  };
  const check = (x, yy, on) => {
    box(x, yy - 3.6, 4, 4, null, INK, 0.35);
    if (on) { pdf.setDrawColor(INK[0], INK[1], INK[2]); pdf.setLineWidth(0.6); pdf.line(x + 0.8, yy - 1.6, x + 1.7, yy - 0.5); pdf.line(x + 1.7, yy - 0.5, x + 3.4, yy - 3.1); }
  };
  const frame = () => { box(12, 12, 186, 273, null, NAVY, 0.8); box(13.6, 13.6, 182.8, 269.8, null, GOLD, 0.3); };

  const lines = r.lines ?? [], extras = r.extras ?? [];
  const total = feeTotal(r);
  const rows = [...lines.map((l) => ({ name: l.name, division: l.division, amount: l.amount })), ...extras.map((e) => ({ name: e.label, division: "", amount: e.amount, extra: true }))];
  const ROW = 7.2, cNo = L + 13, cDiv = 114, cAmt = R - 32;

  // ── page header (every page) ──
  const header = (first) => {
    frame();
    // navy band with a gold edge, two Go stones and the receipt number
    box(13.6, 13.6, 182.8, 25, DEEP, null);
    box(13.6, 38.6, 182.8, 1.4, GOLD, null);
    pdf.setFillColor(12, 14, 20); pdf.setDrawColor(120, 140, 180); pdf.setLineWidth(0.25); pdf.circle(25, 25, 5.2, "FD");
    pdf.setFillColor(250, 250, 250); pdf.circle(32, 28, 5.2, "FD");
    text("ใบเสร็จรับเงิน", 41, 26.5, { size: 23, bold: true, c: [255, 255, 255] });
    text("RECEIPT · ค่าสมัครแข่งขันหมากล้อม", 41.3, 33.5, { size: 11, bold: true, c: [255, 224, 154] });
    text("เลขที่", 190, 21.5, { size: 10.5, c: [199, 214, 242], align: "right" });
    text(r.receipt_no ?? "", 190, 28, { size: 15, bold: true, c: [255, 255, 255], align: "right" });
    text(r.issue_date ? thaiLongDate(r.issue_date) : "", 190, 34.3, { size: 11.5, c: [255, 224, 154], align: "right" });
    if (!first) { text("(ต่อ)", R, 47.5, { size: 10.5, c: MUTED, align: "right" }); }
    // receiver (the organiser) under the title
    text(r.receiver_org ?? "", L, 47.5, { size: 13.5, bold: true, c: NAVY });
    if (r.receiver_detail) text(r.receiver_detail, L, 53, { size: 10.5, c: MUTED, maxW: 165 });
    hr(56, GOLD, 0.5);
  };

  header(true);
  let y = 64;
  const LBL = 34;
  const row = (label, value, { bold = false, size = 12.5 } = {}) => {
    text(label, L, y, { size: 11, c: MUTED });
    if (value) text(value, L + LBL, y, { size, bold, maxW: R - L - LBL }); else dotted(L + LBL, R, y + 0.8);
    y += 7.4;
  };
  row("ได้รับเงินจาก", r.payer_name, { bold: true, size: 13.5 });
  if (r.payer_address) row("ที่อยู่", r.payer_address, { size: 11.5 });
  if (r.paid_by) row("ชำระโดย", r.paid_by, { bold: true });
  row("รายการแข่งขัน", r.event_title, { bold: true });
  row("วันที่แข่งขัน", [r.event_date ? thaiLongDate(r.event_date) : "", r.venue ? `ณ ${r.venue}` : ""].filter(Boolean).join(" "));
  y += 1;

  // ── table ──
  const tableHead = (yy) => {
    box(L, yy, R - L, 9, SOFT, NAVY, 0.5);
    text("ลำดับ", L + 6.5, yy + 6.3, { size: 11, bold: true, c: NAVY, align: "center" });
    text("รายการ / ชื่อ–นามสกุลนักกีฬา", cNo + 3, yy + 6.3, { size: 11, bold: true, c: NAVY });
    text("รุ่นที่สมัคร", cDiv + 3, yy + 6.3, { size: 11, bold: true, c: NAVY });
    text("จำนวนเงิน (บาท)", R - 3, yy + 6.3, { size: 11, bold: true, c: NAVY, align: "right" });
    return yy + 9;
  };
  const closeTable = (top, bottom) => {
    box(L, top, R - L, bottom - top, null, NAVY, 0.5);
    pdf.setDrawColor(NAVY[0], NAVY[1], NAVY[2]); pdf.setLineWidth(0.3);
    pdf.line(cNo, top - 9, cNo, bottom); pdf.line(cDiv, top - 9, cDiv, bottom); pdf.line(cAmt, top - 9, cAmt, bottom);
  };
  const FOOT_NEED = 92; // totals + payment + signature block
  let top = tableHead(y), ry = top;
  let page = 1;
  rows.forEach((it, k) => {
    const last = k === rows.length - 1;
    const limit = last ? 277 - FOOT_NEED : 262;
    if (ry + ROW > limit) {
      closeTable(top, ry);
      text(`มีต่อหน้าถัดไป`, R, ry + 6, { size: 10, c: MUTED, align: "right" });
      footer(page); pdf.addPage("a4", "portrait"); page++;
      header(false); top = tableHead(62); ry = top;
    }
    if (k % 2 === 1) box(L, ry, R - L, ROW, [248, 250, 255], null);
    text(String(k + 1), L + 6.5, ry + 5.1, { size: 11.5, align: "center" });
    text(it.name, cNo + 3, ry + 5.1, { size: 11.5, bold: !it.extra, maxW: cDiv - cNo - 5 });
    let ds = 11; while (ds > 8.5 && width(it.division, ds) > cAmt - cDiv - 5) ds -= 0.5; // "(ลด 200)" must stay readable
    text(it.division, cDiv + 3, ry + 5.1, { size: ds, c: MUTED, maxW: cAmt - cDiv - 5 });
    text(formatBaht(it.amount), R - 3, ry + 5.1, { size: 11.5, align: "right" });
    ry += ROW;
  });
  if (!rows.length) { text("— ยังไม่มีรายการ —", 105, ry + 6, { size: 11, c: MUTED, align: "center" }); ry += 10; }
  closeTable(top, ry);

  // ── totals ──
  box(L, ry, R - L, 9, null, NAVY, 0.5); pdf.line(cAmt, ry, cAmt, ry + 9);
  text(`รวม ${lines.length ? `นักกีฬา ${feePeople(r)} คน${feePeople(r) < lines.length ? ` (${lines.length} รุ่น)` : ""}` : ""}${lines.length && extras.length ? " และรายการอื่น" : ""}`, L + 4, ry + 6.3, { size: 11, c: MUTED });
  text("รวมเป็นเงิน", cAmt - 3, ry + 6.3, { size: 12.5, bold: true, align: "right" });
  text(formatBaht(total), R - 3, ry + 6.3, { size: 13, bold: true, c: NAVY, align: "right" });
  box(L, ry + 9, R - L, 9, CREAM, GOLD, 0.5);
  text("จำนวนเงินตัวอักษร", L + 4, ry + 15.3, { size: 11, c: BROWN });
  text(`( ${bahtText(total)} )`, R - 3, ry + 15.3, { size: 12.5, bold: true, c: BROWN, align: "right" });
  y = ry + 27;

  // ── payment ──
  text("ชำระเงินโดย", L, y, { size: 11, c: MUTED });
  check(L + LBL, y, r.method === "cash"); text("เงินสด", L + LBL + 6, y, { size: 12.5, bold: r.method === "cash" });
  check(L + LBL + 28, y, r.method === "transfer"); text("โอนเงินเข้าบัญชี", L + LBL + 34, y, { size: 12.5, bold: r.method === "transfer" });
  text("เมื่อวันที่", 128, y, { size: 11, c: MUTED });
  if (r.paid_on) text(thaiLongDate(r.paid_on), 145, y, { size: 12, bold: true, maxW: R - 145 }); else dotted(145, R, y + 0.8);
  y += 8;
  if (r.note) { text("หมายเหตุ", L, y, { size: 11, c: MUTED }); text(r.note, L + LBL, y, { size: 11.5, maxW: R - L - LBL }); y += 8; }

  // ── paid stamp ──
  if (!r.cancelled_at) {
    pdf.setDrawColor(GREEN[0], GREEN[1], GREEN[2]); pdf.setFillColor(238, 250, 242); pdf.setLineWidth(0.9);
    pdf.roundedRect(L, Math.max(y + 26, 246) - 12, 50, 20, 3, 3, "FD"); pdf.setLineWidth(0.3); pdf.roundedRect(L + 1.4, Math.max(y + 26, 246) - 10.6, 47.2, 17.2, 2.2, 2.2, "S");
    text("ชำระเงินแล้ว", L + 25, Math.max(y + 26, 246) - 2, { size: 17, bold: true, c: GREEN, align: "center" });
    text(`${formatBaht(total)} บาท`, L + 25, Math.max(y + 26, 246) + 4.2, { size: 11.5, bold: true, c: GREEN, align: "center" });
  }

  // ── signature (receiver) ──
  const sy = Math.max(y + 26, 246);
  text("ได้รับเงินตามรายการข้างต้นไว้ถูกต้องครบถ้วนแล้ว", 105, sy - 22, { size: 12, align: "center" });
  const cx = 140;
  if (r.signature?.data) {
    const maxW = 46, maxH = 16, k = Math.min(maxW / (r.signature.w || 1), maxH / (r.signature.h || 1));
    const w = (r.signature.w || 1) * k, h = (r.signature.h || 1) * k;
    pdf.addImage(r.signature.data, /^data:image\/png/i.test(r.signature.data) ? "PNG" : "JPEG", cx - w / 2 + 2, sy - h - 0.5, w, h, undefined, "FAST");
  }
  text("ลงชื่อ", cx - 38, sy, { size: 12 });
  dotted(cx - 26, cx + 26, sy + 0.6);
  text("ผู้รับเงิน", cx + 28, sy, { size: 12 });
  if (r.receiver_name) text(`( ${r.receiver_name} )`, cx, sy + 8, { size: 12, align: "center" });
  else { text("(", cx - 26, sy + 8, { size: 12 }); dotted(cx - 23, cx + 23, sy + 8.6); text(")", cx + 25, sy + 8, { size: 12 }); }
  text(r.receiver_title ?? "", cx, sy + 14.5, { size: 11, c: MUTED, align: "center" });
  text(r.signed_on ? `วันที่ ${thaiLongDate(r.signed_on)}` : "", cx, sy + 20.5, { size: 10.5, c: MUTED, align: "center" });

  footer(page);
  // page numbers on every page
  const n = pdf.getNumberOfPages();
  for (let p = 1; p <= n; p++) { pdf.setPage(p); text(`${r.receipt_no ?? ""} · หน้า ${p}/${n}`, 105, 278.5, { size: 9.5, c: MUTED, align: "center" }); }
  return pdf;

  function footer() {
    hr(271, GOLD, 0.4);
    text("ใบเสร็จรับเงินนี้ออกโดยผู้จัดการแข่งขันผ่านระบบ GO TOURNAMENT", 105, 274.8, { size: 9.5, c: MUTED, align: "center" });
  }
}
