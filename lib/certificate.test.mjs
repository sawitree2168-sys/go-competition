import test from "node:test";
import assert from "node:assert/strict";
import { awardEn, awardOf, certLangs, decideAward, divisionEn, fileName, groupLabel, jpegToPdf, jpegsToPdf } from "./certificate.mjs";

test("award wording", () => {
  assert.equal(awardOf({ open: false, kind: null }).ready, false);
  assert.equal(awardOf({ open: false, kind: null }).type, "รอออกใบประกาศ");
  assert.deepEqual(awardOf({ open: true, kind: "placement", pos: 1 }), { ready: true, award: "ชนะเลิศ", type: "รางวัลชนะเลิศ", line: "ได้รับรางวัล ชนะเลิศ", tone: "gold", template: "award" });
  assert.equal(awardOf({ open: true, kind: "placement", pos: 3 }).award, "รองชนะเลิศอันดับ 2");
  assert.equal(awardOf({ open: true, kind: "medal", medal: "silver" }).type, "รางวัลเหรียญเงิน");
  assert.equal(awardOf({ open: true, kind: "participation" }).type, "เข้าร่วมการแข่งขัน");
  assert.equal(awardOf({ open: true, kind: "participation" }).line, "ได้เข้าร่วมการแข่งขัน");
});

test("file name", () => {
  assert.equal(fileName("ธนวัฒน์ ศรีสุข", "GO KYU CUP/2026"), "ใบประกาศ-ธนวัฒน์-ศรีสุข-GO-KYU-CUP2026");
});

test("pdf structure", () => {
  const jpeg = new Uint8Array([0xff, 0xd8, 1, 2, 3, 0xff, 0xd9]);
  const pdf = jpegToPdf(jpeg, 100, 70);
  const text = new TextDecoder("latin1").decode(pdf);
  assert.ok(text.startsWith("%PDF-1.4"));
  assert.ok(text.trimEnd().endsWith("%%EOF"));
  assert.match(text, /\/Width 100 \/Height 70/);
  assert.match(text, /\/Length 7 >>/);
  // xref offsets point at "N 0 obj"
  const start = Number(text.match(/startxref\n(\d+)/)[1]);
  assert.equal(text.slice(start, start + 4), "xref");
  const offs = [...text.slice(start).matchAll(/(\d{10}) 00000 n/g)].map((m) => Number(m[1]));
  offs.forEach((o, i) => assert.equal(text.slice(o, o + `${i + 1} 0 obj`.length), `${i + 1} 0 obj`));
});

test("kyu places 1–6 get awards, 7+ participation", () => {
  const want = ["ชนะเลิศ", "รองชนะเลิศอันดับ 1", "รองชนะเลิศอันดับ 2", "รองชนะเลิศอันดับ 3", "รองชนะเลิศอันดับ 4", "รองชนะเลิศอันดับ 5"];
  want.forEach((w, i) => {
    const d = decideAward({ scheme: "ranking", pos: i + 1, wins: 0 });
    assert.equal(d.kind, "placement");
    const a = awardOf({ open: true, ...d });
    assert.equal(a.award, w);
    assert.equal(a.template, "award");
  });
  for (const pos of [7, 8, 20]) assert.equal(awardOf({ open: true, ...decideAward({ scheme: "ranking", pos, wins: 4 }) }).template, "participation");
  assert.equal(decideAward({ scheme: "ranking", pos: null, wins: 3, withdrawn: true }).kind, "participation");
  assert.equal(decideAward({ scheme: null, pos: 2, wins: 3 }).pos, 2); // unset scheme = ranking
});

test("friendship medals by number of wins, many can share a medal", () => {
  const m = (wins) => decideAward({ scheme: "friendship_wins", pos: 1, wins, gold: 4, silver: 3, bronze: 2 });
  assert.equal(m(6).medal, "gold");
  assert.equal(m(4).medal, "gold");
  assert.equal(m(3).medal, "silver");
  assert.equal(m(2).medal, "bronze");
  assert.equal(m(1).kind, "participation");
  assert.equal(m(0).kind, "participation");
  assert.equal(decideAward({ scheme: "friendship_wins", pos: 9, wins: 4 }).medal, "gold"); // place does not matter
  assert.equal(awardOf({ open: true, ...m(3) }).award, "เหรียญเงิน");
});

test("pending results never become participation", () => {
  const a = awardOf({ open: true, kind: null, pending: true });
  assert.equal(a.ready, false);
  assert.equal(a.type, "รอยืนยันผล");
  assert.equal(a.template, null);
});

test("pool label only for split divisions", () => {
  assert.equal(groupLabel("รุ่น 7-8 คิว", "A"), "รุ่น 7-8 คิว สาย A");
  assert.equal(groupLabel("รุ่น 1-2 คิว", null), "รุ่น 1-2 คิว");
});

test("English certificate wording, languages and a two-page PDF", () => {
  assert.equal(divisionEn("7–8 คิว", "A"), "7-8 Kyu Division, Group A");
  assert.equal(divisionEn("เฟรนชิพ 9×9"), "9x9 Friendship Division");
  assert.equal(divisionEn("1 ดั้งขึ้นไป"), "1 Dan and above Division");
  assert.equal(awardEn({ kind: "placement", pos: 1 }), "Champion");
  assert.equal(awardEn({ kind: "medal", medal: "silver" }), "Silver Medal");
  assert.equal(awardEn({ kind: "participation" }), "");
  assert.deepEqual(certLangs({}), ["th"]);
  assert.deepEqual(certLangs({ name_en: "A B" }), ["th", "en"]);
  assert.deepEqual(certLangs({ name_en: "A B", foreign: true }), ["en"]);
  const pdf = Buffer.from(jpegsToPdf([{ jpeg: new Uint8Array([1]), w: 100, h: 70 }, { jpeg: new Uint8Array([2, 3]), w: 70, h: 100 }])).toString("latin1");
  assert.match(pdf, /\/Kids \[3 0 R 6 0 R\] \/Count 2/);
  const at = Number(pdf.match(/startxref\n(\d+)/)[1]);
  assert.equal(pdf.slice(at, at + 4), "xref");
  const offsets = [...pdf.slice(at).matchAll(/(\d{10}) 00000 n/g)].map((m) => Number(m[1]));
  offsets.forEach((o, i) => assert.equal(pdf.slice(o, o + 7), `${i + 1} 0 obj`));
});
