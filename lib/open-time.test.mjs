import { test } from "node:test";
import assert from "node:assert/strict";
import { bangkokNow, beforeOpening, openTimeText } from "./open-time.mjs";
import { registrationWindow as day } from "./competition-day.mjs";
import { registrationWindow as dash } from "./event-dashboard.mjs";
import { eventStatus } from "./event-list.mjs";

test("opens at 10:00 Bangkok, not at midnight", () => {
  assert.equal(bangkokNow(new Date("2027-01-05T02:59:30Z")), "2027-01-05T09:59");
  assert.equal(beforeOpening("2027-01-05", "10:00:00", "2027-01-05T09:59"), true);
  assert.equal(beforeOpening("2027-01-05", "10:00:00", "2027-01-05T10:00"), false);
  assert.equal(beforeOpening("2027-01-05", null, "2027-01-05T00:00"), false);
  assert.equal(beforeOpening("2027-01-05", null, "2027-01-04T23:59"), true);
  assert.equal(beforeOpening(null, null, "2027-01-04T23:59"), false);
  assert.match(openTimeText("10:00:00"), /10:00/);
  assert.equal(openTimeText("00:00:00"), "");
});

test("every page uses the same rule, and the closing day is open to its end", () => {
  const e = { event_date: "2027-02-14", registration_open_date: "2027-01-05", registration_open_time: "10:00:00", registration_close_date: "2027-02-09", registration_mode: "web" };
  for (const [now, a, b, c] of [["2027-01-05T09:59", "not_yet", "soon", "upcoming"], ["2027-01-05T10:00", "open", "open", "open"], ["2027-02-09T23:59", "open", "open", "open"], ["2027-02-10T00:00", "ended", "closed", "closed"]]) {
    assert.equal(day(e.registration_open_date, e.registration_close_date, now, e.registration_open_time), a, now);
    assert.equal(dash(e.registration_open_date, e.registration_close_date, now, e.registration_open_time).tone, b, now);
    assert.equal(eventStatus(e, now), c, now);
  }
  assert.equal(eventStatus(e, "2027-02-14T08:00"), "live");
  assert.equal(eventStatus(e, "2027-02-15T00:00"), "finished");
});
