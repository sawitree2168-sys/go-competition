import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { divisionKey, divisionSortValue } from "@/lib/division-display";
import type { LiveStatusData } from "@/components/LiveMatchStatus";

/** Seconds a public read may be served from cache. Results and entrant syncs appear within this window. */
export const PUBLIC_CACHE_SECONDS = 30;

/** One line of the day's schedule (gt_tournaments.schedule_items). */
export type ScheduleItem = { title: string; time: string; rounds?: string | null; award?: string | null; note?: string | null;
  /** เวลาทุกรอบ · rest = พักกลางวัน / พักการแข่งขัน */
  slots?: { label: string; time: string; rest?: boolean }[] | null };
export type EventInfo = {
  id: string; title: string; event_date: string | null; poster_url: string | null;
  /** bye rule for SOS: "none" (default) or "own_score" */
  bye_sos_mode?: string | null;
  registration_open_date: string | null; registration_open_time?: string | null; registration_close_date: string | null; schedule_items?: ScheduleItem[] | null;
  /** กติกา โคมิ เวลาแข่ง: 1 บรรทัด = 1 ข้อ "หัวข้อ: ค่า" */
  rule_text?: string | null;
  /** How the event takes entries: this site's form, an outside form (e.g. Google Form), or not at all. */
  registration_mode?: "web" | "external" | "closed" | null; registration_url?: string | null; venue?: string | null;
};
export type Division = { id: string; name: string; seats_limit: number | null; entry_fee_thb: number | null; friendship_board_size: number | null; total_rounds?: number | null };
export type Entrant = { source_row: number; title: string; full_name: string; institution: string; division_name: string; payment_status: string; source?: "web" };
export type Match = {
  id: string; round_number: number; board_number: number | null; black_athlete_id: string; white_athlete_id: string;
  winner_athlete_id: string | null; result_code: string | null; result_margin: string | null; state: string; pool_label?: string | null;
};
/** One row of gt_division_board_v1: a table (kind "match") or a bye, with real names and registered institution. */
export type BoardRow = {
  kind: "match" | "bye"; match_id: string | null; pool_label: string | null; round_number: number; board_number: number | null;
  black_id: string; black_name: string | null; black_institution: string | null; black_rank: string | null; black_photo: string | null;
  white_id: string | null; white_name: string | null; white_institution: string | null; white_rank: string | null; white_photo: string | null;
  winner_id: string | null; result_code: string | null; result_margin: string | null; state: string | null;
};
export type Person = { name: string; institution: string; rank?: string | null; photo?: string | null };
export type Announcement = { id: string; title: string; body: string | null; created_at: string };
export type Bye = { round_number: number; athlete_id: string; pool_label?: string | null };
export type Standing = {
  pool_label?: string | null; pos: number; athlete_id: string | null; display_name: string | null; current_rank: string | null;
  wins: number; losses: number; draws?: number; byes: number; score: number; sos: number; sosos: number;
  institution?: string | null; withdrawn?: boolean;
};

/**
 * Public (anon-key) client whose requests go through Next's data cache, so repeat page views
 * don't wait on a round trip to the database. Only public, RLS-filtered data is read this way.
 */
export function publicDb(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    // Give up after 10 s instead of hanging the page until Vercel's 300-second limit when the database is busy.
    global: { fetch: async (input, init) => {
      const read = () => fetch(input, { ...init, signal: init?.signal ? AbortSignal.any([init.signal, AbortSignal.timeout(10000)]) : AbortSignal.timeout(10000), next: { revalidate: PUBLIC_CACHE_SECONDS } });
      // The database closes idle connections; a request sent on one fails at once ("other side closed"). One more try opens a new one.
      try { return await read(); } catch (e) { if (e instanceof TypeError) return read(); throw e; }
    } },
  });
}

const sortDivisions = (rows: Division[]) => [...rows].sort((a, b) => divisionSortValue(a.name) - divisionSortValue(b.name));

const nameKey = (s: string) => s.replace(/[\s\u200b-\u200d\ufeff]+/g, "").toLowerCase();

/**
 * Sheet (Google Form) rows plus sign-ups made on this website, as one list.
 * A person on both lists for the same division is shown once (the sheet row wins).
 */
export async function withWebEntrants(db: SupabaseClient, id: string, divisions: Division[], sheet: Entrant[]): Promise<Entrant[]> {
  const { data, error } = await db.rpc("gt_public_web_entrants_v1", { p_tournament: id });
  if (error || !Array.isArray(data) || !data.length) return sheet;
  const divName = new Map(divisions.map((d) => [d.id, d.name]));
  const seen = new Set(sheet.map((e) => `${divisionKey(e.division_name)}|${nameKey(e.full_name)}`));
  const web: Entrant[] = [];
  (data as { full_name: string; institution: string; division_id: string; payment_status: string }[]).forEach((w, i) => {
    const division_name = divName.get(w.division_id);
    if (!division_name || seen.has(`${divisionKey(division_name)}|${nameKey(w.full_name)}`)) return;
    web.push({ source_row: -(i + 1), title: "", full_name: w.full_name, institution: w.institution, division_name, payment_status: w.payment_status, source: "web" });
  });
  return [...sheet, ...web];
}

