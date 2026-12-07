/**
 * Athlete Portfolio business logic — pure functions, no React, no database.
 * Input: the server-built verified data (gt_private.portfolio_verified_v1) + the owner's saved settings.
 * Output: a document model with pages sized to the real amount of data (no fixed page count).
 * The UI (components/portfolio/*) only renders this model, so the design can be replaced freely.
 */
import { awardsOf, awardRank, type Award } from "@/lib/awards";
import { awardOf } from "@/lib/certificate.mjs";
import type { Cert } from "@/app/athletes/[id]/certificate-draw";
import { EDU_LEVELS, PURPOSES, emphasis, type EduLevel, type Purpose } from "./constants";

export type VerifiedEvent = { event_id: string; title: string; date: string | null; year: number | null; division: string;
  wins: number; losses: number; draws: number; placing: { place: number; players: number } | null };
export type Verified = {
  athlete: { id: string; go_id: string | null; name: string; photo: string | null; institution: string | null;
    level: { label?: string | null; dan_number?: number | null } | null };
  events: VerifiedEvent[]; certificates: Cert[]; award_rules: Record<string, number>; built_at: string;
};
export type PortfolioSettings = {
  sections?: Partial<Record<SectionKey, boolean>>;
  cover_photo?: "profile" | "none";
  events?: string[] | null;          // keys `${event_id}|${division}` to include, in order; null = all
  certificates?: string[] | null;    // keys `${tournament_id}|${division_id}`; null = all ready awards
  photos?: { path: string; caption?: string; consent: boolean }[];
  about?: { education?: string; training?: string; coach?: string; goals?: string; extra?: string };
  show_institution?: boolean;
  guardian_consent?: boolean;
};
export type PortfolioRecord = { id: string; title: string; purpose: Purpose; edu_level: EduLevel | null; target_grade: string | null;
  academic_year: string | null; school_name: string | null; faculty: string | null; program: string | null; settings: PortfolioSettings; version: number; updated_at?: string };
export type SectionKey = "about" | "stats" | "highlights" | "history" | "photos" | "certificates" | "verify";
export const SECTIONS: { key: SectionKey; label: string }[] = [
  { key: "about", label: "ข้อมูลนักกีฬาและประวัติ" }, { key: "stats", label: "สถิติการแข่งขัน" }, { key: "highlights", label: "ผลงานเด่น" },
  { key: "history", label: "ประวัติการแข่งขัน" }, { key: "photos", label: "ภาพกิจกรรม" }, { key: "certificates", label: "ใบประกาศ" },
  { key: "verify", label: "หน้า QR ตรวจสอบผลงาน" },
];

export const eventKey = (e: { event_id: string; division: string }) => `${e.event_id}|${e.division}`;
export const certKey = (c: { tournament_id: string; division_id: string }) => `${c.tournament_id}|${c.division_id}`;

export type ModelPage =
  | { kind: "cover" } | { kind: "about" } | { kind: "stats" } | { kind: "highlights"; awards: Award[]; part: number; parts: number }
  | { kind: "history"; rows: VerifiedEvent[]; part: number; parts: number } | { kind: "photos"; photos: { src: string; caption?: string }[] }
  | { kind: "certificates"; certs: Cert[] } | { kind: "verify" };

export type PortfolioModel = {
  athlete: { name: string; goId: string | null; photo: string | null; institution: string | null; level: string | null; danNumber: number | null };
  stats: { events: number; games: number; wins: number; losses: number; draws: number; rate: number | null; awards: number };
  growth: number | null; perYear: { year: number; events: number }[];
  coverLine: string; school: string | null; academicYear: string | null; record: PortfolioRecord;
  emphasis: ReturnType<typeof emphasis>; pages: ModelPage[];
};

const HISTORY_PAGE_WEIGHT = 17;   // ≈ one A4 page of table rows at 9.5 pt
const rowWeight = (e: VerifiedEvent) => 1 + Math.floor((e.title.length + e.division.length) / 70);

/** Split rows into pages by estimated height so long event names never overflow a page. */
export function paginateRows<T>(rows: T[], weight: (r: T) => number, capacity: number): T[][] {
  const pages: T[][] = []; let cur: T[] = []; let used = 0;
  for (const r of rows) { const w = weight(r); if (cur.length && used + w > capacity) { pages.push(cur); cur = []; used = 0; } cur.push(r); used += w; }
  if (cur.length) pages.push(cur);
  return pages;
}

