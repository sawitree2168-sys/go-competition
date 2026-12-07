import { publicDb } from "@/app/tournaments/[id]/_ui/data";
import type { AthleteHistoryProfile } from "@/lib/central-history";
import type { Cert } from "@/app/athletes/[id]/certificate-draw";
import type { ProfileExtras } from "@/components/athlete-profile/AthleteProfileV1";

/**
 * Public extras of the athlete profile: certificates (site athlete id), institution, national ranking (dan board,
 * only when the athlete is on it) and posters of this site's events. Never bank, receipt or personal data —
 * those are read in the browser by the signed-in owner only (gt_my_* RPCs check auth.uid() on the server).
 */
export async function loadProfileExtras(profile: AthleteHistoryProfile, athleteId?: string | null, known: { certs?: Cert[]; institution?: string | null; rank?: string | null } = {}): Promise<ProfileExtras> {
  const db = publicDb();
  const id = athleteId ?? profile.athlete_id ?? null;
  if (!db) return { athleteId: id };
  const webIds = [...new Set(profile.games.map((g) => g.event_id).filter((e) => e.startsWith("web:")).map((e) => e.slice(4)))];
  const eventIds = [...new Set(profile.games.map((g) => g.event_id).filter((e) => !e.startsWith("web:")))];
  const [certs, pub, rank, posters, affiliation, awardRules] = await Promise.all([
    known.certs ? Promise.resolve(known.certs) : id ? db.rpc("gt_athlete_certificates_v1", { p_athlete: id }).then((r) => (r.error ? [] : (r.data ?? []) as Cert[]), () => []) : Promise.resolve([] as Cert[]),
    known.institution !== undefined ? Promise.resolve({ institution: known.institution, current_rank: known.rank ?? null }) : id ? db.rpc("gt_athlete_public_v1", { p_athlete: id }).then((r) => (r.error ? null : ((r.data ?? []) as { institution: string | null; current_rank: string | null }[])[0] ?? null), () => null) : Promise.resolve(null),
    profile.go_id ? db.rpc("gt_national_ranking_v1").then((r) => {
      const row = ((r.data?.rows ?? []) as { go_id: string; rank: number; delta: number | null }[]).find((x) => x.go_id === profile.go_id);
      return row ? { rank: row.rank, delta: row.delta ?? null } : null;
    }, () => null) : Promise.resolve(null),
    webIds.length ? db.from("gt_tournaments").select("id,poster_url").in("id", webIds).eq("published", true).then((r) => Object.fromEntries(((r.data ?? []) as { id: string; poster_url: string | null }[]).filter((x) => x.poster_url).map((x) => [`web:${x.id}`, x.poster_url as string])), () => ({})) : Promise.resolve({}),
    // institutions from the institution system + the athlete's "show my institution" choice
    // (gt_public_athlete_affiliation_v1 from the portfolio migration; until it exists: no academies, institution shown as before)
    id ? db.rpc("gt_public_athlete_affiliation_v1", { p_athlete: id }).then((r) => (r.error || !r.data ? { show: true, academies: [] } : r.data as { show: boolean; academies: { id: string; name: string }[] }), () => ({ show: true, academies: [] })) : Promise.resolve({ show: true, academies: [] }),
    // award places per imported event (gt_public_award_rules_v1, same migration); missing → default rule
    eventIds.length ? db.rpc("gt_public_award_rules_v1", { p_events: eventIds }).then((r) => (r.error ? {} : Object.fromEntries(((r.data ?? []) as { event_id: string; award_places: number }[]).map((x) => [x.event_id, x.award_places]))), () => ({})) : Promise.resolve({}),
  ]);
  return { athleteId: id, certs, institution: affiliation.show ? pub?.institution ?? null : null, rank: pub?.current_rank ?? null, ranking: rank, posters, academies: affiliation.show ? affiliation.academies : [], awardRules };
}
