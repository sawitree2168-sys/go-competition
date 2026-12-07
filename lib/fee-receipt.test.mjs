import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { jsPDF } from "jspdf";
import { buildFeeReceiptPdf, feeMissing, feeReceiptFileName, feeTotal } from "./fee-receipt.mjs";

const font = (f) => readFileSync(new URL(`../public/fonts/sarabun/${f}`, import.meta.url)).toString("base64");
const env = { jsPDF, regular: font("Sarabun-Regular.ttf"), bold: font("Sarabun-Bold.ttf") };
const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAIAAAB7QOjdAAAAD0lEQVR4nGP4z8Dwn4EBAAj+Af9IxWaQAAAAAElFTkSuQmCC";
const base = {
  receipt_no: "REC-2569-00001", issue_date: "2026-12-07", payer_name: "โรงเรียนตัวอย่าง", paid_by: "ครูสมใจ",
  event_title: "ZEER GO KYU WAR 2026", event_date: "2026-12-05", lines: [{ name: "ก ข", division: "รุ่น 1–2 คิว", amount: 500 }, { name: "ค ง", division: "รุ่น 3–4 คิว", amount: 500 }],
  extras: [{ label: "ค่าเสื้อ", amount: 250.5 }], paid_on: "2026-11-28", method: "transfer", receiver_org: "TOP CLASS GO", receiver_name: "ผู้รับ",
};

test("total adds athletes and other items", () => {
  assert.equal(feeTotal(base), 1250.5);
  assert.equal(feeTotal({ lines: [], extras: [] }), 0);
});

test("missing fields before the receipt can be issued", () => {
  assert.deepEqual(feeMissing(base), []);
  assert.deepEqual(feeMissing({ ...base, payer_name: " ", paid_on: null, method: null, receiver_name: "" }), ["ได้รับเงินจาก", "วันที่รับเงิน", "วิธีชำระ", "ชื่อผู้รับเงิน"]);
  assert.deepEqual(feeMissing({ ...base, lines: [], extras: [] }), ["รายการ", "จำนวนเงิน"]);
});

test("PDF: A4, one page for a short list, more pages for a long list, signature optional", () => {
  const one = buildFeeReceiptPdf(env, { ...base, signature: { data: PNG, w: 2, h: 1 }, signed_on: "2026-12-07" });
  assert.equal(one.getNumberOfPages(), 1);
  assert.equal(Math.round(one.internal.pageSize.getWidth()), 210);
  const many = Array.from({ length: 30 }, (_, i) => ({ name: `คนที่ ${i + 1}`, division: "รุ่น 1–2 คิว", amount: 500 }));
  assert.ok(buildFeeReceiptPdf(env, { ...base, lines: many }).getNumberOfPages() >= 2);
  assert.equal(buildFeeReceiptPdf(env, { ...base, lines: [], extras: [] }).getNumberOfPages(), 1);
});

test("file name is safe", () => {
  assert.equal(feeReceiptFileName({ receipt_no: "REC-2569-00001", payer_name: "รร./ตัวอย่าง" }), "ใบเสร็จรับเงิน REC-2569-00001 รร.-ตัวอย่าง.pdf");
});
