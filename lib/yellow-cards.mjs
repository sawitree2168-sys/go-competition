/**
 * ใบเหลือง (ครูเล็ก 28 Dec 2026) — docs/YELLOW_CARDS.md. Counted per athlete per division, across rounds, 3 at most.
 * The site only records and shows the cards: it never takes points off and never changes a result. The referee decides.
 */
export const MAX_CARDS = 3;
export const CARD_REASONS = ["ส่งเสียงรบกวน", "ใช้โทรศัพท์", "จับหรือขยับหมากผิดกติกา", "กดนาฬิกาผิดกติกา", "มีคนช่วยบอกหมาก"];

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
