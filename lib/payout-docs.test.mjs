import test from "node:test";
import assert from "node:assert/strict";
import { bahtText, evidenceText, fileExt, formatBaht } from "./payout-docs.mjs";

test("baht text", () => {
  assert.equal(bahtText(0), "ศูนย์บาทถ้วน");
  assert.equal(bahtText(1), "หนึ่งบาทถ้วน");
  assert.equal(bahtText(11), "สิบเอ็ดบาทถ้วน");
  assert.equal(bahtText(21), "ยี่สิบเอ็ดบาทถ้วน");
  assert.equal(bahtText(100), "หนึ่งร้อยบาทถ้วน");
  assert.equal(bahtText(101), "หนึ่งร้อยเอ็ดบาทถ้วน");
  assert.equal(bahtText(1500), "หนึ่งพันห้าร้อยบาทถ้วน");
  assert.equal(bahtText(3000), "สามพันบาทถ้วน");
  assert.equal(bahtText(1234.5), "หนึ่งพันสองร้อยสามสิบสี่บาทห้าสิบสตางค์");
  assert.equal(bahtText(10000000), "สิบล้านบาทถ้วน");
  assert.equal(bahtText(1000001), "หนึ่งล้านเอ็ดบาทถ้วน");
  assert.equal(bahtText(0.25), "ศูนย์บาทยี่สิบห้าสตางค์");
});

test("evidence wording per kind", () => {
  assert.equal(evidenceText("referee", "ZEER GO KYU WAR 2026"), "ใช้เป็นหลักฐานการรับค่าตอบแทนกรรมการ งาน ZEER GO KYU WAR 2026 เท่านั้น");
  assert.equal(evidenceText("prize", "ZEER GO KYU WAR 2026"), "ใช้เป็นหลักฐานการรับเงินรางวัล งาน ZEER GO KYU WAR 2026 เท่านั้น");
});

test("files and money format", () => {
  assert.equal(fileExt({ type: "application/pdf" }), "pdf");
  assert.equal(fileExt({ type: "image/jpeg" }), "jpg");
  assert.equal(fileExt({ type: "image/heic" }), null);
  assert.equal(formatBaht(1500), "1,500.00");
});
