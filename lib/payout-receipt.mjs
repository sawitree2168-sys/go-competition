// ใบรับเงิน A4: one data model for the web preview and the PDF, so both always show the same number, date and amounts.
// Thai mark placement for the PDF (jsPDF has no Thai shaping): which marks to raise / shift so they don't collide.
import { FIELD_LABEL, KIND_LABEL, METHOD_LABEL, bahtText, formatBaht } from "./payout-docs.mjs";

const MONTHS = ["มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน", "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"];

/** "2026-12-08" → "8 ธันวาคม 2569" (no time zone shifts: the date is a calendar date). */
export function thaiLongDate(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso ?? ""));
  if (!m) return "";
  return `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]} ${Number(m[1]) + 543}`;
}
/** "2026-12-08" → "08/12/2569". */
export function thaiShortDate(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso ?? ""));
  return m ? `${m[3]}/${m[2]}/${Number(m[1]) + 543}` : "";
}

/** Recipient fields the receipt needs (same rule as the server's payout_receipt_missing_v2). The ID copy is not needed. */
export function receiptMissing(it) {
  const miss = [];
  const has = (v) => String(v ?? "").trim() !== "";
  if (!has(it.id_name)) miss.push("id_name");
  if (!has(it.address)) miss.push("address");
  if (String(it.phone ?? "").replace(/[^0-9+]/g, "").length < 9) miss.push("phone");
  if (it.method !== "cash" && it.method !== "transfer") miss.push("method");
  if (it.method === "transfer" && (!has(it.bank_name) || !has(it.account_name) || String(it.account_no ?? "").replace(/\D/g, "").length < 10)) miss.push("bank");
  if (it.guardian && (!has(it.guardian_name) || !has(it.guardian_relation))) miss.push("guardian");
  return miss;
}
export const missingText = (miss) => miss.map((m) => FIELD_LABEL[m] ?? m).join(" · ");

/** Everything printed on the receipt. Signatures are never filled in. */
export function receiptModel(it) {
  const referee = it.kind === "referee" || it.kind === "staff";
  const amount = Number(it.amount ?? 0);
  return {
    docNo: it.doc_no,
    heading: "ใบรับเงิน",
    kindLabel: KIND_LABEL[it.kind] ?? "",
    receiveDate: it.receive_date ? thaiLongDate(it.receive_date) : "",
    receiveDateShort: it.receive_date ? thaiShortDate(it.receive_date) : "",
    workDateLabel: referee ? "วันที่ปฏิบัติงาน" : "วันที่แข่งขัน",
    workDate: it.work_date ? thaiLongDate(it.work_date) : "",
    recipient: { name: it.id_name ?? "", address: it.address ?? "", phone: it.phone ?? "" },
    guardian: it.guardian ? { name: it.guardian_name ?? "", relation: it.guardian_relation ?? "" } : null,
    payer: { name: it.payer_name ?? "", detail: it.payer_detail ?? "", signer: it.payer_signer ?? "" },
    eventTitle: it.title ?? "",
    lineTitle: it.kind === "staff" ? "ค่าตอบแทนการปฏิบัติหน้าที่สต๊าฟ" : referee ? "ค่าตอบแทนการปฏิบัติหน้าที่กรรมการ" : "เงินรางวัลการแข่งขัน",
    lineDetail: it.detail ?? "",
    detailLabel: referee ? "หน้าที่" : "รุ่นแข่งขันและรางวัล",
    amount: formatBaht(amount),
    amountWords: bahtText(amount),
    method: it.method ?? null,
    methodLabel: it.method ? METHOD_LABEL[it.method] : "",
    bank: it.method === "transfer" ? { name: it.bank_name ?? "", accountName: it.account_name ?? "", accountNo: it.account_no ?? "" } : null,
    statement: "ข้าพเจ้าได้รับเงินตามจำนวนข้างต้นไว้ถูกต้องครบถ้วนแล้ว",
    receiverSigner: it.guardian ? (it.guardian_name ?? "") : (it.id_name ?? ""),
    receiverRole: it.guardian ? `ผู้รับเงินแทน (${it.guardian_relation ?? "ผู้ปกครอง"})` : "ผู้รับเงิน",
    footer: "ใบรับเงินมีผลเมื่อผู้รับเงินลงลายมือชื่อด้วยตนเอง · การดาวน์โหลดหรือพิมพ์เอกสารไม่ได้แปลว่าได้รับเงินแล้ว",
    fileName: `ใบรับเงิน ${it.doc_no} ${it.id_name ?? ""}`.trim().replace(/[<>:"/\\|?*]/g, "-") + ".pdf",
  };
}

// ---------- Thai marks for the PDF (Sarabun font units, 1000/em) ----------
const UPPER_VOWEL = new Set(["ั", "ิ", "ี", "ึ", "ื", "็", "ํ"]);
const TONE = new Set(["่", "้", "๊", "๋", "์"]);
const LOWER = new Set(["ุ", "ู", "ฺ"]);
const TALL = new Set(["ป", "ฝ", "ฟ", "ฬ"]); // ป ฝ ฟ ฬ
const DEEP = new Set(["ฎ", "ฏ"]); // ฎ ฏ
const SARA_AM = "ำ";
// raise a tone mark above an upper vowel / ำ (Sarabun: .small sits at 1007 vs 689)
export const RAISE = 318;
// shift upper marks left over ป ฝ ฟ ฬ (Sarabun .narrow vs default left side bearing)
const NARROW = { "ั": -146, "ิ": -139, "ี": -139, "ึ": -139, "ื": -139, "็": -100, "ํ": -222,
  "่": -184, "้": -157, "๊": -104, "๋": -223, "์": -131 };
const DROP = -216; // lower vowels under ฎ ฏ

/**
 * Splits text into what can be drawn as one run and the marks that need moving.
 * Returns { plain, moved: [{ index, ch, dx, dy }] } — index = position in `plain` the mark follows (its base's end);
 * dx/dy in font units (dy > 0 = up).
 */
export function thaiMarks(text) {
  const chars = Array.from(String(text ?? ""));
  let plain = "";
  const moved = [];
  let base = "";
  let upperSeen = false;
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const isMark = UPPER_VOWEL.has(ch) || TONE.has(ch) || LOWER.has(ch);
    if (!isMark) {
      plain += ch;
      if (ch !== SARA_AM) { base = ch; upperSeen = false; }
      continue;
    }
    let dx = 0, dy = 0;
    if (TONE.has(ch) && (upperSeen || chars[i + 1] === SARA_AM)) dy = RAISE;
    if ((UPPER_VOWEL.has(ch) || TONE.has(ch)) && TALL.has(base)) dx = NARROW[ch] ?? 0;
    if (LOWER.has(ch) && DEEP.has(base)) dy = DROP;
    if (UPPER_VOWEL.has(ch)) upperSeen = true;
    if (dx || dy) moved.push({ index: plain.length, ch, dx, dy });
    else plain += ch;
  }
  return { plain, moved };
}
