// ELO badge and online/on-site split. Reads gt_public_event_policy_v1 / gt_public_online_events_v1; decides nothing itself.
// Guide: docs/ONLINE_CENTER_BACKEND_V1.md

/** Badge for an event (no divisionId) or one division. `mixed` = divisions differ: show the badge per division. */
export function eloBadge(policy, divisionId = null) {
  const elo = policy?.elo;
  const status = (divisionId ? elo?.[divisionId] : elo?.event)?.status ?? "unconfirmed";
  if (!divisionId && elo) {
    const divisions = Object.entries(elo).filter(([k]) => k !== "event").map(([, v]) => v.status);
    if (new Set(divisions).size > 1) return { status: "mixed", label: "สถานะ ELO ต่างกันในแต่ละรุ่น", detail: "ดูสถานะของแต่ละรุ่นก่อนสมัคร" };
    if (divisions.length) return BADGES[divisions[0]] ?? BADGES.unconfirmed;
  }
  return BADGES[status] ?? BADGES.unconfirmed;
}
const BADGES = {
  rated: { status: "rated", label: "ELO RATED — เก็บคะแนน ELO", detail: "ผลการแข่งขันมีผลต่อคะแนนตามเกณฑ์ปกติ" },
  non_rated: { status: "non_rated", label: "NON-RATED — ไม่เก็บคะแนน ELO", detail: "บันทึกผลและสถิติการพบกันเท่านั้น" },
  pending: { status: "pending", label: "รออนุมัติการเก็บคะแนน ELO — ยังไม่ยืนยัน", detail: "ยังไม่เก็บคะแนนจนกว่าจะได้รับอนุมัติ" },
  unconfirmed: { status: "unconfirmed", label: "รอยืนยันสถานะ ELO", detail: "ผู้จัดยังไม่ระบุประเภทการแข่งขัน" },
};

/** Splits confirmed games into on-site and online. `eventIdOf` returns the tournament uuid or history event id of a game. */
export function splitOnline(games, onlineEvents, eventIdOf = (g) => g.tournament_id ?? g.event_id) {
  const ids = new Set([...(onlineEvents?.tournaments ?? []), ...(onlineEvents?.history_events ?? [])]);
  const online = [], onsite = [];
  for (const g of games) (ids.has(eventIdOf(g)) ? online : onsite).push(g);
  return { onsite, online };
}
