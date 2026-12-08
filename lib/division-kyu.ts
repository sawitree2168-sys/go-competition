/**
 * Skill level shown when an athlete's level is unknown: the level of the division they last played (owner's rule).
 * Friendship 9×9 = 15 คิว, 13×13 = 13 คิว; a kyu range counts as its strongest end (3-4 คิว → 3 คิว, 9-12 คิว → 9 คิว).
 * Dan divisions and age / open divisions (U10, 40+ …) are not skill levels → null.
 */
export function divisionKyu(name: string | null | undefined): number | null {
  const s = String(name ?? "").toLowerCase().replace(/×/g, "x");
  if (!s) return null;
  if (/(^|[^\d])9\s*x\s*9|กระดาน\s*9(?!\d)/.test(s)) return 15;
  if (/13\s*x\s*13|กระดาน\s*13/.test(s)) return 13;
  const range = /(\d{1,2})\s*[-–]\s*(\d{1,2})\s*(?:k\b|kyu|คิว)/.exec(s);
  if (range) return Math.min(Number(range[1]), Number(range[2]));
  const one = /(\d{1,2})\s*(?:k\b|kyu|คิว)/.exec(s);
  if (one && !/ต่ำกว่า|ไม่ถึง/.test(s)) return Number(one[1]);
  return null;
}

/** Latest event with a kyu division wins; within that event the larger board / stronger division counts. */
export function latestDivisionKyu(games: { event_date: string | null; division: string | null }[]): number | null {
  let bestDate = "", best: number | null = null;
  for (const g of games) {
    const k = divisionKyu(g.division);
    if (k == null) continue;
    const d = g.event_date ?? "";
    if (d > bestDate || (d === bestDate && (best == null || k < best))) { bestDate = d; best = k; }
  }
  return best;
}
