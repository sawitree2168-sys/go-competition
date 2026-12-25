import test from "node:test";
import assert from "node:assert/strict";
import { freeChecksLeft, readSlipCheck } from "./slip-check.mjs";
const d = { success: true, transRef: "ABC", transDate: "20261226", transTime: "10:00:00", amount: 300 };
const read = { ref: "ABC", amount: 300, at: "2026-12-26T03:00:00.000Z" };
test("real transfer to the registered account", () => {
  assert.deepEqual(readSlipCheck(200, { success: true, data: d }), { code: "ok", ...read, matched: true });
  assert.equal(readSlipCheck(200, { success: true, data: { ...d, transTimestamp: "2026-12-26T03:00:01.000Z" } }).at, "2026-12-26T03:00:01.000Z");
});
test("other receiver, repeated, waiting, unreadable", () => {
  assert.deepEqual(readSlipCheck(400, { code: 1014, data: d }), { code: "ok", ...read, matched: false });
  assert.deepEqual(readSlipCheck(400, { code: 1012, data: d }), { code: "dup", ref: "ABC" });
  assert.equal(readSlipCheck(400, { code: 1010, data: { delay: 8 } }).code, "wait");
  assert.equal(readSlipCheck(400, { code: 1007 }).code, "not_found");
});
test("never ok on odd answers", () => {
  for (const [s, b] of [[200, {}], [200, null], [500, { success: true, data: d }], [401, { code: 1002 }], [400, { code: 1004 }], [400, { code: 1013, data: d }], [200, { success: true, data: { success: true, transRef: "A" } }], [200, { success: true, data: { ...d, amount: null } }]]) assert.equal(readSlipCheck(s, b).code, "error");
});
test("quota", () => { assert.equal(freeChecksLeft({ success: true, data: { quota: 3, specialQuota: 2 } }), 5); assert.equal(freeChecksLeft({ success: true, data: { quota: -4 } }), 0); assert.equal(freeChecksLeft(null), 0); });
