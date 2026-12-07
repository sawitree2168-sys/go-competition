import { awardOf } from "@/lib/certificate.mjs";
import type { Cert } from "@/app/athletes/[id]/certificate-draw";

/** Award places for imported events whose organiser rule is not recorded yet (site events use their own certificate rules). */
export const DEFAULT_AWARD_PLACES = 3;
export type AwardTone = "gold" | "silver" | "bronze" | "award";
export type Award = { key: string; title: string; place: string; tone: AwardTone; date: string | null; source: "certificate" | "history" };
export type AwardEvent = { id: string; title: string; division: string; date: string | null; placing?: { place: number; players: number } | null };

/**
 * Awards by each event's own rule, never invented:
 * - this site's events: the certificate the organiser confirmed (placement by that division's prize rule, Friendship medals by wins)
 * - imported events: placings within that event's award places (`rules`, default DEFAULT_AWARD_PLACES)
 */
export function awardsOf(certs: Cert[], events: AwardEvent[], rules: Record<string, number> = {}): Award[] {
  const out: Award[] = [];
  for (const c of certs) {
    const a = awardOf(c);
    if (!a.ready || a.template !== "award") continue;
    const tone: AwardTone = a.tone === "gold" || a.tone === "silver" || a.tone === "bronze" ? a.tone : "award";
    out.push({ key: `c:${c.tournament_id}|${c.division_id}`, title: `${c.title} (${c.division})`, place: a.award, tone, date: c.event_date, source: "certificate" });
  }
  for (const e of events) {
    const pl = e.placing;
    if (!pl || e.id.startsWith("web:")) continue;
    if (pl.place > (rules[e.id] ?? DEFAULT_AWARD_PLACES)) continue;
    out.push({ key: `h:${e.id}|${e.division}`, title: `${e.title} (${e.division})`, place: pl.place === 1 ? "ชนะเลิศ" : `อันดับ ${pl.place}`,
      tone: pl.place === 1 ? "gold" : pl.place === 2 ? "silver" : pl.place === 3 ? "bronze" : "award", date: e.date, source: "history" });
  }
  return out.sort((a, b) => String(b.date ?? "").localeCompare(String(a.date ?? "")));
}

/** Importance order for highlights: gold, silver, bronze, then by place number; certificates before imported placings. */
export const awardRank = (a: Award) =>
  (a.tone === "gold" ? 1 : a.tone === "silver" ? 2 : a.tone === "bronze" ? 3 : Number(/\d+/.exec(a.place)?.[0] ?? 9) + 1) * 10 + (a.source === "certificate" ? 0 : 5);
