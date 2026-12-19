/** One row per athlete with a dan number: gt_dan_exam_by_go_v1. `rounds` is empty when the association published no exam details. */
export type DanExam = { dan_number: number; level: number | null; awarded_year: number | null; announced_on: string | null; rounds: { role: string; name: string; dan: number | null }[] };

/** The first dan number is given for passing 1 dan. When the directory already shows a higher grade, the notice does not say which grade was passed. */
export const danExamLabel = (d: DanExam) => (d.level === 1 ? "1 ดั้ง" : "ระดับดั้ง");

/** Dan step of the exam history: with published rounds always; without them only to finish a kyu exam ladder. */
export const showDanStep = (d: DanExam | null | undefined, kyuExams: number): d is DanExam => !!d && (d.rounds.length > 0 || kyuExams > 0);

/** Gold badge under the name: the highest level passed or certified. Null = no exam on record. */
export function examBadge(d: DanExam | null | undefined, kyu: number | null | undefined): string | null {
  if (d?.rounds.length) return d.level === 1 ? "สอบผ่าน 1 ดั้ง" : "สอบผ่านระดับดั้ง";
  if (d && kyu != null) return `รับรอง${danExamLabel(d).startsWith("1") ? " " : ""}${danExamLabel(d)}`; // dan holder without a published exam: never show a kyu as the highest
  return kyu != null ? `สอบผ่าน ${kyu} คิว` : null;
}

type Db = { rpc: (fn: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: unknown }> };
export async function loadDanExam(db: Db | null | undefined, goId: string): Promise<DanExam | null> {
  try { const r = await db?.rpc("gt_dan_exam_by_go_v1", { p_go_id: goId }); return r && !r.error ? (r.data as DanExam | null) : null; } catch { return null; }
}
