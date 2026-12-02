// ใบรับเงิน A4 แนวตั้ง หน้าเดียว · ข้อความจริงด้วยฟอนต์ Sarabun ที่ฝังใน PDF (ค้นหา/คัดลอกได้)
// ทุกอย่างอยู่ในกรอบ 12 มม. จากขอบกระดาษ จึงพิมพ์ได้ไม่ตกขอบ · ลายมือชื่อเว้นว่างเสมอ
// Runs in the browser and in Node (tests): pass the jsPDF class and the two fonts as base64.
import { receiptModel, thaiMarks } from "./payout-receipt.mjs";

const NAVY = [11, 63, 134], GOLD = [201, 151, 31], INK = [20, 33, 61], MUTED = [91, 111, 136], LINE = [159, 180, 211], SOFT = [238, 244, 255], CREAM = [255, 247, 223];
const PT = 0.352778; // mm per point
const L = 20, R = 190; // text area (frame at 12 mm)

/** @param {{ jsPDF: any, regular: string, bold: string }} env  @param {object} item */
export function buildReceiptPdf(env, item) {
  const m = receiptModel(item);
  const pdf = new env.jsPDF({ orientation: "portrait", unit: "mm", format: "a4", compress: true });
  pdf.addFileToVFS("Sarabun-Regular.ttf", env.regular);
  pdf.addFont("Sarabun-Regular.ttf", "Sarabun", "normal");
  pdf.addFileToVFS("Sarabun-Bold.ttf", env.bold);
  pdf.addFont("Sarabun-Bold.ttf", "Sarabun", "bold");
  pdf.setProperties({ title: `ใบรับเงิน ${m.docNo}`, subject: m.kindLabel, creator: "GO TOURNAMENT" });

  const font = (size, bold) => { pdf.setFont("Sarabun", bold ? "bold" : "normal"); pdf.setFontSize(size); };
  const color = (c) => pdf.setTextColor(c[0], c[1], c[2]);
  const width = (s, size, bold) => { font(size, bold); return pdf.getTextWidth(thaiMarks(s).plain); };

  /** Draws one line; Thai marks that would collide are drawn separately at their corrected spot. */
  const text = (s, x, y, { size = 12, bold = false, c = INK, align = "left" } = {}) => {
    const str = String(s ?? "");
    if (!str) return;
    font(size, bold); color(c);
    const { plain, moved } = thaiMarks(str);
    const w = pdf.getTextWidth(plain);
    const x0 = align === "right" ? x - w : align === "center" ? x - w / 2 : x;
    pdf.text(plain, x0, y);
    const unit = (size * PT) / 1000;
    for (const mk of moved) pdf.text(mk.ch, x0 + pdf.getTextWidth(plain.slice(0, mk.index)) + mk.dx * unit, y - mk.dy * unit);
  };

  /** Word-wraps Thai/English text (never splits a word or a syllable cluster). */
  const wrap = (s, maxW, size, bold, maxLines = 3) => {
    const str = String(s ?? "").replace(/\s+/g, " ").trim();
    if (!str) return [];
    const seg = typeof Intl !== "undefined" && Intl.Segmenter ? new Intl.Segmenter("th", { granularity: "word" }) : null;
    const words = seg ? Array.from(seg.segment(str), (x) => x.segment) : str.split(/(\s)/);
    const lines = [];
    let line = "";
    for (const w of words) {
      const test = line + w;
      if (line && width(test.trimEnd(), size, bold) > maxW) { lines.push(line.trim()); line = w.trimStart(); }
      else line = test;
    }
    if (line.trim()) lines.push(line.trim());
    if (lines.length > maxLines) { lines.length = maxLines; lines[maxLines - 1] = `${lines[maxLines - 1].replace(/.$/u, "")}…`; }
    return lines;
  };

  const hr = (y, c = LINE, w = 0.3) => { pdf.setDrawColor(c[0], c[1], c[2]); pdf.setLineWidth(w); pdf.line(L, y, R, y); };
  const dotted = (x1, x2, y) => { pdf.setDrawColor(LINE[0], LINE[1], LINE[2]); pdf.setLineWidth(0.3); pdf.setLineDashPattern([0.6, 1.2], 0); pdf.line(x1, y, x2, y); pdf.setLineDashPattern([], 0); };
  const box = (x, y, w, h, fill, stroke, lw = 0.4) => {
    if (fill) pdf.setFillColor(fill[0], fill[1], fill[2]);
    if (stroke) { pdf.setDrawColor(stroke[0], stroke[1], stroke[2]); pdf.setLineWidth(lw); }
    pdf.rect(x, y, w, h, fill && stroke ? "FD" : fill ? "F" : "S");
  };

  // frame
  box(12, 12, 186, 273, null, NAVY, 0.8);
  box(13.6, 13.6, 182.8, 269.8, null, GOLD, 0.3);

  // header: title + type (left), number + receive date (right)
  text(m.heading, L, 32, { size: 28, bold: true, c: NAVY });
  const kw = width(m.kindLabel, 13, true) + 8;
  box(L, 36.5, kw, 8, CREAM, GOLD, 0.4);
  text(m.kindLabel, L + 4, 42.3, { size: 13, bold: true, c: [92, 67, 12] });

  box(118, 19, 72, 29, SOFT, NAVY, 0.5);
  text("เลขที่เอกสาร", 122, 26, { size: 10.5, c: MUTED });
  text(m.docNo, 186, 26.3, { size: 14, bold: true, c: NAVY, align: "right" });
  pdf.setDrawColor(LINE[0], LINE[1], LINE[2]); pdf.setLineWidth(0.25); pdf.line(122, 31.5, 186, 31.5);
  text("วันที่รับเงิน", 122, 38, { size: 10.5, c: MUTED });
  if (m.receiveDate) text(m.receiveDate, 186, 38.3, { size: 13, bold: true, align: "right" });
  else dotted(145, 186, 38.3);
  if (m.receiveDateShort) text(`(${m.receiveDateShort})`, 186, 44.3, { size: 10, c: MUTED, align: "right" });

  hr(52, NAVY, 0.6);

  // rows
  let y = 61;
  const LBL = 50; // label column width
  const row = (label, value, { bold = false, maxLines = 1, size = 12.5 } = {}) => {
    text(label, L, y, { size: 11.5, c: MUTED });
    const lines = value ? wrap(value, R - L - LBL, size, bold, maxLines) : [];
    if (!lines.length) { dotted(L + LBL, R, y + 0.8); y += 8; return; }
    lines.forEach((ln, k) => text(ln, L + LBL, y + k * 6.4, { size, bold }));
    y += 8 + (lines.length - 1) * 6.4;
  };
  row("ชื่องาน", m.eventTitle, { bold: true, maxLines: 2 });
  row(m.workDateLabel, m.workDate);
  row("ผู้จ่ายเงิน", m.payer.name, { bold: true });
  if (m.payer.detail) row("ที่อยู่ / ติดต่อผู้จ่าย", m.payer.detail, { maxLines: 2, size: 11.5 });
  y += 1; hr(y - 4.5); y += 2;
  row("ผู้รับเงิน (ชื่อ–นามสกุล)", m.recipient.name, { bold: true });
  row("ที่อยู่", m.recipient.address, { maxLines: 3 });
  row("โทรศัพท์", m.recipient.phone);
  if (m.guardian) row("ผู้รับเงินแทน", `${m.guardian.name} (${m.guardian.relation})`);

  // amount table
  y += 2;
  const tTop = y, cNo = L + 14, cAmt = R - 40;
  box(L, tTop, R - L, 9, SOFT, NAVY, 0.5);
  text("ลำดับ", L + 7, tTop + 6.3, { size: 11.5, bold: true, c: NAVY, align: "center" });
  text("รายการ", cNo + 4, tTop + 6.3, { size: 11.5, bold: true, c: NAVY });
  text("จำนวนเงิน (บาท)", R - 4, tTop + 6.3, { size: 11.5, bold: true, c: NAVY, align: "right" });
  let ry = tTop + 16;
  text("1", L + 7, ry, { size: 12.5, align: "center" });
  text(m.lineTitle, cNo + 4, ry, { size: 12.5, bold: true });
  text(m.amount, R - 4, ry, { size: 12.5, bold: true, align: "right" });
  const det = wrap(m.lineDetail ? `${m.detailLabel}: ${m.lineDetail}` : "", cAmt - cNo - 8, 11.5, false, 2);
  det.forEach((ln) => { ry += 6.2; text(ln, cNo + 4, ry, { size: 11.5, c: MUTED }); });
  const tBody = Math.max(ry + 5, tTop + 30);
  box(L, tTop + 9, R - L, tBody - tTop - 9, null, NAVY, 0.5);
  pdf.line(cNo, tTop, cNo, tBody); pdf.line(cAmt, tTop, cAmt, tBody);
  // total + words
  box(L, tBody, R - L, 9, null, NAVY, 0.5);
  pdf.line(cAmt, tBody, cAmt, tBody + 9);
  text("รวมเป็นเงิน", cAmt - 4, tBody + 6.3, { size: 12.5, bold: true, align: "right" });
  text(m.amount, R - 4, tBody + 6.3, { size: 13, bold: true, align: "right" });
  box(L, tBody + 9, R - L, 9, CREAM, GOLD, 0.5);
  text("จำนวนเงินตัวอักษร", L + 4, tBody + 15.3, { size: 11.5, c: [92, 67, 12] });
  text(`( ${m.amountWords} )`, R - 4, tBody + 15.3, { size: 12.5, bold: true, c: [92, 67, 12], align: "right" });
  y = tBody + 28;

  // payment method
  const check = (x, yy, on) => {
    box(x, yy - 3.6, 4, 4, null, INK, 0.35);
    if (on) { pdf.setDrawColor(INK[0], INK[1], INK[2]); pdf.setLineWidth(0.6); pdf.line(x + 0.8, yy - 1.6, x + 1.7, yy - 0.5); pdf.line(x + 1.7, yy - 0.5, x + 3.4, yy - 3.1); }
  };
  text("วิธีรับเงิน", L, y, { size: 11.5, c: MUTED });
  check(L + LBL, y, m.method === "cash"); text("เงินสด", L + LBL + 6, y, { size: 12.5, bold: m.method === "cash" });
  check(L + LBL + 30, y, m.method === "transfer"); text("โอนเงินเข้าบัญชี", L + LBL + 36, y, { size: 12.5, bold: m.method === "transfer" });
  y += 8;
  if (m.bank) {
    row("ธนาคาร", m.bank.name);
    row("ชื่อบัญชี", m.bank.accountName);
    row("เลขที่บัญชี", m.bank.accountNo, { bold: true });
  }

  // statement + signatures (blank — the recipient and payer sign by hand)
  y += 3;
  text(m.statement, 105, y, { size: 12.5, align: "center" });
  const sy = Math.max(y + 22, 238);
  const sig = (cx, role, name) => {
    text("ลงชื่อ", cx - 38, sy, { size: 12 });
    dotted(cx - 26, cx + 16, sy + 0.6);
    text(role, cx + 18, sy, { size: 12 });
    if (name) text(`( ${name} )`, cx, sy + 8, { size: 12, align: "center" });
    else { text("(", cx - 24, sy + 8, { size: 12 }); dotted(cx - 21, cx + 19, sy + 8.6); text(")", cx + 21, sy + 8, { size: 12 }); }
  };
  sig(60, m.receiverRole === "ผู้รับเงิน" ? "ผู้รับเงิน" : "ผู้รับเงินแทน", m.receiverSigner);
  sig(150, "ผู้จ่ายเงิน", m.payer.signer);

  // footer (inside the frame)
  hr(266, GOLD, 0.4);
  text(m.footer, 105, 272, { size: 9.5, c: MUTED, align: "center" });
  text(`${m.docNo} · หน้า 1/1`, 105, 278, { size: 9.5, c: MUTED, align: "center" });
  return pdf;
}
