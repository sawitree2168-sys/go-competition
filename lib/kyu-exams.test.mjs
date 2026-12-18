import test from "node:test";
import assert from "node:assert/strict";
import { examKyu, examPasses, levelWithExam } from "./kyu-exams.mjs";

test("reads every exam wording in the directory", () => {
  for (const [t, k] of [["สอบผ่าน 5 K (12/10/2025)", 5], ["สอบผ่าน 1 K", 1], ["สอบผ่าน 8 คิว วันที่ 5/7/68", 8], ["สอบผ่านระดับ 3 K", 3], ["ผ่าน 12 K (26/7/69)", 12]]) assert.equal(examKyu(t), k);
});
test("a competition result is never an exam", () => {
  for (const t of ["ที่ 3 รุ่น 5-6 Kyu", "รุ่น 5-6 คิว", "ไม่ผ่าน 5 K", "ผ่านเข้ารอบ 8 คน", "สอบผ่าน 18 K", "", null]) assert.equal(examKyu(t), null);
});
test("steps go up, keep the first date and are not filled in", () => {
  const s = examPasses([{ d: "2026-07-13", e: "B (13/7/69)", t: "ผ่าน 1 K" }, { d: "2025-03-16", e: "A", t: "สอบผ่าน 1 K" }, { d: null, e: "C", t: "สอบผ่าน 4 K" }, { d: "2026-01-01", e: "X", t: "ที่ 1 รุ่น 3-4 Kyu" }]);
  assert.deepEqual(s, [{ kyu: 4, date: null, event: "C" }, { kyu: 1, date: "2025-03-16", event: "A" }]);
});
test("an exam is a floor, a stronger division or a dan grade stays", () => {
  assert.equal(levelWithExam("7 คิว", 5), "5 คิว");
  assert.equal(levelWithExam("5 คิว", 8), "5 คิว");
  assert.equal(levelWithExam("1 ดั้ง", 1), "1 ดั้ง");
  assert.equal(levelWithExam(null, 9), "9 คิว");
  assert.equal(levelWithExam("7 คิว", null), "7 คิว");
});
