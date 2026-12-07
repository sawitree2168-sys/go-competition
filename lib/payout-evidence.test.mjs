import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { jsPDF } from "jspdf";
import { buildEvidencePdf, buildIdCopyPdf, buildSignedReceiptPdf, clampCrop, idCopyFileName, signedReceiptFileName, cropPixels, evidenceFileName, evidenceHeading, fitRect } from "./payout-evidence.mjs";

const font = (f) => readFileSync(new URL(`../public/fonts/sarabun/${f}`, import.meta.url)).toString("base64");
// 2×1 red PNG
const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAIAAAB7QOjdAAAAD0lEQVR4nGP4z8Dwn4EBAAj+Af9IxWaQAAAAAElFTkSuQmCC";

const item = {
  doc_no: "PAY-2569-00019", kind: "referee", title: "ZEER GO KYU WAR 2026", detail: "กรรมการ", amount: 1000,
  id_name: "อาจารี วงศ์เศรษฐนันท์", address: "กทม.", phone: "0909900749", method: "transfer", bank_name: "กสิกรไทย",
  account_name: "อาจารี วงศ์เศรษฐนันท์", account_no: "232-1-69423-6", guardian: false, payer_name: "TOP CLASS GO",
  receive_date: "2026-12-08", pay_status: "paid", paid_on: "2026-12-08", paid_amount: 1000, paid_method: "transfer",
};

test("fitRect keeps the aspect ratio and stays inside the box", () => {
  const tall = fitRect(1000, 2000, 10, 10, 100, 100);
  assert.deepEqual(tall, { x: 35, y: 10, w: 50, h: 100 });
  const wide = fitRect(400, 100, 0, 0, 180, 250);
  assert.equal(wide.w, 180); assert.equal(wide.h, 45); assert.equal(wide.y, 102.5);
  assert.throws(() => fitRect(0, 10, 0, 0, 1, 1));
});

test("crop is clamped inside the picture with a minimum size", () => {
  assert.deepEqual(clampCrop({ x: -0.2, y: 0.5, w: 2, h: 0.9 }), { x: 0, y: 0.5, w: 1, h: 0.5 });
  assert.deepEqual(clampCrop({ x: 0.99, y: 0, w: 0.001, h: 1 }), { x: 0.95, y: 0, w: 0.05, h: 1 });
  assert.deepEqual(clampCrop(null), { x: 0, y: 0, w: 1, h: 1 });
});

test("rotating 90° swaps width/height before cropping", () => {
  const p = cropPixels(4000, 3000, 90, { x: 0.25, y: 0.1, w: 0.5, h: 0.8 });
  assert.deepEqual(p, { rotW: 3000, rotH: 4000, sx: 750, sy: 400, sw: 1500, sh: 3200 });
  assert.equal(cropPixels(4000, 3000, -180, { x: 0, y: 0, w: 1, h: 1 }).rotW, 4000);
});

test("names and headings per kind", () => {
  assert.equal(evidenceHeading("referee"), "หลักฐานการจ่ายค่าตอบแทนกรรมการ");
  assert.equal(evidenceHeading("prize"), "หลักฐานการจ่ายเงินรางวัล");
  assert.equal(evidenceFileName(item), "หลักฐานการจ่าย PAY-2569-00019 อาจารี วงศ์เศรษฐนันท์.pdf");
});

test("PDF: page 1 summary + pictures, one page per signed receipt, all A4", () => {
  const env = { jsPDF, regular: font("Sarabun-Regular.ttf"), bold: font("Sarabun-Bold.ttf") };
  const img = { data: PNG, w: 2, h: 1 };
  const pdf = buildEvidencePdf(env, item, { idCopy: img, slip: img, receipt: [img] }, { printedAt: new Date("2026-12-07T06:00:00Z") });
  assert.equal(pdf.getNumberOfPages(), 2);
  const size = pdf.internal.pageSize;
  assert.equal(Math.round(size.getWidth()), 210); assert.equal(Math.round(size.getHeight()), 297);
  const one = buildEvidencePdf(env, { ...item, pay_status: "unpaid" }, { idCopy: null, slip: null, receipt: [] });
  assert.equal(one.getNumberOfPages(), 1);
});

test("ID copy PDF: one A4 page, needs a picture, safe file name", () => {
  const env = { jsPDF, regular: font("Sarabun-Regular.ttf"), bold: font("Sarabun-Bold.ttf") };
  const pdf = buildIdCopyPdf(env, { ...item, guardian: true, guardian_name: "ผู้ปกครอง", guardian_relation: "บิดา" }, { data: PNG, w: 2, h: 1 });
  assert.equal(pdf.getNumberOfPages(), 1);
  assert.equal(Math.round(pdf.internal.pageSize.getWidth()), 210);
  assert.throws(() => buildIdCopyPdf(env, item, null));
  assert.equal(idCopyFileName({ doc_no: "PAY-2569-00055", id_name: "ก/ข" }), "สำเนาบัตรประชาชน PAY-2569-00055 ก-ข.pdf");
});

test("signed receipt PDF: one A4 page per page sent", () => {
  const env = { jsPDF, regular: font("Sarabun-Regular.ttf"), bold: font("Sarabun-Bold.ttf") };
  const img = { data: PNG, w: 2, h: 1 };
  assert.equal(buildSignedReceiptPdf(env, item, [img]).getNumberOfPages(), 1);
  assert.equal(buildSignedReceiptPdf(env, item, [img, img]).getNumberOfPages(), 2);
  assert.throws(() => buildSignedReceiptPdf(env, item, []));
  assert.equal(signedReceiptFileName({ doc_no: "PAY-2569-00055", id_name: "กวินวัชร์" }), "ใบรับเงินที่ลงนามแล้ว PAY-2569-00055 กวินวัชร์.pdf");
});
