import { beforeOpening } from "./open-time.mjs";
/**
 * Pure helpers for the organiser's competition-day screens. No DB access here, so every rule
 * can be tested on its own (see competition-day.test.mjs).
 */
import { parseRankStrength, surnameKey } from "./swiss-round.mjs";

/**
 * Result types a referee can record, in the order shown on the result sheet.
 * `played: false` = the game did not take place, so it does not count in SOS (same rule as a bye).
 */
export const RESULT_OPTIONS = [
  { code: "black_win", margin: null, label: "ดำชนะ", score: "1-0", played: true },
  { code: "white_win", margin: null, label: "ขาวชนะ", score: "0-1", played: true },
  { code: "black_win", margin: "R", label: "ดำชนะรีไซน์", score: "1-0", played: true },
  { code: "white_win", margin: "R", label: "ขาวชนะรีไซน์", score: "0-1", played: true },
  { code: "black_win_forfeit", margin: null, label: "ดำชนะบาย เพราะขาวไม่มา", score: "1-0", played: false },
  { code: "white_win_forfeit", margin: null, label: "ขาวชนะบาย เพราะดำไม่มา", score: "0-1", played: false },
  { code: "draw", margin: null, label: "เสมอ", score: "½-½", played: true },
  { code: "double_loss", margin: null, label: "แพ้คู่", score: "0-0", played: true },
  { code: "double_forfeit", margin: null, label: "ไม่มาทั้งคู่", score: "0-0", played: false },
];

/** Short Thai label for a recorded result, e.g. "ดำชนะรีไซน์", "เสมอ". Empty when not yet recorded. */
export function resultLabel(m) {
  if (!m || m.state !== "verified") return "";
  const code = m.result_code ?? (m.winner_athlete_id === m.black_athlete_id ? "black_win" : m.winner_athlete_id === m.white_athlete_id ? "white_win" : "");
  const margin = m.result_margin === "R" ? "R" : null;
  const opt = RESULT_OPTIONS.find((o) => o.code === code && o.margin === margin) ?? RESULT_OPTIONS.find((o) => o.code === code);
  if (!opt) return "";
  if (m.result_margin && m.result_margin !== "R" && (code === "black_win" || code === "white_win"))
    return m.result_margin === "T" ? `${opt.label} (หมดเวลา)` : `${opt.label} ${m.result_margin} แต้ม`;
  return opt.label;
}

/** Points a player earned from one verified game (1, 0.5 or 0). */
export function pointsFor(m, athleteId) {
  if (m.state !== "verified") return 0;
  if (m.result_code === "draw") return 0.5;
  return m.winner_athlete_id === athleteId ? 1 : 0;
}

/** Players who did not come to the given round: the absent side of a forfeit, or both for "ไม่มาทั้งคู่". */
export function absentInRound(matches, round) {
  const out = [];
  for (const m of matches) {
    if (m.round_number !== round || m.state !== "verified") continue;
    if (m.result_code === "black_win_forfeit" || m.result_code === "double_forfeit") out.push(m.white_athlete_id);
    if (m.result_code === "white_win_forfeit" || m.result_code === "double_forfeit") out.push(m.black_athlete_id);
  }
  return out;
}

/**
 * รายชื่อพักรอ of one pool for the latest round (ครูเล็ก, 17 Nov 2026).
 * - kind "not_here": sits at a table of the latest round that has no result yet, not checked in.
 *   After 15 minutes the referee gives the opponent the win ("ชนะบาย"); no new pairing.
 * - kind "absent": recorded as not coming in the latest round (lost because absent, or both absent), still
 *   in the division, and not confirmed here for the next round. The organiser must decide before pairing the
 *   next round: here (plays on) or withdrawn ("ไม่มาแข่งแน่").
 * @param {{athlete_id: string, registration_status?: string, present_for_round?: number | null}[]} regs
 * @param {any[]} matches
 * @param {number} lastRound
 */
