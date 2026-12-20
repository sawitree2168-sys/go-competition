/** ข่าวอัปเดตสถิติจากผู้ปกครองและคุณครู — ข้อมูลจาก gt_stats_updates_v1 (ไม่มีข้อมูลส่วนตัวของผู้ส่ง นอกจากชื่อเครดิตที่ผู้ส่งเลือกให้แสดง) */
import { publicDb } from "@/app/tournaments/[id]/_ui/data";

export type StatsUpdate = {
  event_id: string; event: string; date: string | null; year: number | null; updated_at: string; organizer: string | null;
  divisions: string[]; credits: string[]; source: string; games: number; people: number; athletes: string[];
};
export type StatsThanks = { name: string; kind: "parent" | "teacher"; at: string; divisions: number; event: string };
export type StatsCoverage = {
  event_id: string; event: string; date: string | null; year: number | null; organizer: string | null; complete: boolean;
  ok: string[]; wait: string[]; missing: string[]; more_said: boolean;
};
export type StatsUpdatesData = { updates: StatsUpdate[]; thanks: StatsThanks[]; coverage: StatsCoverage[]; generated_at: string };

export const EMPTY_STATS_UPDATES: StatsUpdatesData = { updates: [], thanks: [], coverage: [], generated_at: new Date(0).toISOString() };

export async function loadStatsUpdates(): Promise<StatsUpdatesData> {
  const db = publicDb();
  if (!db) return EMPTY_STATS_UPDATES;
  const { data, error } = await db.rpc("gt_stats_updates_v1");
  if (error || !data) return EMPTY_STATS_UPDATES;
  return { ...EMPTY_STATS_UPDATES, ...(data as StatsUpdatesData) };
}

/** ผลการตรวจภาพที่ส่งเข้ามา 1 แถวต่องาน + รุ่น (gt_stats_outcomes_v1) */
export type StatsOutcome = {
  event_id: string | null; tournament_id: string | null; event: string; date: string | null; division: string | null;
  /** imported = นำเข้าจากภาพ · have = รุ่นนี้มีผลในระบบแล้ว · waiting = รอตรวจ · resend = ภาพใช้ไม่ได้ */
  outcome: "imported" | "have" | "waiting" | "resend"; reason: "award" | "partial" | "nowall" | null;
  at: string; sent_at: string; sent: number; credits: string[]; games: number | null; people: number | null; athletes: string[] | null;
};
export type StatsOutcomes = { rows: StatsOutcome[]; unmatched: number };

/** null = โหลดไม่ได้ */
export async function loadStatsOutcomes(): Promise<StatsOutcomes | null> {
  const { data, error } = (await publicDb()?.rpc("gt_stats_outcomes_v1")) ?? { data: null, error: true };
  return error || !data ? null : { rows: data.rows ?? [], unmatched: data.unmatched ?? 0 };
}

/** ปี พ.ศ. จากปี ค.ศ. */
export const buddhistYear = (y: number | null | undefined) => (y ? (y < 2400 ? y + 543 : y) : null);
