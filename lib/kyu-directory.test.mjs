import { test } from "node:test";
import assert from "node:assert/strict";
import { headerDate, nameKey, parseKyuDirectory, recStrength, resultPlace, resultStrength } from "./kyu-directory.mjs";

test("strength of results", () => {
  assert.equal(resultStrength("ที่ 3 รุ่น 1-2 Kyu"), 6);
  assert.equal(resultStrength("ที่ 1 รุ่น 7-8 คิว"), 3);
  assert.equal(resultStrength("ที่ 2 รุ่น 9 - 15 Kyu สาย B กระดาน 9"), 0);
  assert.equal(resultStrength("ที่ 1 รุ่น 9 - 15 Kyu สาย A กระดาน 13"), 1);
  assert.equal(resultStrength("ที่ 1 รุ่น Friendship 13x13"), 1);
  assert.equal(resultStrength("ที่ 2 รุ่น 12 Kyu กระดาน 19x19"), 2);
  assert.equal(resultStrength("ที่ 3 รุ่น 1-4 K สาย A"), 6);
  assert.equal(resultStrength("ที่ 2 รุ่น High Kyu ( 1-4 K )"), 6);
  assert.equal(resultStrength("ที่ 1 รุ่น 19x19"), 2);
});

test("place, rec level, dates, names", () => {
  assert.equal(resultPlace("ที่ 3 รุ่น 1-2 Kyu"), 3);
  assert.equal(resultPlace("สอบผ่าน 8 K (1/4/2024)"), null);
  assert.equal(recStrength("8"), 3);
  assert.equal(recStrength("Dan"), 7);
  assert.equal(recStrength("19x19"), 2);
  assert.equal(recStrength("1*"), 6);
  assert.equal(recStrength("#N/A"), null);
  assert.equal(headerDate("Rayong Go Open 2026 (29/11/26)"), "2026-11-29");
  assert.equal(headerDate("สอบวัดระดับฝืมือ จังหวัดชลบุรี (17/10/69)"), "2026-10-17");
  assert.equal(headerDate("Rangsit Go Open 2025 (15-16/11/68)"), "2025-11-16");
  assert.equal(nameKey("ด.ช. ภีมพศ  ไตรเลิศสมุทร"), nameKey("ภีมพศ ไตรเลิศสมุทร"));
});

test("parse rows", () => {
  const rows = [
    ["เลขที่คิว", "วันที่อัพเดท", "ชื่อ-สกุล", "ระดับคิว", "ระดับที่ควรแข่ง", "Rayong Go Open 2026 (29/11/26)", "Buddy (9/8/69)"],
    ["K2355", "", "ปรัชญ์ปวีร์ ศรีคำภา", "", "19x19", "ที่ 1 รุ่น Friendship 13x13", ""],
    ["", "", "", "", "", "", ""],
  ];
  const [p] = parseKyuDirectory(rows);
  assert.equal(p.kyu_no, "K2355");
  assert.equal(p.rec_strength, 2);
  assert.deepEqual(p.results, [{ e: "Rayong Go Open 2026 (29/11/26)", d: "2026-11-29", t: "ที่ 1 รุ่น Friendship 13x13", p: 1, s: 1 }]);
});

test("bare ranges and open kyu", () => {
  assert.equal(resultStrength("ที่ 1 รุ่น 5-6"), 4);
  assert.equal(resultStrength("ที่ 2 รุ่น Open Kyu Division"), 6);
  assert.equal(headerDate("Robinson 2025 20/4/2025)"), "2025-04-20");
});

test("below N kyu means weaker than N", () => {
  assert.equal(resultStrength("ที่ 3 รุ่น ต่ำกว่า 8 Kyu กระดาน 19x19"), 2);
  assert.equal(resultStrength("ที่ 3 รุ่น Standard F-2 (ต่ำกว่า 12K) กระดาน 19"), 2);
  assert.equal(resultStrength("ที่ 1 รุ่น ต่ำกว่า 8 K ทีม 9x9"), 0);
  assert.equal(resultStrength("ที่ 3 รุ่น 8 Kyu"), 3);
});
