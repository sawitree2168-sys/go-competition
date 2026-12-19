/** ผลสอบวัดระดับฝีมือในทำเนียบคิวสมาคม เช่น "สอบผ่าน 5 K (12/10/2025)", "ผ่าน 3 คิว" — same rule as gt_private.kyu_exam_passes_v1. */
const PASS = /^\s*(?:สอบ)?ผ่าน(?:ระดับ)?\s*(\d{1,2})\s*(?:K|คิว)/i;

/** Kyu passed in an exam, or null when the row is a competition result. @param {string|null|undefined} text */
export function examKyu(text) {
  const n = Number(PASS.exec(text ?? "")?.[1] ?? 0);
  return n >= 1 && n <= 15 ? n : null;
}

/** "CP ALL CUP 2026(11/7/69)" → "CP ALL CUP 2026" @param {string} e */
export const eventName = (e) => e.replace(/\s*\(\s*\d{1,2}\/\d{1,2}\/\d{2,4}\s*\)\s*$/, "").trim();

/**
 * Exams passed, one step per kyu, weakest first (the last one is the highest level passed).
 * A level passed twice keeps its first date. Steps without a real exam are never filled in.
 * @param {{d:string|null,e:string,t:string}[]|null|undefined} results
 * @returns {{kyu:number,date:string|null,event:string}[]}
 */
export function examPasses(results) {
  const best = new Map();
  for (const r of results ?? []) {
    const kyu = examKyu(r.t);
    if (kyu === null) continue;
    const old = best.get(kyu);
    if (!old || (r.d && (!old.date || r.d < old.date))) best.set(kyu, { kyu, date: r.d ?? null, event: eventName(r.e) });
  }
  return [...best.values()].sort((a, b) => b.kyu - a.kyu);
}

/** Level shown on the profile: the latest division's kyu, never weaker than an exam already passed. @param {string|null} label @param {number|null} passed */
export function levelWithExam(label, passed) {
  if (passed == null || /ดั้ง|dan/i.test(label ?? "")) return label;
  const n = Number(/\d+/.exec(label ?? "")?.[0] ?? 99);
  return passed < n ? `${passed} คิว` : label;
}
