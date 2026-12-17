import test from "node:test";
import assert from "node:assert/strict";
import { kyuBand, bandStatus, levelLabel, levelByScore, fmtDelta, fmtScore, filterAthletes, sortAthletes, versionLabels, eloErrorMessage } from "./elo-admin.mjs";

test("levelByScore follows the public kyu table and never claims dan", () => {
  assert.equal(levelByScore(0), "? Kyu");
  assert.equal(levelByScore(9.75), "? Kyu");
  assert.equal(levelByScore(10), "15 Kyu");
  assert.equal(levelByScore(40), "13 Kyu");
  assert.equal(levelByScore(70), "12 Kyu");
  assert.equal(levelByScore(849), "3 Kyu");
  assert.equal(levelByScore(850), "2 Kyu");
  assert.equal(levelByScore(910), "2 Kyu");
  assert.equal(levelByScore(5000), "1 Kyu");
  assert.equal(levelByScore(-1), "—");
  assert.equal(levelByScore(null), "—");
});

test("score formatting keeps quarter points", () => {
  assert.equal(fmtScore(227.5), "227.5");
  assert.equal(fmtScore(10.25), "10.25");
  assert.equal(fmtDelta(2.5), "+2.5");
  assert.equal(fmtDelta(-10), "−10");
  assert.equal(fmtDelta(0), "0");
});

const list = [
  { go_id: "GO160260826", name: "ณธรรศ จิวากานนท์", score: 910, seed: 850, wins: 7, losses: 1 },
  { go_id: "GO023071226", name: "ด.ช. ทดสอบ ระบบ", score: 12.5, seed: 20, wins: 0, losses: 3 },
  { go_id: "GO-347-180769", name: "ธามัน สมคะเณย์", score: 840, seed: 850, wins: 2, losses: 3 },
];

test("search matches name without spaces/titles and GO ID", () => {
  assert.deepEqual(filterAthletes(list, "ณธรรศจิวา").map((a) => a.go_id), ["GO160260826"]);
  assert.deepEqual(filterAthletes(list, "ทดสอบ ระบบ").map((a) => a.go_id), ["GO023071226"]);
  assert.deepEqual(filterAthletes(list, "go347").map((a) => a.go_id), ["GO-347-180769"]);
  assert.equal(filterAthletes(list, "").length, 3);
});

test("sorts", () => {
  assert.deepEqual(sortAthletes(list, "score").map((a) => a.score), [910, 840, 12.5]);
  assert.equal(sortAthletes(list, "gain")[0].go_id, "GO160260826");
  assert.equal(sortAthletes(list, "drop")[0].go_id, "GO-347-180769");
  assert.equal(sortAthletes(list, "games")[0].go_id, "GO160260826");
});

test("version labels by creation order", () => {
  const v = versionLabels([{ run_id: "b", created_at: "2026-12-18" }, { run_id: "a", created_at: "2026-12-17" }]);
  assert.deepEqual(v, { a: "V1", b: "V2" });
});

test("errors are Thai and never raw", () => {
  assert.match(eloErrorMessage("NOT_ADMIN"), /ผู้ดูแลระบบ/);
  assert.match(eloErrorMessage("Draft selection changed"), /โหลดใหม่/);
  assert.match(eloErrorMessage("Broken score chain"), /ไม่ผ่าน/);
  assert.match(eloErrorMessage("PUBLICATION_CHANGED"), /โหลดใหม่/);
  assert.match(eloErrorMessage("CONFIRMATION_REQUIRED"), /ติ๊กยืนยัน/);
  assert.match(eloErrorMessage("Publication count mismatch"), /ยกเลิก/);
  assert.equal(eloErrorMessage("weird"), "ทำรายการไม่สำเร็จ กรุณาลองใหม่");
});

test("levelLabel adds คิว to bare association numbers only", () => {
  assert.equal(levelLabel("5"), "5 คิว");
  assert.equal(levelLabel("1 ดั้ง"), "1 ดั้ง");
  assert.equal(levelLabel(null), "—");
});

test("kyu band and status follow the public table and never change the level", () => {
  assert.deepEqual(kyuBand(8), { lo: 280, hi: 360 });
  assert.deepEqual(kyuBand(15), { lo: 10, hi: 20 });
  assert.deepEqual(kyuBand(1), { lo: 950, hi: null });
  assert.equal(kyuBand(0), null);
  assert.equal(kyuBand(null), null);
  assert.deepEqual(bandStatus(250, kyuBand(8)), { key: "below", label: "ยังไม่ถึงเกณฑ์", gap: 30 });
  assert.equal(bandStatus(280, kyuBand(8)).key, "within");
  assert.equal(bandStatus(359.75, kyuBand(8)).key, "within");
  assert.deepEqual(bandStatus(434, kyuBand(5)), { key: "below", label: "ยังไม่ถึงเกณฑ์", gap: 116 });
  assert.deepEqual(bandStatus(380, kyuBand(8)), { key: "above", label: "เกินเกณฑ์", gap: 20 });
  assert.equal(bandStatus(5000, kyuBand(1)).key, "within");
  assert.equal(bandStatus(100, null), null);
});
