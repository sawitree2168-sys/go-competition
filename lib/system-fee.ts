import type { SupabaseClient } from "@supabase/supabase-js";

export type SystemFee = { system: number; friendshipDiscount: number; kyuSingle: boolean };
const NONE: SystemFee = { system: 0, friendshipDiscount: 0, kyuSingle: false };

/** ค่าดูแลระบบ (คนละครั้งต่องาน) และส่วนลดเมื่อสมัครเฟรนชิพครบ 2 รุ่น. Nothing is shown when the event has none. */
export async function loadSystemFee(db: SupabaseClient | null, id: string): Promise<SystemFee> {
  if (!db) return NONE;
  try {
    const { data, error } = await db.from("gt_tournaments").select("system_fee_thb,friendship_pair_discount_thb,kyu_single_entry").eq("id", id).maybeSingle();
    if (error || !data) return NONE;
    return { system: Number(data.system_fee_thb) || 0, friendshipDiscount: Number(data.friendship_pair_discount_thb) || 0, kyuSingle: Boolean(data.kyu_single_entry) };
  } catch { return NONE; }
}
