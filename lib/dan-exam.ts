/** One row per athlete with a dan number: gt_dan_exam_by_go_v1. `rounds` is empty when the association published no exam details. */
export type DanExam = { dan_number: number; level: number | null; awarded_year: number | null; announced_on: string | null; rounds: { role: string; name: string; dan: number | null }[] };

/** The association's announcement (three rounds) is always the first dan: every announced player starts at the 1-dan score, 1,100.
 * A higher grade in the directory came later and is shown as the current level, not as the exam passed.
 * Without an announcement we only know the grade the directory certifies today. */
export const danExamLabel = (d: DanExam) => (d.rounds.length ? "1 ดั้ง" : d.level ? `${d.level} ดั้ง` : "ระดับดั้ง");
/** Current grade when it is above the announced 1 dan. */
export const danNow = (d: DanExam) => (d.rounds.length && (d.level ?? 1) > 1 ? d.level : null);

/** Dan step of the exam history: with published rounds always; without them only to finish a kyu exam ladder. */
export const showDanStep = (d: DanExam | null | undefined, kyuExams: number): d is DanExam => !!d && (d.rounds.length > 0 || kyuExams > 0);

/** Gold badge under the name: the highest level passed or certified. Null = no exam on record. */
export function examBadge(d: DanExam | null | undefined, kyu: number | null | undefined): string | null {
  if (d?.rounds.length) return "สอบผ่าน 1 ดั้ง";
  if (d && kyu != null) return `รับรอง ${danExamLabel(d)}`; // dan holder without a published exam: never show a kyu as the highest
  return kyu != null ? `สอบผ่าน ${kyu} คิว` : null;
}

type Db = { rpc: (fn: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: unknown }> };
export async function loadDanExam(db: Db | null | undefined, goId: string): Promise<DanExam | null> {
  try { const r = await db?.rpc("gt_dan_exam_by_go_v1", { p_go_id: goId }); return r && !r.error ? (r.data as DanExam | null) : null; } catch { return null; }
}
