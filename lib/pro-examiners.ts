/** Professional teachers who examine dans but are not athletes: no GO ID, no dan number, no win/loss record.
 * Titles are worded by the owner (28 Dec 2026). Never add one from a guess. */
export type ProExaminer = { slug: string; name: string; keys: string[]; photo: string; rank: string; short: string; role: string; org: string };

export const PRO_EXAMINERS: ProExaminer[] = [
  { slug: "shi-jin-bo", name: "SHI JIN BO", keys: ["SHIJINBO", "JINBOSHI"], photo: "/honor/shi-jinbo.webp",
    rank: "มืออาชีพ 3 ดั้ง (จีน)", short: "มืออาชีพ 3 ดั้ง (จีน) · ผู้ฝึกสอนทีมชาติ",
    role: "ผู้ฝึกสอนนักกีฬาทีมชาติ", org: "สมาคมกีฬาหมากล้อมแห่งประเทศไทย" },
];

/** Exact name only, in either word order (the association writes both). */
export function proExaminer(name: string): ProExaminer | null {
  const key = name.replace(/[\s\u200b-\u200d\ufeff]+/g, "").toUpperCase();
  return PRO_EXAMINERS.find((p) => p.keys.includes(key)) ?? null;
}
