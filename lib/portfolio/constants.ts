/** Purposes, education levels and grade choices of the Athlete Portfolio (owner's Google Doc §12, §20). */
export const PURPOSES = [
  { id: "sports_quota", label: "สมัครเรียนต่อด้วยโควตานักกีฬา", cover: "ประกอบการสมัครเรียนต่อด้วยโควตานักกีฬา" },
  { id: "admission", label: "สมัครเรียนทั่วไป", cover: "ประกอบการสมัครเรียนต่อ" },
  { id: "scholarship", label: "ขอทุนการศึกษา", cover: "ประกอบการขอทุนการศึกษา" },
  { id: "tuition_discount", label: "ขอส่วนลดค่าเล่าเรียน", cover: "ประกอบการขอส่วนลดค่าเล่าเรียน" },
  { id: "school_representative", label: "สมัครเป็นตัวแทนสถานศึกษา", cover: "ประกอบการสมัครเป็นตัวแทนสถานศึกษา" },
  { id: "personal", label: "เก็บผลงานส่วนตัว", cover: "แฟ้มสะสมผลงานส่วนตัว" },
] as const;
export type Purpose = (typeof PURPOSES)[number]["id"];

export const EDU_LEVELS = [
  { id: "kindergarten", label: "อนุบาล", cover: "ระดับอนุบาล", grades: ["อ.1", "อ.2", "อ.3"] },
  { id: "primary", label: "ประถมศึกษา", cover: "ระดับประถมศึกษา", grades: ["ป.1", "ป.2", "ป.3", "ป.4", "ป.5", "ป.6"] },
  { id: "lower_secondary", label: "มัธยมศึกษาตอนต้น", cover: "ระดับมัธยมศึกษาตอนต้น", grades: ["ม.1", "ม.2", "ม.3"] },
  { id: "upper_secondary", label: "มัธยมศึกษาตอนปลาย", cover: "ระดับมัธยมศึกษาตอนปลาย", grades: ["ม.4", "ม.5", "ม.6"] },
  { id: "vocational_cert", label: "อาชีวศึกษา ปวช.", cover: "ระดับประกาศนียบัตรวิชาชีพ (ปวช.)", grades: ["ปวช.1", "ปวช.2", "ปวช.3"] },
  { id: "vocational_diploma", label: "อาชีวศึกษา ปวส.", cover: "ระดับประกาศนียบัตรวิชาชีพชั้นสูง (ปวส.)", grades: ["ปวส.1", "ปวส.2"] },
  { id: "bachelor", label: "ปริญญาตรี", cover: "ระดับปริญญาตรี", grades: ["ปี 1", "ปี 2", "ปี 3", "ปี 4"] },
  { id: "master", label: "ปริญญาโท", cover: "ระดับปริญญาโท", grades: [] as string[] },
  { id: "doctorate", label: "ปริญญาเอก", cover: "ระดับปริญญาเอก", grades: [] as string[] },
  { id: "other", label: "อื่น ๆ", cover: "", grades: [] as string[] },
] as const;
export type EduLevel = (typeof EDU_LEVELS)[number]["id"];

/** Emphasis by level (§20): primary = development and discipline, secondary = results and continuity, vocational/university = highlights first. */
export function emphasis(level: EduLevel | null | undefined) {
  const early = level === "kindergarten" || level === "primary";
  const secondary = level === "lower_secondary" || level === "upper_secondary";
  const higher = level === "vocational_cert" || level === "vocational_diploma" || level === "bachelor" || level === "master" || level === "doctorate";
  return { development: early || level === "lower_secondary", continuity: secondary, highlightsFirst: higher };
}

export const LIMITS = { portfolios: 20, exports: 50, photos: 6, photoBytes: 8 * 1024 * 1024 };