export function waitingList(regs, matches, lastRound) {
  const active = new Map(regs.filter((r) => r.registration_status !== "withdrawn").map((r) => [r.athlete_id, r]));
  const out = [];
  for (const m of matches) {
    if (m.round_number !== lastRound || m.state === "void" || m.state === "verified") continue;
    for (const side of ["black", "white"]) {
      const id = side === "black" ? m.black_athlete_id : m.white_athlete_id;
      const other = side === "black" ? m.white_checkin_at : m.black_checkin_at;
      if (!(side === "black" ? m.black_checkin_at : m.white_checkin_at) && active.has(id))
        out.push({ kind: "not_here", athlete_id: id, round: lastRound, board: m.board_number ?? null, match_id: m.id, side, opponentHere: Boolean(other) });
    }
  }
  for (const id of absentInRound(matches, lastRound)) {
    const r = active.get(id);
    if (r && (r.present_for_round ?? 0) <= lastRound) {
      const m = matches.find((x) => x.round_number === lastRound && (x.black_athlete_id === id || x.white_athlete_id === id));
      out.push({ kind: "absent", athlete_id: id, round: lastRound, board: m?.board_number ?? null, match_id: m?.id ?? null, side: null, opponentHere: false });
    }
  }
  return out;
}

/** Result code that gives the opponent of `side` the win because `side` did not come (both absent: no winner). */
export function noShowResult(side, opponentHere) {
  if (!opponentHere) return "double_forfeit";
  return side === "black" ? "white_win_forfeit" : "black_win_forfeit";
}

/** Score = wins + byes (+ ½ per draw), counted only from verified results (same rule as gt_division_standings_v3). */
export function scoresFrom(athleteIds, matches, byes) {
  const score = new Map(athleteIds.map((id) => [id, 0]));
  const wins = new Map(athleteIds.map((id) => [id, 0]));
  for (const m of matches) {
    if (m.state !== "verified") continue;
    for (const id of [m.black_athlete_id, m.white_athlete_id]) {
      if (!score.has(id)) continue;
      score.set(id, score.get(id) + pointsFor(m, id));
      if (m.winner_athlete_id === id) wins.set(id, wins.get(id) + 1);
    }
  }
  for (const b of byes) if (score.has(b.athlete_id)) score.set(b.athlete_id, score.get(b.athlete_id) + 1);
  return { score, wins };
}

/**
 * Where a pool stands: the last published round, whether every game in it has a result,
 * and which round can be paired next (null when the last round is still being played or all rounds are done).
 */
export function roundState(matches, byes, totalRounds = 5) {
  const live = matches.filter((m) => m.state !== "void");
  const last = Math.max(0, ...live.map((m) => m.round_number), ...byes.map((b) => b.round_number));
  const pending = live.filter((m) => m.state !== "verified").length;
  const finished = pending === 0;
  return {
    lastRound: last,
    pending,
    finished,
    nextRound: finished && last < totalRounds ? last + 1 : null,
    complete: finished && last >= totalRounds,
  };
}

/** Rounds a division plays when the organiser has not set a number (what every event used before 17 Nov 2026). */
export const DEFAULT_ROUNDS = 5;

/**
 * Swiss rounds for `n` players: enough rounds for a single undefeated winner (2^rounds >= n),
 * never more than the number of different opponents each player has (n - 1).
 * 16 → 4, 17–32 → 5, 33–64 → 6. Small fields: 2 → 1, 3 → 2, 4 → 2, 5–8 → 3.
 */
export function recommendedRounds(n) {
  if (!Number.isFinite(n) || n < 2) return 0;
  return Math.min(n - 1, Math.max(1, Math.ceil(Math.log2(n))));
}

/**
 * Bye rule of an event (gt_tournaments.bye_sos_mode). A bye always gives 1 point (a win). A win because the
 * opponent did not come (ชนะบาย) follows the same rule: both are rounds without a real opponent.
 * none:      the bye round adds nothing to SOS / SOSOS (Thai practice, the default).
 * own_score: the bye round counts as an opponent with the player's own final score in SOS
 *            (own SOS in SOSOS), the McMahon rule. Must be announced before the event.
 */
export const BYE_RULES = {
  none: { label: "บาย และชนะบายเพราะคู่ไม่มา ได้ 1 แต้ม · ไม่นับใน SOS / SOSOS", short: "บาย/ชนะบายไม่นับใน SOS" },
  own_score: { label: "บาย และชนะบายเพราะคู่ไม่มา ได้ 1 แต้ม · นับใน SOS ด้วยคะแนนของตัวเอง (SOSOS ด้วย SOS ของตัวเอง)", short: "บาย/ชนะบายนับใน SOS ด้วยคะแนนของตัวเอง" },
};
/** @param {string | null | undefined} mode */
export const byeRule = (mode) => (mode === "own_score" ? BYE_RULES.own_score : BYE_RULES.none);

/** Rounds actually used for a division: the organiser's number, else the old default of 5. */
export const roundsOf = (division) => (Number.isInteger(division?.total_rounds) && division.total_rounds > 0 ? division.total_rounds : DEFAULT_ROUNDS);

