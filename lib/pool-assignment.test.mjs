import test from "node:test";
import assert from "node:assert/strict";
import { assignPools, poolSizes } from "./pool-assignment.mjs";

const make = (spec) => spec.flatMap(([inst, n]) => Array.from({ length: n }, (_, i) => ({ id: `${inst}-${i}`, institution: inst })));
const count = (map, pool) => [...map.values()].filter((p) => p === pool).length;

test("pool sizes by pairs: at most one pool gets a bye", () => {
  assert.deepEqual(poolSizes(35, 2), [18, 17]); // A 9 pairs · B 8 pairs + bye
  assert.deepEqual(poolSizes(34, 2), [18, 16]); // no byes (not 17/17 = two byes)
  assert.deepEqual(poolSizes(33, 2), [16, 17]);
  assert.deepEqual(poolSizes(36, 2), [18, 18]);
  assert.deepEqual(poolSizes(10, 3), [4, 4, 2]);
  for (const n of [7, 16, 17, 31, 32, 34, 35, 50]) {
    const m = assignPools(make([["X", n]]), { seed: n });
    const want = poolSizes(n, 2);
    assert.deepEqual([count(m, "A"), count(m, "B")], want, `n=${n}`);
    assert.ok([count(m, "A"), count(m, "B")].filter((x) => x % 2).length <= 1);
  }
});

test("each institution is split evenly between pools", () => {
  const entrants = make([["Think Kub", 9], ["Hanping", 6], ["ครูเตอร์", 5], ["อิสระ", 1], ["โรงเรียน ก", 3], ["โรงเรียน ข", 3], ["", 5]]);
  for (let seed = 1; seed <= 50; seed++) {
    const m = assignPools(entrants, { seed });
    for (const inst of ["Think Kub", "Hanping", "ครูเตอร์", "โรงเรียน ก", "โรงเรียน ข"]) {
      const ids = entrants.filter((e) => e.institution === inst).map((e) => e.id);
      const a = ids.filter((id) => m.get(id) === "A").length;
      assert.ok(Math.abs(a - (ids.length - a)) <= 1, `${inst} seed ${seed}: ${a}/${ids.length}`);
    }
    assert.deepEqual([count(m, "A"), count(m, "B")], poolSizes(entrants.length, 2));
  }
});

test("35 players: institutions still spread, sizes 18 / 17", () => {
  const entrants = make([["Think Kub", 9], ["Hanping", 7], ["ครูเตอร์", 6], ["โรงเรียน ก", 5], ["", 8]]);
  for (let seed = 1; seed <= 30; seed++) {
    const m = assignPools(entrants, { seed });
    assert.deepEqual([count(m, "A"), count(m, "B")], [18, 17]);
    for (const inst of ["Think Kub", "Hanping", "ครูเตอร์", "โรงเรียน ก"]) {
      const ids = entrants.filter((e) => e.institution === inst).map((e) => e.id);
      const a = ids.filter((id) => m.get(id) === "A").length;
      assert.ok(Math.abs(a - (ids.length - a)) <= 1, `${inst} seed ${seed}: ${a}/${ids.length}`);
    }
  }
});

test("institution names are matched ignoring case and extra spaces", () => {
  const entrants = [{ id: "1", institution: "Think Kub" }, { id: "2", institution: " think  kub " }, { id: "3", institution: "THINK KUB" }, { id: "4", institution: "think kub" }];
  const m = assignPools(entrants, { seed: 3 });
  assert.equal(count(m, "A"), 2);
});

test("same seed gives the same draw; a new seed re-draws", () => {
  const entrants = make([["X", 8], ["Y", 8], ["Z", 8]]);
  const a = assignPools(entrants, { seed: "zeer-1" }), b = assignPools(entrants, { seed: "zeer-1" }), c = assignPools(entrants, { seed: "zeer-2" });
  assert.deepEqual([...a], [...b]);
  assert.notDeepEqual([...a].sort(), [...c].sort());
});

test("supports more than two pools and rejects duplicates", () => {
  const m = assignPools(make([["X", 10]]), { pools: ["A", "B", "C"], seed: 1 });
  assert.deepEqual(["A", "B", "C"].map((p) => count(m, p)), poolSizes(10, 3));
  assert.throws(() => assignPools([{ id: "1" }, { id: "1" }]));
});
