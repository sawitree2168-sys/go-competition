import test from "node:test";
import assert from "node:assert/strict";
import { directionOf, lineAmount, statusLabel, summarize } from "./finance.mjs";

test("quantity × unit price, or a lump sum", () => {
  assert.equal(lineAmount("5", "700", ""), 3500);
  assert.equal(lineAmount("40", "35.5", "1"), 1420);
  assert.equal(lineAmount("", "", "2500"), 2500);
});

test("category direction and status wording", () => {
  assert.equal(directionOf("staff"), "expense");
  assert.equal(directionOf("sponsor"), "income");
  assert.equal(statusLabel("income", "done"), "รับแล้ว");
  assert.equal(statusLabel("expense", "pending"), "รอจ่าย");
});

test("summary: balance is money actually in hand, projected is after everything settles", () => {
  const s = summarize([
    { direction: "income", category: "entry_fee", amount: 86000, status: "done" },
    { direction: "income", category: "entry_fee", amount: 14000, status: "pending" },
    { direction: "expense", category: "staff", amount: 3500, status: "pending" },
    { direction: "expense", category: "referee_pay", amount: 1000, status: "done" },
  ]);
  assert.equal(s.income, 100000);
  assert.equal(s.expense, 4500);
  assert.equal(s.balance, 85000);
  assert.equal(s.projected, 95500);
  assert.equal(s.expensePending, 3500);
  assert.equal(s.byCat.entry_fee.total, 100000);
});

test("short Thai date and category labels", async () => {
  const { shortThaiDate, catShort } = await import("./finance.mjs");
  assert.equal(shortThaiDate("2026-12-05"), "5 ธ.ค. 69");
  assert.equal(shortThaiDate(null), "");
  assert.equal(catShort("referee_pay"), "กรรมการ");
});
