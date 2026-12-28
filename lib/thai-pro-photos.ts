import { publicDb } from "@/app/tournaments/[id]/_ui/data";
import { THAI_PROS } from "@/lib/thai-pros";

/** Profile photos by GO ID: once an athlete's photo is set, every professional card shows it. */
export async function loadThaiProPhotos(): Promise<Record<string, string | null>> {
  try {
    const r = await publicDb()?.rpc("gt_history_primary_photos_v1", { p_go_ids: THAI_PROS.map((p) => p.goId) });
    return r && !r.error && r.data ? (r.data as Record<string, string | null>) : {};
  } catch { return {}; }
}
