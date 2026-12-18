import { publicDb } from "@/app/tournaments/[id]/_ui/data";
import { latestDivisionKyu } from "@/lib/division-kyu";

/** Level shown on the ELO card (published athletes only), read on the server so the header shows the same one. */
export async function loadEloLevel(goId: string): Promise<string | null> {
  try {
    const r = await publicDb()?.rpc("gt_public_elo_level_v1", { p_go_id: goId });
    const label = r && !r.error ? (r.data as { label?: unknown } | null)?.label : null;
    return typeof label === "string" && label ? label : null;
  } catch { return null; }
}

/** Kyu pill of the profile header: same level as the ELO card, else the latest kyu division played (owner's rule). */
export function kyuLevelLabel(eloLevel: string | null, games: { event_date: string | null; division: string | null }[]): string | null {
  const kyu = latestDivisionKyu(games);
  return eloLevel ?? (kyu == null ? null : `${kyu} คิว`);
}