/**
 * Warning for a planned number of rounds with `n` players, or null when it is fine.
 * few: two or more players may finish undefeated (the title is then decided by SOS, not on the board).
 * many: more rounds than opponents, so the last rounds cannot be paired without rematches.
 */
export function roundsWarning(rounds, n) {
  if (!Number.isFinite(n) || n < 2) return null;
  if (rounds > n - 1) return { kind: "many", text: `${n} คน มีคู่แข่งไม่ซ้ำได้แค่ ${n - 1} รอบ รอบท้ายจะจับคู่ไม่ได้ ควรตั้งไม่เกิน ${n - 1} รอบ` };
  const need = recommendedRounds(n);
  if (rounds < need) return { kind: "few", text: `${n} คน ควรแข่งอย่างน้อย ${need} รอบ ถ้าน้อยกว่านี้อาจมีคนชนะรวดหลายคน แล้วต้องตัดสินแชมป์ด้วย SOS` };
  return null;
}

/**
 * Turns registrations into proposeSwissRound players.
 * - strength: from the rank label (used for colours, and for the order inside a score group after round 1);
 *   a tiny seeded jitter breaks ties.
 * - draw: a seeded random number; round 1 is paired in this order ("สุ่มใหม่" changes the seed).
 * - institution / surname: so players from one club, or brothers and sisters, are kept apart.
 * @param {{athlete_id: string, rank?: string | null, institution?: string | null, full_name?: string | null}[]} registrations
 * @param {any[]} matches
 * @param {any[]} byes
 * @param {number | string} [seed]
 */
export function pairingPlayers(registrations, matches, byes, seed = 1) {
  const ids = registrations.map((r) => r.athlete_id);
  const { score } = scoresFrom(ids, matches, byes);
  const rand = mulberry32(hash(String(seed)));
  return registrations.map((r) => {
    const base = parseRankStrength(r.rank ?? "") ?? 0;
    return { id: r.athlete_id, score: score.get(r.athlete_id), strength: base + rand() * 0.01, draw: rand(),
      institution: r.institution ?? null, surname: surnameKey(r.full_name ?? "") };
  });
}

/** Friendship divisions: medal by number of wins, using the thresholds stored on the division. */
export function friendshipAward(wins, division) {
  if (division?.award_scheme && division.award_scheme !== "friendship_wins") return null;
  const g = division?.friendship_gold_min_wins ?? 4, s = division?.friendship_silver_min_wins ?? 3, b = division?.friendship_bronze_min_wins ?? 2;
  if (wins >= g) return "gold";
  if (wins >= s) return "silver";
  if (wins >= b) return "bronze";
  return null;
}

/**
 * Matches sheet entrants to divisions of the event. `keyOf` normalises a division name (divisionKey),
 * so "1-2 Kyu" (sheet) finds "1–2 คิว" (database). Unmatched rows are returned for the organiser to fix.
 */
export function mapEntrantsToDivisions(entrants, divisions, keyOf) {
  const byKey = new Map(divisions.map((d) => [keyOf(d.name), d.id]));
  const rows = [], unmatched = [];
  for (const e of entrants) {
    const id = byKey.get(keyOf(e.division_name || ""));
    if (id) rows.push({ source_row: e.source_row, division_id: id });
    else unmatched.push(e);
  }
  return { rows, unmatched };
}

