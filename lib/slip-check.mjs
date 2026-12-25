/**
 * Reads a SlipOK answer (API guide 1.13, sent with log=true) into what gt_supporter_auto_result_v1 needs.
 * Anything unexpected becomes "error", which leaves the gift waiting for the admin; it never confirms money.
 */
function slip(d) {
  const amount = Number(d?.amount);
  const t = d?.transDate, when = d?.transTimestamp || (/^\d{8}$/.test(t ?? "") ? `${t.slice(0, 4)}-${t.slice(4, 6)}-${t.slice(6)}T${d.transTime}+07:00` : "");
  if (!d?.transRef || d.amount == null || !Number.isFinite(amount) || Number.isNaN(Date.parse(when))) return null;
  return { ref: String(d.transRef).slice(0, 100), amount, at: new Date(when).toISOString() };
}
export function readSlipCheck(httpStatus, body) {
  const s = slip(body?.data);
  // With log=true success also means: receiver is the account registered at SlipOK and the slip was not seen before.
  if (httpStatus === 200 && body?.success === true && body.data?.success === true) return s ? { code: "ok", ...s, matched: true } : { code: "error" };
  if (httpStatus !== 400) return { code: "error" };
  switch (Number(body?.code)) {
    case 1014: return s ? { code: "ok", ...s, matched: false } : { code: "error" };
    case 1012: return s ? { code: "dup", ref: s.ref } : { code: "error" };
    case 1009: case 1010: return { code: "wait" };
    case 1005: case 1006: case 1007: case 1008: case 1011: return { code: "not_found" };
    default: return { code: "error" };
  }
}
/** Free checks left this month. Going over is charged per slip, so the caller stops at 0. */
export const freeChecksLeft = (body) => (body?.success === true ? Math.max(0, Number(body.data?.quota) || 0) + Math.max(0, Number(body.data?.specialQuota) || 0) : 0);
