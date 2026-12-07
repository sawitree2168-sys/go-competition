// หลักฐานการจ่ายเงิน (ค่าตอบแทนกรรมการ / เงินรางวัล) → PDF A4 สำหรับเก็บและพิมพ์
// หน้า 1: สรุปรายการ + สำเนาบัตร (ครอปแล้ว) + สลิปการโอน · หน้าถัดไป: ใบรับเงินที่ลงนาม เต็มหน้า
// รูปทุกรูปย่อ/ขยายให้พอดีกรอบโดยไม่บิดสัดส่วน และอยู่ห่างขอบกระดาษ ≥ 12 มม. จึงพิมพ์ไม่ตกขอบ
// Runs in the browser and in Node (tests): pass the jsPDF class and the two Sarabun fonts as base64.
import { receiptModel, thaiLongDate, thaiMarks } from "./payout-receipt.mjs";
import { METHOD_LABEL, formatBaht } from "./payout-docs.mjs";

const NAVY = [11, 63, 134], GOLD = [201, 151, 31], INK = [20, 33, 61], MUTED = [91, 111, 136], LINE = [159, 180, 211], SOFT = [238, 244, 255], OK = [23, 100, 58];
const PT = 0.352778;

/** Largest rectangle with the image's aspect ratio that fits inside the box, centred. */
export function fitRect(imgW, imgH, x, y, boxW, boxH) {
  if (!(imgW > 0 && imgH > 0)) throw new Error("invalid_image");
  const s = Math.min(boxW / imgW, boxH / imgH);
  const w = imgW * s, h = imgH * s;
  return { x: x + (boxW - w) / 2, y: y + (boxH - h) / 2, w, h };
}

/** Crop box in 0..1 fractions of the (rotated) image, kept inside the image and at least 5% wide/tall. */
export function clampCrop(c) {
  const MIN = 0.05;
  let x = Math.min(Math.max(Number(c?.x) || 0, 0), 1 - MIN), y = Math.min(Math.max(Number(c?.y) || 0, 0), 1 - MIN);
  let w = Number.isFinite(c?.w) ? c.w : 1, h = Number.isFinite(c?.h) ? c.h : 1;
  w = Math.min(Math.max(w, MIN), 1 - x); h = Math.min(Math.max(h, MIN), 1 - y);
  return { x, y, w, h };
}

export const FULL_CROP = Object.freeze({ x: 0, y: 0, w: 1, h: 1 });

/** Pixel crop in the rotated image for a fractional crop (rotation is 0/90/180/270). */
export function cropPixels(srcW, srcH, rotation, crop) {
  const r = ((rotation % 360) + 360) % 360;
  const W = r % 180 ? srcH : srcW, H = r % 180 ? srcW : srcH;
  const c = clampCrop(crop);
  return { rotW: W, rotH: H, sx: Math.round(c.x * W), sy: Math.round(c.y * H), sw: Math.max(1, Math.round(c.w * W)), sh: Math.max(1, Math.round(c.h * H)) };
}