export function buildPortfolioModel(v: Verified, rec: PortfolioRecord, photoUrl: (path: string) => string | null = () => null): PortfolioModel {
  const st = rec.settings ?? {};
  const on = (k: SectionKey) => st.sections?.[k] !== false;
  const order = st.events ?? null;
  const allEvents = [...v.events].sort((a, b) => String(b.date ?? "").localeCompare(String(a.date ?? "")));
  const events = order ? order.map((k) => allEvents.find((e) => eventKey(e) === k)).filter((e): e is VerifiedEvent => !!e) : allEvents;
  const readyCerts = v.certificates.filter((c) => awardOf(c).ready);
  const certs = st.certificates ? st.certificates.map((k) => readyCerts.find((c) => certKey(c) === k)).filter((c): c is Cert => !!c) : readyCerts.filter((c) => awardOf(c).template === "award");
  // stats always from every verified result (selection only changes what is listed, never the totals)
  const wins = allEvents.reduce((s, e) => s + e.wins, 0), losses = allEvents.reduce((s, e) => s + e.losses, 0), draws = allEvents.reduce((s, e) => s + e.draws, 0);
  const games = wins + losses + draws;
  const awards = awardsOf(v.certificates, allEvents.map((e) => ({ id: e.event_id, title: e.title, division: e.division, date: e.date, placing: e.placing })), v.award_rules)
    .sort((a, b) => awardRank(a) - awardRank(b) || String(b.date ?? "").localeCompare(String(a.date ?? "")));
  const rated = [...allEvents].reverse().filter((e) => e.wins + e.losses + e.draws > 0).map((e) => Math.round((e.wins / (e.wins + e.losses + e.draws)) * 100));
  const growth = rated.length > 1 ? rated[rated.length - 1] - rated[0] : null;
  const yearMap = new Map<number, Set<string>>();
  for (const e of allEvents) { const y = e.year ?? (Number((e.date ?? "").slice(0, 4)) || null); if (!y) continue; (yearMap.get(y) ?? yearMap.set(y, new Set()).get(y)!).add(e.event_id); }
  const level = EDU_LEVELS.find((l) => l.id === rec.edu_level);
  const purpose = PURPOSES.find((p) => p.id === rec.purpose) ?? PURPOSES[0];
  const coverLine = [purpose.cover, rec.target_grade ? `${level?.cover ? level.cover + " " : ""}${rec.target_grade}` : level?.cover || null].filter(Boolean).join(" ");
  const em = emphasis(rec.edu_level);

  const pages: ModelPage[] = [{ kind: "cover" }];
  if (on("about")) pages.push({ kind: "about" });
  const hlParts = paginateRows(awards, () => 1, 12);
  const highlightPages: ModelPage[] = on("highlights") ? (hlParts.length ? hlParts : [[]]).map((a, i, all) => ({ kind: "highlights", awards: a, part: i + 1, parts: all.length })) : [];
  const statsPages: ModelPage[] = on("stats") ? [{ kind: "stats" }] : [];
  pages.push(...(em.highlightsFirst ? [...highlightPages, ...statsPages] : [...statsPages, ...highlightPages]));
  if (on("history")) { const hp = paginateRows(events, rowWeight, HISTORY_PAGE_WEIGHT); (hp.length ? hp : [[]]).forEach((rows, i, all) => pages.push({ kind: "history", rows, part: i + 1, parts: all.length })); }
  const photos = (st.photos ?? []).filter((p) => p.consent).map((p) => ({ src: photoUrl(p.path) ?? "", caption: p.caption })).filter((p) => p.src);
  if (on("photos") && photos.length) paginateRows(photos, () => 1, 6).forEach((ph) => pages.push({ kind: "photos", photos: ph }));
  if (on("certificates") && certs.length) paginateRows(certs, () => 1, 2).forEach((cs) => pages.push({ kind: "certificates", certs: cs }));
  if (on("verify")) pages.push({ kind: "verify" });

  return {
    athlete: { name: v.athlete.name, goId: v.athlete.go_id, photo: st.cover_photo === "none" ? null : v.athlete.photo,
      institution: st.show_institution === false ? null : v.athlete.institution, level: v.athlete.level?.label ?? null, danNumber: v.athlete.level?.dan_number ?? null },
    stats: { events: new Set(allEvents.map((e) => e.event_id)).size, games, wins, losses, draws, rate: games ? Math.round((wins / games) * 1000) / 10 : null, awards: awards.length },
    growth, perYear: [...yearMap.entries()].sort((a, b) => a[0] - b[0]).map(([year, s]) => ({ year, events: s.size })),
    coverLine, school: rec.school_name ? [rec.school_name, rec.faculty, rec.program].filter(Boolean).join(" · ") : null, academicYear: rec.academic_year,
    record: rec, emphasis: em, pages,
  };
}

/** Site events: the confirmed certificate gives the place / medal for the history table. */
export function siteAward(e: VerifiedEvent, certs: Cert[]) {
  if (e.placing) return `${e.placing.place}/${e.placing.players}`;
  if (!e.event_id.startsWith("web:")) return "—";
  const c = certs.find((x) => `web:${x.tournament_id}` === e.event_id && x.division === e.division);
  const a = c ? awardOf(c) : null;
  return a?.ready && a.template === "award" ? a.award : "—";
}
