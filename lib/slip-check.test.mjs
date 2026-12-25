import test from "node:test";
import assert from "node:assert/strict";
import { readSlipCheck } from "./slip-check.mjs";
const good = { success: true, data: { isDuplicate: false, matchedAccount: { id: 1 }, amountInSlip: 300, rawSlip: { transRef: "ABC", date: "2026-12-26T10:00:00+07:00", amount: { amount: 300 } } } };
test("real transfer", () => assert.deepEqual(readSlipCheck(200, good), { code: "ok", ref: "ABC", amount: 300, at: "2026-12-26T03:00:00.000Z", matched: true }));
test("other receiver is not a match", () => assert.equal(readSlipCheck(200, { ...good, data: { ...good.data, matchedAccount: null } }).matched, false));
test("never ok on odd answers", () => {
  for (const [s, b] of [[200, {}], [200, null], [500, good], [401, { success: false, error: { code: "INVALID_API_KEY" } }], [200, { success: true, data: { rawSlip: { transRef: "A" } } }]]) assert.equal(readSlipCheck(s, b).code, "error");
  assert.equal(readSlipCheck(404, { success: false, error: { code: "SLIP_PENDING" } }).code, "wait");
  assert.equal(readSlipCheck(404, { success: false, error: { code: "SLIP_NOT_FOUND" } }).code, "not_found");
});