/** Thai message for an error raised by the organiser database functions. */
export function staffErrorMessage(message = "") {
  const m = String(message);
  const table = [
    ["RESULTS_NOT_OPEN", "ยังไม่เปิดให้ลงผล · ผู้จัดล็อกไว้จนถึงเวลาเริ่มแข่ง (ดูคู่ได้อย่างเดียว)"],
    ["PLATFORM_ADMIN_ONLY", "เฉพาะเจ้าของระบบเท่านั้น"],
    ["STAFF_ONLY", "บัญชีนี้ไม่มีสิทธิ์จัดการงานนี้ (หรือผู้จัดถูกระงับ)"],
    ["USER_NOT_FOUND", "ไม่พบบัญชีอีเมลนี้ กรุณาสร้างบัญชีใน Supabase ก่อน"],
    ["EXPIRY_IN_PAST", "วันหมดอายุต้องเป็นวันนี้หรือหลังจากนี้"],
    ["ORGANIZER_NOT_FOUND", "ไม่พบผู้จัดรายนี้"],
    ["POOLS_LOCKED_AFTER_PAIRING", "ออกคู่ไปแล้ว จึงเปลี่ยนสายไม่ได้ (ยกเลิกรอบที่ 1 ก่อน)"],
    ["ROUND_OUT_OF_SEQUENCE", "รอบไม่ต่อเนื่อง กรุณาโหลดหน้าใหม่"],
    ["PREVIOUS_ROUND_NOT_FINISHED", "ยังกรอกผลรอบก่อนไม่ครบทุกโต๊ะ"],
    ["PAIRING_MUST_COVER_EACH_PLAYER_ONCE", "รายชื่อในคู่ไม่ตรงกับผู้เล่นในสาย กรุณาโหลดหน้าใหม่แล้วจับคู่อีกครั้ง"],
    ["ONLY_LATEST_ROUND_CAN_BE_CANCELLED", "ยกเลิกได้เฉพาะรอบล่าสุด"],
    ["ROUND_HAS_RESULTS", "รอบนี้มีผลแล้ว จึงยกเลิกไม่ได้"],
    ["LATER_ROUND_ALREADY_PUBLISHED", "ออกคู่รอบถัดไปแล้ว จึงแก้ผลรอบนี้ไม่ได้"],
    ["REGISTRATION_NOT_FOUND", "ไม่พบผู้เล่นคนนี้ในรุ่น กรุณาโหลดหน้าใหม่"],
    ["INVALID_RESULT", "ผลการแข่งขันไม่ถูกต้อง"],
    ["APPLICATION_NOT_FOUND", "ไม่พบใบสมัครนี้ กรุณาโหลดหน้าใหม่"],
    ["ALREADY_DECIDED", "ใบสมัครนี้ได้รับการตัดสินแล้ว กรุณาโหลดหน้าใหม่"],
    ["SEATS_FULL", "รุ่นนี้รับครบจำนวนแล้ว"],
    ["STILL_RESERVE", "คนนี้ยังเป็นสำรอง อนุมัติได้เมื่อมีที่ว่างถึงลำดับของเขา"],
    ["BAD_TARGET_DIVISION", "เลือกรุ่นใหม่ไม่ถูกต้อง กรุณาเลือกรุ่นอื่นในงานเดียวกัน"],
    ["HAS_MATCHES", "นักกีฬาคนนี้ถูกจับคู่ในรุ่นแล้ว จึงเปลี่ยนคน/เปลี่ยนรุ่นไม่ได้ (ถอนตัวได้)"],
    ["ALREADY_IN_DIVISION", "นักกีฬาคนนี้อยู่ในรุ่นใหม่แล้ว"],
    ["REQUEST_NOT_FOUND", "ไม่พบคำขอนี้ กรุณาโหลดหน้าใหม่"],
    ["NO_REFUND", "คำขอนี้ไม่มีเงินคืน"],
    ["DUPLICATE_REVIEW_REQUIRED", "ชื่อนี้ตรงกับนักกีฬาระดับดั้งในทะเบียน ให้ผู้สมัครสมัครใหม่ด้วยแท็บ “มีข้อมูลแล้ว” หรือให้เจ้าของระบบตรวจ"],
    ["VERIFIED_IDENTITY_READ_ONLY", "เปลี่ยนข้อมูลยืนยันตัวตนของนักกีฬาได้เฉพาะเจ้าของระบบ"],
    ["INVALID_MODE", "รูปแบบการรับสมัครไม่ถูกต้อง"],
    ["INVALID_URL", "ลิงก์ต้องขึ้นต้นด้วย https://"],
    ["TITLE_REQUIRED", "กรุณาใส่หัวข้อประกาศ"],
    ["ANNOUNCEMENT_NOT_FOUND", "ไม่พบประกาศนี้ กรุณาโหลดหน้าใหม่"],
    ["duplicate key","มีคู่นี้หรือโต๊ะนี้อยู่แล้ว กรุณาโหลดหน้าใหม่"],
    ["JWT", "หมดเวลาการเข้าสู่ระบบ กรุณาเข้าสู่ระบบใหม่"],
  ];
  for (const [code, text] of table) if (m.includes(code)) return text;
  return "ทำรายการไม่สำเร็จ: " + m.slice(0, 120);
}

