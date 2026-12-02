import test from "node:test";
import assert from "node:assert/strict";
import { currentMode, modeForPath, modesFromAccess, rememberedDestination } from "./modes.mjs";
import { destinationFor } from "./auth-routing.mjs";

const U = "72339ede-193e-45fe-9fc5-2ab45b84cf5f";
const chan = {
  user_id: U, platform_role: null, organizers: [], events: [],
  athlete: { id: "e01f", go_id: "GO41250826", name: "ชยพล พันธเสน" },
  academies: [{ id: "gm", name: "GO MASTER", role: "teacher", status: "active", academy_status: "active" }, { id: "old", name: "GO MASTER ACADEMY", role: "teacher", status: "active", academy_status: "archived" }],
  referee: [{ access_id: "ra", id: "t1", title: "ZEER GO KYU WAR 2026", event_date: "2026-12-05" }],
};

test("modes come only from server access", () => {
  const m = modesFromAccess(chan);
  assert.deepEqual(m.map((x) => x.id), ["athlete", "institution", "referee"]);
  assert.equal(m[1].items.length, 1, "archived academy is not offered");
  assert.equal(m[1].items[0].href, "/institution?academy=gm");
  assert.equal(m[0].items[0].label, "ชยพล พันธเสน");
  assert.deepEqual(modesFromAccess(null), []);
  assert.deepEqual(modesFromAccess({ user_id: null }), []);
});

test("single role → one mode (no switcher)", () => {
  assert.equal(modesFromAccess({ user_id: "x", athlete: { id: "a", name: "ก ข", go_id: "GO1" } }).length, 1);
});

test("organiser items", () => {
  const m = modesFromAccess({ user_id: "x", platform_role: "owner", organizers: [{ id: "o", name: "ทีม", status: "suspended" }], events: [{ id: "11111111-1111-1111-1111-111111111111", title: "งาน" }] });
  assert.deepEqual(m[0].items.map((i) => i.key), ["organizer:platform", "organizer:event:11111111-1111-1111-1111-111111111111"]);
});

test("mode from path", () => {
  assert.deepEqual(modeForPath("/institution", "?academy=gm"), { mode: "institution", key: "institution:gm" });
  assert.equal(modeForPath("/account").mode, "athlete");
  assert.equal(modeForPath("/account/reset"), null);
  assert.equal(modeForPath("/referee/abc").mode, "referee");
  assert.equal(modeForPath("/tournaments"), null);
});

test("current mode: page wins, then remembered, never a mode without permission", () => {
  const m = modesFromAccess(chan);
  assert.equal(currentMode(m, modeForPath("/institution", ""), null, U).mode.id, "institution");
  assert.equal(currentMode(m, null, { user: U, mode: "athlete", key: null }, U).mode.id, "athlete");
  assert.equal(currentMode(m, null, { user: "someone-else", mode: "athlete" }, U), null);
  assert.equal(currentMode(m, modeForPath("/organizer"), null, U), null);
});

test("remembered page after login", () => {
  assert.equal(rememberedDestination(chan, { user: U, mode: "athlete", key: "athlete:e01f" }), "/account");
  assert.equal(rememberedDestination(chan, { user: U, mode: "organizer" }), null);
  assert.equal(rememberedDestination(chan, { user: "x", mode: "athlete" }), null);
  assert.equal(destinationFor(chan, null, rememberedDestination(chan, { user: U, mode: "institution", key: "institution:gm" })), "/institution?academy=gm");
  assert.equal(destinationFor(chan, null, null), "/institution");
  assert.equal(destinationFor(chan, "/go-fan", "/account"), "/go-fan");
});
