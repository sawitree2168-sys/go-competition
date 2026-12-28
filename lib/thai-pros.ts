/** Thai athletes who passed a professional exam. Wording approved by the owner (28 Dec 2026); never add a rank, year or name from a guess.
 * A professional rank is separate from the Thai association's dan, and the exam result is never added to competition statistics. */
export type ThaiPro = {
  goId: string; name: string; /** What the Go community calls the player. */ nick: string; rank: string; first: string; org: string; card: string[];
  exam: { place: string; wins: number; losses: number; note: string };
  /** The home-page card shows only while the news row with this legacy_key is published and pinned (/organizer/news). */
  newsKey: string;
  path: { when: string; text: string; note?: string }[];
};

export const THAI_PROS: ThaiPro[] = [
  { goId: "GO732250826", name: "อคิรา นุ้ยบุตร", nick: "โปรล้อม", rank: "มืออาชีพ 1 ดั้ง (ญี่ปุ่น)", first: "นักหมากล้อมมืออาชีพคนแรกของไทย", org: "สมาคมหมากล้อมญี่ปุ่น (นิฮงคิอิน)",
    card: ["นิฮงคิอิน ญี่ปุ่น", "คนแรกของประเทศไทย"],
    exam: { place: "ที่ 1", wins: 13, losses: 2, note: "ผลสอบคัดเลือกมืออาชีพ รอบฤดูหนาว 2569" },
    newsKey: "first-thai-pro-akira-20261228",
    path: [
      { when: "2560", text: "เริ่มเรียนหมากล้อม" },
      { when: "2562", text: "สอบผ่าน 1 ดั้ง |ของสมาคมไทย", note: "เลขดั้ง 732" },
      { when: "ญี่ปุ่น", text: "เข้าเรียนชั้นอินเซย์", note: "นักเรียนเตรียมมืออาชีพ" },
      { when: "2569", text: "สอบผ่านเป็น|มืออาชีพ 1 ดั้ง (ญี่ปุ่น)", note: "คนแรกของประเทศไทย" },
    ] },
];

export const thaiPro = (goId: string | null | undefined): ThaiPro | null => THAI_PROS.find((p) => p.goId === goId) ?? null;
