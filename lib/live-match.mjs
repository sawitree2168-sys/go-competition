// LIVE MATCH STATUS: turns the public counts (gt_public_live_status_v1) into one message. Rules only, no AI.
// Guide: docs/LIVE_MATCH_STATUS_V1.md

export const DEFAULT_REMINDER = "หากแข่งขันเสร็จแล้ว กรุณาแจ้งผลต่อกรรมการประจำสาย";
/** Online events: players can send results on the site, so the reminder says so. */
export const ONLINE_REMINDER = "หากแข่งขันเสร็จแล้ว กรุณาแจ้งผลการแข่งขันผ่านเว็บไซต์";
export const LIVE_DEFAULTS = {
  enabled: true, show_message: true, show_table: true, notify_3: true, notify_2: true, notify_1: true,
  notify_complete: true, notify_new_round: true, reminder_text: null, openchat_enabled: false, openchat_name: null, openchat_url: null,
};
/** A newly announced round shows "ประกาศแล้ว" for this long, or until the clock starts or the first result. */
export const NEW_ROUND_MS = 15 * 60_000;

const bangkokDay = (ms) => new Date(ms + 7 * 3600_000).toISOString().slice(0, 10);

/** Only LINE links may be opened from the OpenChat button. Returns a clean link or null. */
export function openChatUrl(value) {
  const text = String(value ?? "").trim();
  if (!/^https:\/\/(line\.me|lin\.ee|openchat\.line\.me)\/[^\s<>"]+$/i.test(text) || text.length > 300) return null;
  return text;
}

export const livePercent = (row) => (row.total > 0 ? Math.floor((row.reported / row.total) * 100) : 100);

/**
 * @param {any} row one entry of gt_public_live_status_v1().rows
 * @param {Record<string, any>} [settings]
 * @param {{ now?: number, eventDate?: string | null, online?: boolean }} [options]
 * @returns {{ state: string, tone: "info"|"wait"|"done", text: string | null, note: string | null }}
 * row = null/undefined when no round has been announced yet.
 */
export function liveMessage(row, settings = LIVE_DEFAULTS, { now = Date.now(), eventDate = null, online = false } = {}) {
  const s = { ...LIVE_DEFAULTS, ...settings };
  const out = (state, tone, text, note = null) => ({ state, tone, text: s.show_message ? text : null, note: s.show_message ? note : null });
  const today = bangkokDay(now);
  const day = eventDate ? String(eventDate).slice(0, 10) : null;
  const ready = "กรุณาตรวจสอบผลจับคู่และเตรียมตัวแข่งขัน";
  if (!row || !row.round) return out("not_started", "info", ready);
  const r = row.round;
  const playing = () => out("playing", "wait", `ขณะนี้อยู่ระหว่างการแข่งขันรอบที่ ${r}`);

  if (row.pending === 0) {
    const last = r >= row.planned || Boolean(day && day < today);
    if (row.review === 0 && last) return out("finished", "done", "การแข่งขันรุ่นนี้เสร็จสิ้นแล้ว");
    if (row.review === 0 && row.confirmed) return out("confirmed", "done", "อยู่ระหว่างจัดทำผลจับคู่รอบถัดไป");
    return out("all_reported", "done", s.notify_complete ? "ได้รับผลการแข่งขันครบทุกคู่แล้ว อยู่ระหว่างตรวจสอบ" : "กรุณารอประกาศผลจับคู่");
  }
  if (row.reported === 0) {
    if (r === 1 && day && day > today) return out("not_started", "info", ready);
    const fresh = row.published_at && now - Date.parse(row.published_at) < NEW_ROUND_MS;
    if (s.notify_new_round && fresh && !row.started) return out("new_round", "info", `ประกาศผลจับคู่รอบที่ ${r} เรียบร้อยแล้ว`);
    return playing();
  }
  if (row.pending <= 3 && s[`notify_${row.pending}`]) {
    const boards = online && s.show_table && Array.isArray(row.pending_boards) ? row.pending_boards : [];
    if (boards.length > 1) return out(`left_${row.pending}`, "wait", `ขณะนี้รอแจ้งผลโต๊ะที่ ${boards.slice(0, -1).join(", ")} และ ${boards.at(-1)}`, s.reminder_text || ONLINE_REMINDER);
    if (row.pending > 1) return out(`left_${row.pending}`, "wait", `ขณะนี้เหลืออีก ${row.pending} คู่ที่ยังไม่ได้แจ้งผลการแข่งขัน`);
    const text = s.show_table && row.pending_board ? `ขณะนี้รอผลการแข่งขันโต๊ะที่ ${row.pending_board}` : "ขณะนี้เหลืออีก 1 คู่ที่ยังไม่ได้แจ้งผลการแข่งขัน";
    return out("left_1", "wait", text, s.reminder_text || (online ? ONLINE_REMINDER : DEFAULT_REMINDER));
  }
  return playing();
}