function hash(s) {
  let h = 1779033703 ^ s.length;
  for (let i = 0; i < s.length; i++) { h = Math.imul(h ^ s.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  return h >>> 0;
}
function mulberry32(a) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const FORFEIT_CODES = new Set(["black_win_forfeit", "white_win_forfeit", "double_forfeit"]);

/**
 * Rows for standings tables: a player who withdrew or moved to another division before playing here
 * (no game and no bye in this division) is left out. A player who withdrew after playing stays (their games count for SOS).
 */
export function standingRows(rows, matches, byes) {
  const played = new Set();
  for (const m of matches) if (m.state !== "void") { played.add(m.black_athlete_id); played.add(m.white_athlete_id); }
  for (const b of byes) played.add(b.athlete_id);
  return rows.filter((r) => r.athlete_id && (!r.withdrawn || played.has(r.athlete_id)));
}

/**
 * Cross-table (ตารางไขว้) like the organisers' result sheet: for each player, in standings order,
 * one cell per round = the opponent's row number + result ("14+" won against no. 14, "3-" lost, "5=" draw).
 * A pending game shows only the opponent's number; a bye shows "บาย"; forfeits are flagged.
 * `rows` must already be in display order (rank order, withdrawn players last); row numbers are 1..n.
 */
export function crossTable(rows, matches, byes, rounds = 5) {
  const num = new Map(rows.map((r, i) => [r.athlete_id, i + 1]));
  const live = matches.filter((m) => m.state !== "void");
  const maxRound = Math.max(rounds, 0, ...live.map((m) => m.round_number), ...byes.map((b) => b.round_number));
  return rows.map((r) => {
    const cells = [];
    for (let k = 1; k <= maxRound; k++) {
      const m = live.find((x) => x.round_number === k && (x.black_athlete_id === r.athlete_id || x.white_athlete_id === r.athlete_id));
      if (m) {
        const black = m.black_athlete_id === r.athlete_id;
        const opp = black ? m.white_athlete_id : m.black_athlete_id;
        let sign = "", kind = "pending";
        if (m.state === "verified") {
          if (m.result_code === "draw") { sign = "="; kind = "draw"; }
          else if (m.winner_athlete_id === r.athlete_id) { sign = "+"; kind = "win"; }
          else { sign = "-"; kind = "loss"; }
        }
        cells.push({ round: k, text: `${num.get(opp) ?? "?"}${sign}`, kind, opponentId: opp, forfeit: FORFEIT_CODES.has(m.result_code ?? ""), colour: black ? "black" : "white" });
      } else if (byes.some((b) => b.round_number === k && b.athlete_id === r.athlete_id)) {
        cells.push({ round: k, text: "บาย", kind: "bye", forfeit: false, colour: null });
      } else {
        cells.push({ round: k, text: "", kind: "none", forfeit: false, colour: null });
      }
    }
    return { ...r, no: num.get(r.athlete_id), cells };
  });
}

/** Skill levels offered on the web form: 30 คิว … 1 คิว, then 1–9 ดั้ง. */
export const RANK_OPTIONS = [
  ...Array.from({ length: 30 }, (_, i) => `${30 - i} คิว`),
  ...Array.from({ length: 9 }, (_, i) => `${i + 1} ดั้ง`),
];

/** Thai message for an error code returned by gt_apply_v1. */
export function applyErrorMessage(code = "") {
  const table = {
    NOT_FOUND: "ไม่พบรุ่นนี้ หรือยังไม่เปิดเผยแพร่",
    NOT_WEB: "งานนี้ไม่ได้รับสมัครผ่านเว็บ",
    CLOSED: "ไม่อยู่ในช่วงเวลารับสมัคร",
    NAME: "กรุณากรอกชื่อและนามสกุล (เว้นวรรคระหว่างชื่อกับนามสกุล)",
    RANK: "กรุณาเลือกระดับฝีมือ",
    DUPLICATE: "ชื่อนี้สมัครรุ่นนี้ไว้แล้ว ไม่ต้องส่งซ้ำ",
    BUSY: "มีผู้สมัครจำนวนมากในขณะนี้ กรุณาลองใหม่ในอีกสักครู่",
    PHOTO: "อัปโหลดรูปไม่สำเร็จ กรุณาเลือกรูปใหม่",
    CONSENT: "กรุณายืนยันการยินยอมให้แสดงรูปบนเว็บไซต์ หรือเอารูปออก",
  };
  return table[code] ?? "ส่งใบสมัครไม่สำเร็จ กรุณาลองใหม่";
}

/** @param {string|null|undefined} open @param {string|null|undefined} close @param {string} now @param {string|null} [time]
 * Whether a web application can be sent today (Bangkok date, or date and time from bangkokNow()). */
export function registrationWindow(open, close, now, time = null) {
  if (beforeOpening(open, time, now)) return "not_yet";
  if (close && now.slice(0, 10) > close) return "ended";
  return "open";
}
