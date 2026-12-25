/**
 * Supporter Rank (owner request, 26 Dec 2026). 1 baht = 1 XP, never expires.
 * Separate from company sponsors, Rating Point, kyu/dan level, pairing and results.
 * Same thresholds as gt_private.supporter_level_v1 in gt_supporters_v1.sql — change both together.
 */
export const SUPPORTER_LEVELS = [
  { n: 1, min: 100, name: "GO Supporter", th: "ผู้สนับสนุนหมากล้อม", perk: "แสดงตราในโปรไฟล์", color: "#e8935a" },
  { n: 2, min: 300, name: "GO Builder", th: "ผู้ร่วมสร้างรากฐาน", perk: "เพิ่ม: ขึ้นรายชื่อผู้สนับสนุน", color: "#dfe8f7" },
  { n: 3, min: 500, name: "GO Guardian", th: "ผู้พิทักษ์วงการ", perk: "เพิ่ม: ดาวน์โหลดเกียรติบัตรขอบคุณ", color: "#ffc93c" },
  { n: 4, min: 1000, name: "GO Champion", th: "ผู้ส่งเสริมความสำเร็จ", perk: "เพิ่ม: ชวนร่วมกิจกรรมพิเศษ เมื่อมีจัด", color: "#3d8bff" },
  { n: 5, min: 3000, name: "GO Elite", th: "ผู้ขับเคลื่อนการพัฒนา", perk: "เพิ่ม: ชื่อเด่นในหน้ารายชื่อ", color: "#b45cff" },
  { n: 6, min: 5000, name: "GO Grandmaster", th: "ผู้สร้างความเปลี่ยนแปลง", perk: "เพิ่ม: ขอบคุณในข่าวของเว็บไซต์", color: "#3fe0ff" },
  { n: 7, min: 10000, name: "GO Legend", th: "ผู้สร้างตำนาน", perk: "เพิ่ม: ชื่อกรอบทองในหน้ารายชื่อ", color: "#ff4a5e" },
  { n: 8, min: 20000, name: "GO Legacy", th: "ผู้ส่งต่ออนาคตสู่คนรุ่นใหม่", perk: "เพิ่ม: ชื่อในหอเกียรติยศ", color: "#ffe27a" },
];
export const badgeSrc = (n) => `/supporters/lv${n}.webp`;
export const thb = (n) => Number(n).toLocaleString("en-US");
/** Level reached by this total, or null below 100 baht. */
export const levelFor = (total) => SUPPORTER_LEVELS.filter((l) => l.min <= total).at(-1) ?? null;
/** Next level, what is still missing, and % of its threshold (850 of 1,000 = 85). */
export function progressFor(total) {
  const next = SUPPORTER_LEVELS.find((l) => l.min > total) ?? null;
  return { level: levelFor(total), next, left: next ? next.min - total : 0, percent: next ? Math.floor((total / next.min) * 100) : 100 };
}
/** Coloured light around a badge frame: the higher the level, the wider and stronger. */
export function glowFor(n, size = 1) {
  const c = SUPPORTER_LEVELS[n - 1].color;
  return `0 0 ${Math.round((3 + n * 1.6) * size)}px ${c}, 0 0 ${Math.round((8 + n * 5) * size)}px ${c}${n > 5 ? "cc" : n > 2 ? "99" : "66"}`;
}
