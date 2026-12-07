import { test } from "node:test";
import assert from "node:assert/strict";
import { groupMissing, lineMessage, payoutMissing, shortDivision } from "./payout-missing.mjs";

const base = { kind: "prize", recipient_label: "ก", detail: "เงินรางวัล รุ่น 1–2 คิว · รองชนะเลิศอันดับ 4", doc_status: "incomplete", receipt_status: "none", fix_fields: [], pay_status: "unpaid", has_account: true };

test("nothing filled = all three missing", () => {
  assert.deepEqual(payoutMissing(base), ["account", "id_copy", "receipt"]);
});

test("account counts when transfer with 10+ digits or cash", () => {
  assert.deepEqual(payoutMissing({ ...base, method: "transfer", bank_name: "กสิกร", account_no: "220-2-86169-8" }), ["id_copy", "receipt"]);
  assert.deepEqual(payoutMissing({ ...base, method: "cash" }), ["id_copy", "receipt"]);
  assert.deepEqual(payoutMissing({ ...base, method: "transfer", bank_name: "กสิกร", account_no: "123" }), ["account", "id_copy", "receipt"]);
});

test("receipt waiting for review is not missing; approved doc clears account and id copy", () => {
  assert.deepEqual(payoutMissing({ ...base, doc_status: "approved", receipt_status: "review" }), []);
  assert.deepEqual(payoutMissing({ ...base, doc_status: "approved" }), ["receipt"]);
});

test("returned for a fix counts the fields to fix", () => {
  assert.deepEqual(payoutMissing({ ...base, method: "cash", id_copy_path: "x.jpg", doc_status: "fix", fix_fields: ["id_copy"], receipt_status: "review" }), ["id_copy"]);
});

test("cancelled items are never listed", () => {
  assert.deepEqual(payoutMissing({ ...base, cancelled_at: "2026-12-07" }), []);
});

test("shortDivision", () => {
  assert.equal(shortDivision(base.detail), "รุ่น 1–2 คิว");
  assert.equal(shortDivision("กรรมการ"), "กรรมการ");
});

test("groups: most missing first, line message has names and no private data", () => {
  const a = { ...base, recipient_label: "สมชาย", pay_status: "paid", account_no: "1234567890" };
  const b = { ...base, recipient_label: "สมหญิง", method: "cash" };
  const c = { ...base, recipient_label: "ครบ", doc_status: "approved", receipt_status: "approved" };
  const g = groupMissing([b, a, c]);
  assert.equal(g.length, 2);
  assert.equal(g[0].items[0].recipient_label, "สมชาย");
  const msg = lineMessage([a, b, c], { title: "ZEER", when: new Date("2026-12-07T08:50:00Z") });
  assert.match(msg, /ไม่ครบ 2 คน/);
  assert.match(msg, /ขาดทั้ง 3 อย่าง/);
  assert.match(msg, /1\. สมชาย \(รุ่น 1–2 คิว · โอนเงินแล้ว\)/);
  assert.match(msg, /ขาดสำเนาบัตรประชาชน \+ ใบรับเงิน/);
  assert.doesNotMatch(msg, /1234567890/);
  assert.doesNotMatch(msg, /ครบ \(/);
});

test("all complete message", () => {
  assert.match(lineMessage([{ ...base, doc_status: "approved", receipt_status: "approved" }], { title: "X" }), /ครบแล้ว/);
});