/** Event, divisions and entrants in one parallel round trip. Event is null when not published. */
/**
 * The database was busy or unreachable (not "no such event"). Thrown instead of returning an empty page, so a
 * cached page stays on screen rather than being replaced by "ไม่พบรายการ" for the next 30 seconds.
 */
export class PublicReadError extends Error {}
const transient = (e: { code?: string; message?: string } | null | undefined) =>
  !!e && (!e.code || e.code === "57014" || e.code.startsWith("08") || /fetch|timeout|abort|network|socket|ECONN/i.test(e.message ?? ""));

export async function loadEventPage(db: SupabaseClient | null, id: string) {
  const empty = { event: null as EventInfo | null, divisions: [] as Division[], entrants: [] as Entrant[] };
  if (!db) return empty;
  try {
    const [ev, dv, en] = await Promise.all([
      db.from("gt_tournaments").select("id,title,event_date,poster_url,registration_open_date,registration_open_time,registration_close_date,schedule_items,rule_text,registration_mode,registration_url,venue,bye_sos_mode")
        .eq("id", id).eq("published", true).maybeSingle(),
      db.from("gt_divisions").select("id,name,seats_limit,entry_fee_thb,friendship_board_size,total_rounds").eq("tournament_id", id),
      db.from("gt_public_entrants").select("source_row,title,full_name,institution,division_name,payment_status")
        .eq("tournament_id", id).order("source_row", { ascending: true }).limit(1000),
    ]);
    if (transient(ev.error) || transient(dv.error) || transient(en.error)) throw new PublicReadError("database busy");
    if (ev.error || !ev.data) return empty;
    const divisions = sortDivisions((dv.data ?? []) as Division[]);
    return { event: ev.data as EventInfo, divisions, entrants: await withWebEntrants(db, id, divisions, (en.data ?? []) as Entrant[]) };
  } catch (e) {
    if (e instanceof PublicReadError) throw e;
    return empty;
  }
}

/** Public progress counts and OpenChat link of an event. Null (nothing shown) when it can't be read, so it never breaks a page. */
export async function loadLiveStatus(db: SupabaseClient | null, id: string): Promise<LiveStatusData | null> {
  if (!db) return null;
  try {
    const { data, error } = await db.rpc("gt_public_live_status_v1", { p_tournament: id });
    return error ? null : (data as LiveStatusData | null);
  } catch { return null; }
}

/** Everything the division page needs, fetched in a single parallel round trip. */
export async function loadDivisionPage(db: SupabaseClient | null, id: string, divisionId: string) {
  const empty = { boardAvailable: false, standingsAvailable: false, event: null as EventInfo | null, divisions: [] as Division[], entrants: [] as Entrant[], matches: [] as Match[], byes: [] as Bye[], standings: [] as Standing[], people: new Map<string, Person>(), announcements: [] as Announcement[] };
  if (!db) return empty;
  try {
    const [page, board, s, ph, an] = await Promise.all([
      loadEventPage(db, id),
      db.rpc("gt_division_board_v2", { p_division: divisionId }),
      db.rpc("gt_division_standings_v3", { p_division: divisionId, p_pool: null }),
      db.rpc("gt_division_photos_v1", { p_division: divisionId }),
      db.from("gt_announcements").select("id,title,body,created_at").eq("tournament_id", id).order("created_at", { ascending: false }).limit(30),
    ]);
    if (transient(board.error) || transient(s.error)) throw new PublicReadError("database busy");
    const announcements = (an.error ? [] : an.data ?? []) as Announcement[];
    // Every entrant's photo, also before round 1 (an error here only means no photos).
    const photos = new Map(((ph.error ? [] : ph.data ?? []) as { athlete_id: string; photo: string | null }[]).map((x) => [x.athlete_id, x.photo]));
    const rows = (board.data ?? []) as BoardRow[];
    const people = new Map<string, Person>();
    const add = (id: string | null, name: string | null, inst: string | null, rank: string | null, photo: string | null) => {
      if (id && name) people.set(id, { name, institution: inst ?? "", rank, photo: photo ?? photos.get(id) ?? null });
    };
    for (const r of rows) { add(r.black_id, r.black_name, r.black_institution, r.black_rank, r.black_photo); add(r.white_id, r.white_name, r.white_institution, r.white_rank, r.white_photo); }
    const matches: Match[] = rows.filter((r) => r.kind === "match" && r.match_id && r.white_id).map((r) => ({
      id: r.match_id!, round_number: r.round_number, board_number: r.board_number, black_athlete_id: r.black_id, white_athlete_id: r.white_id!,
      winner_athlete_id: r.winner_id, result_code: r.result_code, result_margin: r.result_margin, state: r.state ?? "pending", pool_label: r.pool_label,
    }));
    const byes: Bye[] = rows.filter((r) => r.kind === "bye").map((r) => ({ round_number: r.round_number, athlete_id: r.black_id, pool_label: r.pool_label }));
    const standings = (s.data ?? []) as Standing[];
    for (const x of standings) {
      if (x.athlete_id && x.display_name && !people.has(x.athlete_id)) {
        people.set(x.athlete_id, { name: x.display_name, institution: x.institution ?? "", rank: x.current_rank, photo: photos.get(x.athlete_id) ?? null });
      }
    }
    return { ...page, boardAvailable: !board.error, standingsAvailable: !s.error, matches, byes, standings, people, announcements };
  } catch (e) {
    if (e instanceof PublicReadError) throw e;
    return empty;
  }
}
