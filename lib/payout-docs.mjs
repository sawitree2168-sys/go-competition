// เอกสารการรับเงิน: labels, Thai baht text, and the evidence wording for ID copies (shared by recipient and organiser pages).

export const PRIVACY_NOTE = "ข้อมูลนี้ใช้สำหรับดำเนินการจ่ายเงินและจัดเก็บหลักฐานของรายการแข่งขัน";
export const BUCKET = "gt-payout-docs";
export const MAX_FILE = 10 * 1024 * 1024;

export const KIND_LABEL = { referee: "ค่าตอบแทนกรรมการ", staff: "ค่าตอบแทนสต๊าฟ", prize: "เงินรางวัลนักกีฬา" };
export const DOC_STATUS = {
  incomplete: { label: "ยังไม่ครบ", tone: "muted" },
  review: { label: "รอตรวจ", tone: "wait" },
  fix: { label: "ต้องแก้ไข", tone: "bad" },
  approved: { label: "ผ่านการตรวจ", tone: "ok" },
};
export const RECEIPT_STATUS = {
  none: { label: "ยังไม่แนบ", tone: "muted" },
  review: { label: "รอตรวจ", tone: "wait" },
  approved: { label: "ผ่านการตรวจ", tone: "ok" },
};
export const PAY_STATUS = {
  unpaid: { label: "ยังไม่จ่าย", tone: "muted" },
  paid: { label: "จ่ายแล้ว", tone: "ok" },
};
export const METHOD_LABEL = { cash: "เงินสด", transfer: "โอนเงิน" };

/** Parts the organiser can send back for a fix (and the server reports as missing). */
export const FIELD_LABEL = {
  id_name: "ชื่อ–นามสกุลตามบัตรประชาชน",
  address: "ที่อยู่",
  phone: "เบอร์โทรศัพท์",
  method: "วิธีรับเงิน",
  bank: "ธนาคาร / ชื่อบัญชี / เลขบัญชี",
  guardian: "ผู้ปกครองรับแทน (ชื่อและความสัมพันธ์)",
  id_copy: "สำเนาบัตรประชาชนที่ลงนาม",
  other: "อื่น ๆ (ดูเหตุผล)",
};

/** Text the recipient writes on the ID copy, per kind of money. */
export function evidenceText(kind, title) {
  const t = String(title ?? "").trim() || "[ชื่องาน]";
  return kind === "referee"
    ? `ใช้เป็นหลักฐานการรับค่าตอบแทนกรรมการ งาน ${t} เท่านั้น`
    : kind === "staff" ? `ใช้เป็นหลักฐานการรับค่าตอบแทนสต๊าฟ งาน ${t} เท่านั้น`
    : `ใช้เป็นหลักฐานการรับเงินรางวัล งาน ${t} เท่านั้น`;
}

export const formatBaht = (n) => Number(n ?? 0).toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const DIGIT = ["", "หนึ่ง", "สอง", "สาม", "สี่", "ห้า", "หก", "เจ็ด", "แปด", "เก้า"];
const PLACE = ["", "สิบ", "ร้อย", "พัน", "หมื่น", "แสน"];

/** 0–999,999 in Thai words (no unit). */
function under1m(n, hasHigher = false) {
  const s = String(n);
  let out = "";
  for (let i = 0; i < s.length; i++) {
    const d = Number(s[i]);
    const pos = s.length - i - 1;
    if (d === 0) continue;
    if (pos === 0 && d === 1 && (s.length > 1 || hasHigher)) out += "เอ็ด";
    else if (pos === 1 && d === 2) out += "ยี่";
    else if (pos === 1 && d === 1) out += "";
    else out += DIGIT[d];
    out += PLACE[pos];
  }
  return out;
}

function intWords(n) {
  if (n === 0) return "ศูนย์";
  const parts = [];
  let rest = n;
  while (rest > 0) { parts.unshift(rest % 1000000); rest = Math.floor(rest / 1000000); }
  return parts.map((p, i) => (p ? under1m(p, i > 0) : "") + (i < parts.length - 1 ? "ล้าน" : "")).join("");
}

/** 1234.5 → "หนึ่งพันสองร้อยสามสิบสี่บาทห้าสิบสตางค์" ; 100 → "หนึ่งร้อยบาทถ้วน". */
export function bahtText(amount) {
  const v = Math.round(Number(amount) * 100);
  if (!Number.isFinite(v) || v < 0) return "";
  const baht = Math.floor(v / 100), satang = v % 100;
  return `${intWords(baht)}บาท${satang ? `${intWords(satang)}สตางค์` : "ถ้วน"}`;
}

/** File extension stored on the server, or null when the type is not allowed. */
export function fileExt(file) {
  const t = String(file?.type ?? "");
  if (t === "application/pdf") return "pdf";
  if (t === "image/png") return "png";
  if (t === "image/webp") return "webp";
  if (t === "image/jpeg" || t === "image/jpg") return "jpg";
  return null;
}

/** Server error code → Thai. */
export function payoutError(code, message) {
  if (!code && /CANCELLED/.test(String(message ?? ""))) code = "CANCELLED";
  if (!code && /payout_items_one_prize_v2/.test(String(message ?? ""))) code = "DUPLICATE_PRIZE";
  return ({
    NOT_YOURS: "รายการนี้ไม่ใช่ของบัญชีนี้",
    LOCKED: "เอกสารผ่านการตรวจแล้ว แก้ไขไม่ได้ · ถ้าต้องแก้ให้แจ้งผู้จัด",
    BAD_FILE: "ไฟล์ไม่ถูกต้อง กรุณาแนบใหม่",
    DOC_NOT_APPROVED: "ต้องให้ผู้จัดตรวจเอกสารผ่านก่อน จึงแนบใบรับเงินได้",
    DUPLICATE_PRIZE: "มีรายการเงินรางวัลของนักกีฬาคนนี้ในงานนี้แล้ว (ยกเลิกรายการเดิมก่อนถ้าจะสร้างใหม่)",
    CANCELLED: "รายการนี้ถูกยกเลิกแล้ว (เลขที่เอกสารนี้จะไม่ถูกนำกลับมาใช้)",
    MISSING: "ข้อมูลผู้รับยังไม่ครบ",
    NOT_ALLOWED: "บัญชีนี้ไม่มีสิทธิ์จัดการรายการของงานนี้",
    NEED_REASON: "กรุณาระบุเหตุผลที่ส่งกลับให้แก้ไข",
    NEED_DATE_AMOUNT: "กรุณาระบุวันที่และจำนวนเงินที่จ่าย",
    NOT_REFEREE: "คนนี้ไม่ได้เป็นกรรมการของงานนี้",
    NO_ATHLETE: "ไม่พบนักกีฬา",
    AMOUNT: "จำนวนเงินไม่ถูกต้อง",
    TITLE: "กรุณาระบุชื่องาน",
    NOT_SUBMITTED: "ผู้รับยังไม่ได้ส่งเอกสาร",
    NO_RECEIPT: "ยังไม่มีใบรับเงินที่ลงนาม",
    SIGNED_OUT: "กรุณาเข้าสู่ระบบก่อน",
  })[code] ?? "ทำรายการไม่สำเร็จ กรุณาลองใหม่";
}
