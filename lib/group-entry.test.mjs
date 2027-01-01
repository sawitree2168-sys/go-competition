import test from "node:test";
import assert from "node:assert/strict";
import { entryCost, fitsWith, groupTotal, offer } from "./group-entry.mjs";

const D = ["1–2 คิว", "3–4 คิว", "5–6 คิว", "เฟรนชิพ 9×9", "เฟรนชิพ 13×13"].map((name, i) => ({ id: String(i), name, fee: 500 }));
const rules = { system: 30, pairDiscount: 200 };

test("owner's prices: 530, friendship pair 830, kyu + friendship 1,030", () => {
  assert.equal(entryCost([D[2]], rules).total, 530);
  assert.equal(entryCost([D[3], D[4]], rules).total, 830);
  assert.equal(entryCost([D[2], D[3]], rules).total, 1030);
  assert.equal(entryCost([D[2], D[3], D[4]], rules).total, 1330);
});
test("adding the second friendship later costs 300; the system fee is not charged twice", () => {
  assert.equal(entryCost([D[4]], rules, ["เฟรนชิพ 9×9"]).total, 300);
  assert.equal(entryCost([D[2]], rules, ["เฟรนชิพ 9×9"]).total, 500);
  assert.equal(entryCost([], rules).total, 0);
});
test("a kyu division stands alone; both friendship divisions go together", () => {
  assert.equal(fitsWith("5–6 คิว", ["เฟรนชิพ 9×9"], true), false);
  assert.equal(fitsWith("เฟรนชิพ 9×9", ["5–6 คิว"], true), false);
  assert.equal(fitsWith("5–6 คิว", ["3–4 คิว"], true), false);
  assert.equal(fitsWith("เฟรนชิพ 9×9", ["เฟรนชิพ 13×13"], true), true);
  assert.equal(fitsWith("5–6 คิว", [], true), true);
  assert.equal(fitsWith("5–6 คิว", ["เฟรนชิพ 9×9"]), true);
});
test("group total", () => {
  const t = groupTotal([entryCost([D[2]], rules), entryCost([D[3], D[4]], rules)]);
  assert.deepEqual(t, { fee: 1500, discount: 200, discounted: 1, system: 60, people: 2, total: 1360 });
});
test("offer: the fitting division first, then friendship", () => {
  const o = offer(D, "5 คิว");
  assert.deepEqual(o.main.map((d) => d.name), ["5–6 คิว", "เฟรนชิพ 9×9", "เฟรนชิพ 13×13"]);
  assert.equal(o.rest.length, 2);
  assert.equal(offer(D, null).fit.length, 0);
});
