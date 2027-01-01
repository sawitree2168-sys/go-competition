// เวลาเปิดรับสมัคร. "Now" is a Bangkok "YYYY-MM-DDTHH:MM" string; dates compare as text. The database checks the same rule (gt_private.registration_opened_v1).

/** @param {Date} [d] */
export const bangkokNow = (d = new Date()) =>
  new Date(d.getTime() + 7 * 3600000).toISOString().slice(0, 16);

/** @param {string|null} [time] 
 * "10:00:00" → "10:00"; midnight and empty = no time to show. */
export function openTime(time) {
  const t = String(time ?? "").slice(0, 5);
  return /^\d{2}:\d{2}$/.test(t) && t !== "00:00" ? t : "";
}

/** @param {string|null} [time]
 * " เวลา 10:00 น." after the opening date, or "". */
export const openTimeText = (time) => (openTime(time) ? ` เวลา\u00a0${openTime(time)}\u00a0น.` : "");

/** @param {string|null|undefined} openDate @param {string|null|undefined} time @param {string} now
 * Not open yet? `now` may be a date only (then a day that opens later than midnight counts as not open). */
export function beforeOpening(openDate, time, now) {
  if (!openDate) return false;
  const t = openTime(time);
  return now < (t ? `${openDate}T${t}` : openDate);
}