export const evidenceHeading = (kind) => (kind === "prize" ? "หลักฐานการจ่ายเงินรางวัล" : kind === "staff" ? "หลักฐานการจ่ายค่าตอบแทนสต๊าฟ" : "หลักฐานการจ่ายค่าตอบแทนกรรมการ");
export const evidenceFileName = (it) => `หลักฐานการจ่าย ${it.doc_no} ${it.id_name ?? it.recipient_label ?? ""}`.trim().replace(/[<>:"/\\|?*]/g, "-") + ".pdf";

/** jsPDF A4 + Sarabun + Thai-safe text / framed image helpers (shared by every evidence PDF). */
function makeDoc(env, title) {
  const pdf = new env.jsPDF({ orientation: "portrait", unit: "mm", format: "a4", compress: true });
  pdf.addFileToVFS("Sarabun-Regular.ttf", env.regular); pdf.addFont("Sarabun-Regular.ttf", "Sarabun", "normal");
  pdf.addFileToVFS("Sarabun-Bold.ttf", env.bold); pdf.addFont("Sarabun-Bold.ttf", "Sarabun", "bold");
  pdf.setProperties({ title, creator: "GO TOURNAMENT" });
  const font = (size, bold) => { pdf.setFont("Sarabun", bold ? "bold" : "normal"); pdf.setFontSize(size); };
  const text = (s, x, y, { size = 11.5, bold = false, c = INK, align = "left", maxW = 0 } = {}) => {
    let str = String(s ?? "");
    if (!str) return;
    font(size, bold); pdf.setTextColor(c[0], c[1], c[2]);
    let mk = thaiMarks(str);
    if (maxW) while (pdf.getTextWidth(mk.plain) > maxW && str.length > 2) { str = str.slice(0, -2) + "…"; mk = thaiMarks(str); }
    const w = pdf.getTextWidth(mk.plain);
    const x0 = align === "right" ? x - w : align === "center" ? x - w / 2 : x;
    pdf.text(mk.plain, x0, y);
    const unit = (size * PT) / 1000;
    for (const k of mk.moved) pdf.text(k.ch, x0 + pdf.getTextWidth(mk.plain.slice(0, k.index)) + k.dx * unit, y - k.dy * unit);
  };
  const rect = (x, y, w, h, fill, stroke, lw = 0.4) => {
    if (fill) pdf.setFillColor(fill[0], fill[1], fill[2]);
    if (stroke) { pdf.setDrawColor(stroke[0], stroke[1], stroke[2]); pdf.setLineWidth(lw); }
    pdf.rect(x, y, w, h, fill && stroke ? "FD" : fill ? "F" : "S");
  };
  const image = (img, x, y, w, h) => {
    const r = fitRect(img.w, img.h, x, y, w, h);
    const fmt = /^data:image\/png/i.test(img.data) ? "PNG" : "JPEG";
    pdf.addImage(img.data, fmt, r.x, r.y, r.w, r.h, undefined, "FAST");
    rect(r.x, r.y, r.w, r.h, null, LINE, 0.25);
    return r;
  };
  return { pdf, text, rect, image };
}

/**
 * @param {{ jsPDF: any, regular: string, bold: string }} env
 * @param {object} item payout item
 * @param {{ idCopy?: Img|null, slip?: Img|null, receipt?: Img[] }} imgs  Img = { data: dataURL (jpeg/png), w, h }
 * @param {{ printedAt?: Date }} [opt]
 */
export function buildEvidencePdf(env, item, imgs, opt = {}) {
  const m = receiptModel(item);
  const heading = evidenceHeading(item.kind);
  const { pdf, text, rect, image } = makeDoc(env, `${heading} ${m.docNo}`);

  const printed = opt.printedAt ?? new Date();
  const printedText = `พิมพ์เมื่อ ${printed.toLocaleString("th-TH", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Bangkok" })}`;
  const receipts = (imgs.receipt ?? []).filter(Boolean);
  const total = 1 + receipts.length;
  const footer = (n) => {
    pdf.setDrawColor(GOLD[0], GOLD[1], GOLD[2]); pdf.setLineWidth(0.4); pdf.line(16, 279, 194, 279);
    text(`${m.docNo} · ${m.eventTitle}`, 16, 284.5, { size: 8.5, c: MUTED, maxW: 120 });
    text(`${printedText} · หน้า ${n}/${total}`, 194, 284.5, { size: 8.5, c: MUTED, align: "right" });
  };

  // ── page 1: summary + ID copy + slip ──
  rect(10, 10, 190, 265, null, NAVY, 0.7);
  text(heading, 16, 22, { size: 20, bold: true, c: NAVY });
  text(m.docNo, 194, 21.5, { size: 13, bold: true, c: NAVY, align: "right" });
  pdf.setDrawColor(NAVY[0], NAVY[1], NAVY[2]); pdf.setLineWidth(0.5); pdf.line(16, 26, 194, 26);

  const paid = item.pay_status === "paid";
  const rows = [
    ["ชื่องาน", m.eventTitle],
    [m.detailLabel, m.lineDetail],
    ["ผู้รับเงิน", m.recipient.name || item.recipient_label || ""],
    ...(m.guardian ? [["ผู้รับเงินแทน", `${m.guardian.name} (${m.guardian.relation})`]] : []),
    ["โทรศัพท์", m.recipient.phone],
    ["วิธีรับเงิน", m.method === "transfer" && m.bank ? `โอนเงิน · ${m.bank.name}` : m.methodLabel],
    ...(m.method === "transfer" && m.bank ? [["บัญชี", `${m.bank.accountNo} · ${m.bank.accountName}`]] : []),
    ["ผู้จ่ายเงิน", m.payer.name],
  ];
  let y = 33;
  for (const [k, v] of rows) { text(k, 16, y, { size: 10.5, c: MUTED }); text(v || "—", 50, y, { size: 11.5, bold: k === "ผู้รับเงิน", maxW: 92 }); y += 6; }

  // amount + payment box (right)
  rect(146, 30, 48, 40, SOFT, NAVY, 0.5);
  text("จำนวนเงิน (บาท)", 170, 36, { size: 9.5, c: MUTED, align: "center" });
  text(m.amount, 170, 45, { size: 17, bold: true, c: NAVY, align: "center" });
  text(`(${m.amountWords})`, 170, 51, { size: 8.5, c: MUTED, align: "center", maxW: 45 });
  if (paid) {
    text("จ่ายแล้ว", 170, 58.5, { size: 12, bold: true, c: OK, align: "center" });
    text(item.paid_on ? thaiLongDate(item.paid_on) : "", 170, 63.5, { size: 9.5, c: INK, align: "center" });
    text(`${formatBaht(item.paid_amount ?? item.amount)} บาท · ${item.paid_method ? METHOD_LABEL[item.paid_method] : ""}`, 170, 68, { size: 9, c: MUTED, align: "center", maxW: 45 });
  } else {
    text("ยังไม่บันทึกจ่าย", 170, 60, { size: 11.5, bold: true, c: [161, 37, 27], align: "center" });
  }

  const top = Math.max(y + 2, 74), bottom = 270;
  const slots = [["สำเนาบัตรประชาชน (ลงนามรับรอง)", imgs.idCopy], ["สลิปการโอนเงิน / ใบเสร็จ", imgs.slip]].filter(([, i]) => i);
  if (!slots.length) {
    text("ไม่มีรูปสำเนาบัตรหรือสลิปในรายการนี้", 105, (top + bottom) / 2, { size: 12, c: MUTED, align: "center" });
  } else {
    // side by side or stacked — whichever shows the pictures bigger
    const gap = 6, n = slots.length, H = bottom - top, label = 7;
    const area = (w, h) => slots.reduce((a, [, i]) => { const r = fitRect(i.w, i.h, 0, 0, w, h); return a + r.w * r.h; }, 0);
    const colW = (178 - gap * (n - 1)) / n, rowH = (H - gap * (n - 1)) / n;
    const stacked = n > 1 && area(178, rowH - label) > area(colW, H - label);
    slots.forEach(([lbl, img], k) => {
      const x = stacked ? 16 : 16 + k * (colW + gap), yy = stacked ? top + k * (rowH + gap) : top;
      const w = stacked ? 178 : colW, h = stacked ? rowH : H;
      text(lbl, x, yy + 4, { size: 10.5, bold: true, c: NAVY, maxW: w });
      image(img, x, yy + label, w, h - label);
    });
  }
  footer(1);

  // ── next pages: signed receipt, full page ──
  receipts.forEach((img, k) => {
    pdf.addPage("a4", "portrait");
    text(`ใบรับเงินที่ลงนามแล้ว · ${m.docNo}${receipts.length > 1 ? ` (${k + 1}/${receipts.length})` : ""}`, 16, 17, { size: 11, bold: true, c: NAVY });
    image(img, 16, 21, 178, 254);
    footer(k + 2);
  });
  return pdf;
}

const safeName = (s) => s.trim().replace(/[<>:"/\\|?*]/g, "-") + ".pdf";
export const idCopyFileName = (it) => safeName(`สำเนาบัตรประชาชน ${it.doc_no} ${it.id_name ?? it.recipient_label ?? ""}`);
export const signedReceiptFileName = (it) => safeName(`ใบรับเงินที่ลงนามแล้ว ${it.doc_no} ${it.id_name ?? it.recipient_label ?? ""}`);

/** รูปที่ผู้รับส่งมา (ครอป/หมุนแล้ว) หน้าละรูป เต็มหน้า A4 + หัวเรื่องเล็ก ๆ บอกว่าเป็นของรายการไหน */
function buildPicturePdf(env, item, pics, title, opt = {}) {
  const list = (pics ?? []).filter(Boolean);
  if (!list.length) throw new Error("no_image");
  const m = receiptModel(item);
  const { pdf, text, image } = makeDoc(env, `${title} ${m.docNo}`);
  const printed = opt.printedAt ?? new Date();
  list.forEach((img, k) => {
    if (k) pdf.addPage("a4", "portrait");
    text(`${title}${list.length > 1 ? ` (${k + 1}/${list.length})` : ""}`, 16, 18, { size: 15, bold: true, c: NAVY });
    text(m.docNo, 194, 18, { size: 11, bold: true, c: NAVY, align: "right" });
    text(`${m.recipient.name || item.recipient_label || ""}${m.guardian ? ` · ผู้รับแทน ${m.guardian.name} (${m.guardian.relation})` : ""} · ${m.eventTitle}`, 16, 24.5, { size: 10, c: MUTED, maxW: 178 });
    pdf.setDrawColor(GOLD[0], GOLD[1], GOLD[2]); pdf.setLineWidth(0.4); pdf.line(16, 27.5, 194, 27.5);
    image(img, 16, 32, 178, 243);
    text(`พิมพ์เมื่อ ${printed.toLocaleString("th-TH", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Bangkok" })}${list.length > 1 ? ` · หน้า ${k + 1}/${list.length}` : ""}`, 194, 284.5, { size: 8.5, c: MUTED, align: "right" });
  });
  return pdf;
}

/** สำเนาบัตรประชาชน → A4 หน้าเดียว */
export const buildIdCopyPdf = (env, item, img, opt = {}) => { if (!img) throw new Error("no_image"); return buildPicturePdf(env, item, [img], "สำเนาบัตรประชาชน", opt); };
/** ใบรับเงินที่ผู้รับลงนามแล้ว (รูปหรือ PDF หลายหน้า) → A4 หน้าละหน้า */
export const buildSignedReceiptPdf = (env, item, imgs, opt = {}) => buildPicturePdf(env, item, imgs, "ใบรับเงินที่ลงนามแล้ว", opt);
