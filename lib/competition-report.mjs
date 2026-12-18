import { pointsFor } from './competition-day.mjs';
const samePool = (row, pool) => (row.pool_label ?? '') === (pool ?? '');
/** Confirmed score immediately BEFORE this game, never the final standings score. */
export function scoreBeforeRound(matches, byes, athleteId, round, pool = '') {
  return matches.filter(m => m.state === 'verified' && m.round_number < round && samePool(m, pool)
    && (m.black_athlete_id === athleteId || m.white_athlete_id === athleteId))
    .reduce((sum, m) => sum + pointsFor(m, athleteId), 0)
    + byes.filter(b => b.athlete_id === athleteId && b.round_number < round && samePool(b, pool)).length;
}
/** Opponent numbers reference the visible standings for that SAME pool, including under search. */
export function wallCell(matches, byes, standings, athleteId, round, pool = '') {
  const match = matches.find(m => m.state !== 'void' && m.round_number === round && samePool(m, pool)
    && (m.black_athlete_id === athleteId || m.white_athlete_id === athleteId));
  if (!match) return byes.some(b => b.athlete_id === athleteId && b.round_number === round && samePool(b, pool))
    ? { text: 'BYE +', tone: 'win', label: 'ได้บาย', opponent: null, opponent_athlete_id: null } : { text: '–', tone: 'empty', label: 'ยังไม่มีคู่แข่งขัน', opponent: null, opponent_athlete_id: null };
  const opponent = match.black_athlete_id === athleteId ? match.white_athlete_id : match.black_athlete_id;
  const person = standings.find(s => s.athlete_id === opponent && samePool(s, pool));
  const number = person?.pos ?? '?';
  const name = person?.display_name || 'คู่แข่ง';
  // Who they met, for the round popup in the wall list.
  const met = { opponent: person?.display_name || null, opponent_athlete_id: opponent };
  if (match.state !== 'verified') return { text: `${number} ·`, tone: 'pending', label: `${name} · รอยืนยันผล`, ...met };
  if (match.result_code === 'draw') return { text: `${number} =`, tone: 'draw', label: `${name} · เสมอ`, ...met };
  const won = match.winner_athlete_id === athleteId;
  return { text: `${number}${won ? '+' : '−'}`, tone: won ? 'win' : 'loss', label: `${name} · ${won ? 'ชนะ' : 'แพ้'}`, ...met };
}
