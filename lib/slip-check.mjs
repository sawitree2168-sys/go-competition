/**
 * Reads an EasySlip v2 answer (POST /v2/verify/bank) into what gt_supporter_auto_result_v1 needs.
 * Anything unexpected becomes "error", which leaves the gift waiting for the admin; it never confirms money.
 */
export function readSlipCheck(httpStatus, body) {
  if (httpStatus === 200 && body?.success === true && body.data?.rawSlip) {
    const d = body.data, raw = d.rawSlip, amount = Number(raw.amount?.amount);
    if (!raw.transRef || !Number.isFinite(amount) || Number.isNaN(Date.parse(raw.date))) return { code: "error" };
    return { code: "ok", ref: String(raw.transRef).slice(0, 100), amount, at: new Date(raw.date).toISOString(), matched: Boolean(d.matchedAccount) };
  }
  const code = body?.error?.code;
  if (code === "SLIP_PENDING") return { code: "wait" };
  if (code === "SLIP_NOT_FOUND" || code === "INVALID_IMAGE_FORMAT") return { code: "not_found" };
  return { code: "error" };
}
