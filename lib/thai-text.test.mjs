import test from "node:test";
import assert from "node:assert/strict";
import { keepDates } from "./thai-text.mjs";

test("a date or a time never splits over two lines", () => {
  assert.equal(keepDates("ภายใน 30 มกราคม 2570 เวลา 23.59 น. คืน"), "ภายใน 30\u00a0มกราคม\u00a02570 เวลา\u00a023.59\u00a0น. คืน");
  assert.equal(keepDates("31 มกราคม – 9 กุมภาพันธ์ 2570"), "31\u00a0มกราคม – 9\u00a0กุมภาพันธ์\u00a02570");
  assert.equal(keepDates("ถึง 30 ม.ค. 2570"), "ถึง 30\u00a0ม.ค.\u00a02570");
  assert.equal(keepDates("ช่วง 4–14 กุมภาพันธ์ 2570"), "ช่วง 4\u2060–\u206014\u00a0กุมภาพันธ์\u00a02570");
  assert.equal(keepDates(null), "");
});
