/**
 * ใบเหลือง (ครูเล็ก 28 Dec 2026) — docs/YELLOW_CARDS.md. Counted per athlete per division, across rounds, 3 at most.
 * The site only records and shows the cards: it never takes points off and never changes a result. The referee decides.
 */
export const MAX_CARDS = 3;
/** Warnings named in the association's rules (กติกาหมากล้อม สมาคมกีฬาหมากล้อมแห่งประเทศไทย ข้อ 21–45), ones seen most in halls first. */
export const CARD_REASONS = [
  "ใช้โทรศัพท์ในสนามแข่ง (ข้อ 45)",
  "รบกวนสมาธิหรือก่อความวุ่นวาย (ข้อ 42)",
  "คุยเรื่องเกมหรือรับความช่วยเหลือ (ข้อ 32)",
  "หยิบหมากที่วางแล้วออก (ข้อ 21)",
  "วางหมากพร้อมกดนาฬิกา (ข้อ 23)",
  "ใช้มือคนละข้างวางหมากกับกดนาฬิกา (ข้อ 23)",
  "กดนาฬิกาก่อนเก็บหมากที่กินครบ (ข้อ 24)",
  "เก็บหมากที่กินไม่ครบ หรือหยิบผิดเม็ด (ข้อ 27)",
  "กินโคะคืนทันที (ข้อ 28)",
  "วางหมากที่จุดห้ามวาง (ข้อ 29)",
  "หยุดนาฬิกาโดยไม่มีเหตุ (ข้อ 30)",
];
/** The rules make these a loss at once, not a warning. Shown to the referee as a reminder only. */
export const LOSS_AT_ONCE = ["กดนาฬิกาก่อนวางหมาก (ข้อ 23)", "วางหมากสองตาติดกันโดยคู่ไม่ได้บอกผ่าน (ข้อ 20)", "เจตนาเคลื่อนหมาก (ข้อ 25)", "มาสายเกิน 15 นาที (ข้อ 14)"];

/** What the association's rule says for this card, as a reminder to the referee. */
export const guide = (no) => (no >= 3 ? "ปรับแพ้" : no === 2 ? "หัก 2 คะแนน (หยิบหมาก 2 เม็ดให้ฝ่ายตรงข้าม)" : "ตักเตือน");

/** @param {{on: boolean, cards: any[]} | null | undefined} yellow @param {string} athleteId */
export const cardsOf = (yellow, athleteId) => (yellow?.on ? yellow.cards.filter((c) => c.athlete === athleteId).sort((a, b) => a.no - b.no) : []);

export const CARD_ERRORS = {
  CARDS_OFF: "งานนี้ยังไม่ได้เปิดใช้ใบเหลือง ให้ผู้จัดเปิดที่หน้าจับคู่",
  CARD_REASON: "เลือกหรือพิมพ์เหตุผลก่อน",
  CARD_MAX: "นักกีฬาคนนี้มีใบเหลืองครบ 3 ใบแล้ว",
  CARD_STALE: "มีคนเพิ่มหรือยกเลิกใบเหลืองไปแล้ว ดูจำนวนล่าสุดก่อนกดใหม่",
  CARD_OLD_ROUND: "ออกคู่รอบถัดไปแล้ว จึงแก้ใบเหลืองของรอบนี้ไม่ได้",
  CARD_NOT_LATEST: "ยกเลิกได้เฉพาะใบล่าสุดของนักกีฬาคนนี้",
  MATCH_NOT_FOUND: "ไม่พบโต๊ะนี้ กรุณาโหลดหน้าใหม่",
};
