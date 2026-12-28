import test from "node:test";
import assert from "node:assert/strict";
import { cardsOf, guide } from "./yellow-cards.mjs";

const y = { on: true, cards: [{ athlete: "a", no: 2, match: "m2" }, { athlete: "a", no: 1, match: "m1" }, { athlete: "b", no: 1, match: "m1" }] };
test("rule reminder by card number", () => { assert.match(guide(1), /ตักเตือน/); assert.match(guide(2), /2 เม็ด/); assert.match(guide(3), /ปรับแพ้/); });
test("cards follow the athlete, in order", () => assert.deepEqual(cardsOf(y, "a").map((c) => c.no), [1, 2]));
test("switched off or missing: nothing shows", () => { assert.deepEqual(cardsOf({ ...y, on: false }, "a"), []); assert.deepEqual(cardsOf(undefined, "a"), []); });
