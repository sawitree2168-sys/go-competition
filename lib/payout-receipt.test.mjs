import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { jsPDF } from "jspdf";
import { RAISE, receiptMissing, receiptModel, thaiLongDate, thaiMarks, thaiShortDate } from "./payout-receipt.mjs";
import { buildReceiptPdf } from "./payout-receipt-pdf.mjs";

const item = {
  doc_no: "PAY-2569-00019", kind: "referee", title: "ZEER GO KYU WAR 2026", detail: "กรรมการประจำสาย", amount: 1000,
  id_name: "สมชาย ใจดี", address: "1 ถนนพหลโยธิน กรุงเทพฯ", phone: "0812345678", method: "transfer",
  bank_name: "กสิกรไทย", account_name: "สมชาย ใจดี", account_no: "123-4-56789-0", guardian: false,
  payer_name: "TOP CLASS GO", receive_date: "2026-12-08", work_date: "2026-12-05", event_date: "2026-12-05",
};

test("Thai dates: receive date 8 Dec 2569, separate from the work date", () => {
  assert.equal(thaiLongDate("2026-12-08"), "8 ธันวาคม 2569");
  assert.equal(thaiShortDate("2026-12-08"), "08/12/2569");
  const m = receiptModel(item);
  assert.equal(m.receiveDate, "8 ธันวาคม 2569");
  assert.equal(m.receiveDateShort, "08/12/2569");
  assert.equal(m.workDateLabel, "วันที่ปฏิบัติงาน");
  assert.equal(m.workDate, "5 ธันวาคม 2569");
  assert.equal(receiptModel({ ...item, kind: "prize" }).workDateLabel, "วันที่แข่งขัน");
});

test("model: number, payer, amount words come from the stored item", () => {
  const m = receiptModel(item);
  assert.equal(m.docNo, "PAY-2569-00019");
  assert.equal(m.kindLabel, "ค่าตอบแทนกรรมการ");
  assert.equal(m.payer.name, "TOP CLASS GO");
  assert.equal(m.amount, "1,000.00");
  assert.equal(m.amountWords, "หนึ่งพันบาทถ้วน");
  assert.deepEqual(m.bank, { name: "กสิกรไทย", accountName: "สมชาย ใจดี", accountNo: "123-4-56789-0" });
  assert.equal(receiptModel({ ...item, method: "cash" }).bank, null);
  assert.equal(m.payer.signer, ""); // signatures are never filled in
});

test("missing fields tell exactly what to fill (ID copy not required for the receipt)", () => {
  assert.deepEqual(receiptMissing(item), []);
  assert.deepEqual(receiptMissing({ ...item, address: " ", phone: "081" }), ["address", "phone"]);
  assert.deepEqual(receiptMissing({ ...item, account_no: "12" }), ["bank"]);
  assert.deepEqual(receiptMissing({ ...item, method: null }), ["method"]);
  assert.deepEqual(receiptMissing({ ...item, guardian: true, guardian_name: "" }), ["guardian"]);
});

test("Thai marks: tone above an upper vowel is raised, marks over ป/ฟ shift left", () => {
  const ti = thaiMarks("ที่อยู่");
  assert.equal(ti.plain, "ทีอยู่");
  assert.deepEqual(ti.moved, [{ index: 2, ch: "่", dx: 0, dy: RAISE }]);
  const pin = thaiMarks("ปิ่น");
  assert.equal(pin.plain, "ปน");
  assert.equal(pin.moved.length, 2);
  assert.ok(pin.moved.every((x) => x.dx < 0));
  assert.equal(thaiMarks("น้ำ").moved[0].dy, RAISE);
  assert.deepEqual(thaiMarks("ค่าตอบแทน").moved, []); // a lone tone mark keeps its normal spot
});

test("PDF: one A4 page, embedded Thai font, same number on every reprint", () => {
  const font = (w) => readFileSync(new URL(`../public/fonts/sarabun/Sarabun-${w}.ttf`, import.meta.url)).toString("base64");
  const env = { jsPDF, regular: font("Regular"), bold: font("Bold") };
  const a = buildReceiptPdf(env, item), b = buildReceiptPdf(env, item);
  assert.equal(a.getNumberOfPages(), 1);
  const size = a.internal.pageSize;
  assert.equal(Math.round(size.getWidth()), 210);
  assert.equal(Math.round(size.getHeight()), 297);
  const raw = a.output();
  assert.match(raw, /\/FontFile2/);
  assert.match(raw, /\/BaseFont \/Sarabun/);
  assert.equal(receiptModel(item).docNo, receiptModel({ ...item }).docNo);
  assert.equal(b.getNumberOfPages(), 1);
});
