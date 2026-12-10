import test from "node:test";
import assert from "node:assert/strict";
import { scoresFrom, roundState, pairingPlayers, friendshipAward, mapEntrantsToDivisions, staffErrorMessage, absentInRound, resultLabel, RESULT_OPTIONS } from "./competition-day.mjs";
import { proposeSwissRound } from "./swiss-round.mjs";

const m = (r, b, w, winner, state = "verified") => ({ round_number: r, black_athlete_id: b, white_athlete_id: w, winner_athlete_id: winner, state });

test("score counts verified wins and byes only", () => {
  const { score } = scoresFrom(["a", "b", "c"], [m(1, "a", "b", "a"), m(2, "a", "c", "c", "pending")], [{ athlete_id: "c", round_number: 1 }]);
  assert.deepEqual([...score], [["a", 1], ["b", 0], ["c", 1]]);
});

test("round state tells when the next round can be paired", () => {
  assert.deepEqual(roundState([], []), { lastRound: 0, pending: 0, finished: true, nextRound: 1, complete: false });
  const r1 = [m(1, "a", "b", null, "pending")];
  assert.equal(roundState(r1, []).nextRound, null);
  assert.equal(roundState([m(1, "a", "b", "a")], [{ round_number: 1 }]).nextRound, 2);
  const five = [1, 2, 3, 4, 5].map((r) => m(r, "a", "b" + r, "a"));
  assert.equal(roundState(five, [], 5).complete, true);
  assert.equal(roundState(five, [], 5).nextRound, null);
});

test("jitter only breaks ties: a higher score always stays on top", () => {
  const regs = ["a", "b", "c", "d"].map((id) => ({ athlete_id: id, rank: "5 kyu" }));
  for (let seed = 1; seed < 30; seed++) {
    const players = pairingPlayers(regs, [m(1, "a", "b", "a"), m(1, "c", "d", "c")], [], seed);
    const p = proposeSwissRound({ players, previousMatches: [m(1, "a", "b", "a"), m(1, "c", "d", "c")] });
    const t1 = [p.tables[0].blackAthleteId, p.tables[0].whiteAthleteId].sort();
    assert.deepEqual(t1, ["a", "c"]);
  }
});

test("different seeds give different round-1 draws", () => {
  const regs = Array.from({ length: 16 }, (_, i) => ({ athlete_id: "p" + i }));
  const draw = (seed) => proposeSwissRound({ players: pairingPlayers(regs, [], [], seed) }).tables.map((t) => [t.blackAthleteId, t.whiteAthleteId].sort().join()).join("|");
  assert.notEqual(draw(1), draw(2));
  assert.equal(draw(3), draw(3));
});

test("friendship medals follow the division thresholds", () => {
  const d = { award_scheme: "friendship_wins", friendship_gold_min_wins: 4, friendship_silver_min_wins: 3, friendship_bronze_min_wins: 2 };
  assert.deepEqual([5, 4, 3, 2, 1, 0].map((w) => friendshipAward(w, d)), ["gold", "gold", "silver", "bronze", null, null]);
  assert.equal(friendshipAward(5, { award_scheme: "ranking" }), null);
});

test("sheet division names map to database divisions", () => {
  const key = (s) => s.toLowerCase().replace(/[–-]/g, "-").replace(/คิว/, "kyu").replace(/\s+/g, "");
  const { rows, unmatched } = mapEntrantsToDivisions(
    [{ source_row: 1, division_name: "1-2 Kyu" }, { source_row: 2, division_name: "Dan" }],
    [{ id: "d1", name: "1–2 คิว" }], key);
  assert.deepEqual(rows, [{ source_row: 1, division_id: "d1" }]);
  assert.equal(unmatched.length, 1);
});

test("draws give half a point and forfeits a full point", () => {
  const ms = [
    { ...m(1, "a", "b", null), result_code: "draw" },
    { ...m(2, "a", "c", "a"), result_code: "black_win_forfeit" },
    { ...m(3, "b", "c", null), result_code: "double_forfeit" },
  ];
  const { score } = scoresFrom(["a", "b", "c"], ms, []);
  assert.deepEqual([...score], [["a", 1.5], ["b", 0.5], ["c", 0]]);
});

test("absent players are found from forfeits of that round only", () => {
  const ms = [
    { ...m(2, "a", "b", "a"), result_code: "black_win_forfeit" },
    { ...m(2, "c", "d", "d"), result_code: "white_win_forfeit" },
    { ...m(2, "e", "f", null), result_code: "double_forfeit" },
    { ...m(2, "g", "h", "g"), result_code: "black_win" },
    { ...m(1, "x", "y", "x"), result_code: "black_win_forfeit" },
  ];
  assert.deepEqual(absentInRound(ms, 2).sort(), ["b", "c", "e", "f"]);
});

test("result labels match the referee sheet", () => {
  assert.equal(resultLabel({ ...m(1, "a", "b", "a"), result_code: "black_win", result_margin: "R" }), "ดำชนะรีไซน์");
  assert.equal(resultLabel({ ...m(1, "a", "b", "b"), result_code: "white_win_forfeit" }), "ขาวชนะบาย เพราะดำไม่มา");
  assert.equal(resultLabel({ ...m(1, "a", "b", null), result_code: "draw" }), "เสมอ");
  assert.equal(resultLabel({ ...m(1, "a", "b", "a"), result_code: "black_win", result_margin: "6.5" }), "ดำชนะ 6.5 แต้ม");
  assert.equal(resultLabel(m(1, "a", "b", null, "pending")), "");
  assert.equal(RESULT_OPTIONS.length, 9);
});

test("database errors become Thai messages", () => {
  assert.match(staffErrorMessage("PREVIOUS_ROUND_NOT_FINISHED"), /ยังกรอกผล/);
  assert.match(staffErrorMessage("weird"), /ไม่สำเร็จ/);
});

test("cross-table shows opponent row number and result per round", async () => {
  const { crossTable } = await import("./competition-day.mjs");
  const rows = [{ athlete_id: "a" }, { athlete_id: "b" }, { athlete_id: "c" }];
  const ms = [
    { ...m(1, "a", "b", "a"), result_code: "black_win" },
    { ...m(2, "c", "a", null), result_code: "draw" },
    { ...m(2, "b", "x", "b"), result_code: "black_win_forfeit" },
    { ...m(3, "b", "a", null, "pending") },
  ];
  const t = crossTable(rows, ms, [{ round_number: 1, athlete_id: "c" }], 3);
  assert.deepEqual(t[0].cells.map((c) => c.text), ["2+", "3=", "2"]);
  assert.deepEqual(t[1].cells.map((c) => c.text), ["1-", "?+", "1"]);
  assert.equal(t[1].cells[1].forfeit, true);
  assert.deepEqual(t[2].cells.map((c) => c.text), ["บาย", "1=", ""]);
  assert.deepEqual(t.map(row => row.cells.map(cell => cell.opponentId)), [["b", "c", "b"], ["a", "x", "a"], [undefined, "a", undefined]]);
  assert.equal(t[2].no, 3);
  assert.equal(crossTable(rows, [], [], 5)[0].cells.length, 5);
});

import { RANK_OPTIONS, applyErrorMessage, registrationWindow } from "./competition-day.mjs";
test("web registration helpers", () => {
  assert.equal(RANK_OPTIONS[0], "30 คิว");
  assert.equal(RANK_OPTIONS[29], "1 คิว");
  assert.equal(RANK_OPTIONS.at(-1), "9 ดั้ง");
  assert.match(applyErrorMessage("DUPLICATE"), /สมัคร/);
  assert.match(applyErrorMessage("PHOTO"), /รูป/);
  assert.match(applyErrorMessage("???"), /ไม่สำเร็จ/);
  assert.equal(registrationWindow("2026-11-01", "2026-11-30", "2026-11-16"), "open");
  assert.equal(registrationWindow("2026-11-20", null, "2026-11-16"), "not_yet");
  assert.equal(registrationWindow(null, "2026-11-10", "2026-11-16"), "ended");
  assert.equal(registrationWindow(null, null, "2026-11-16"), "open");
});

test("recommended Swiss rounds: one undefeated winner, never more rounds than opponents", async () => {
  const { recommendedRounds, roundsWarning, roundsOf } = await import("./competition-day.mjs");
  assert.deepEqual([2, 3, 4, 5, 8, 9, 16, 17, 32, 33, 47, 64].map(recommendedRounds), [1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 6]);
  assert.equal(roundsWarning(5, 47).kind, "few");      // ธรรมศาสตร์ 9×9: 47 players, 5 rounds
  assert.equal(roundsWarning(5, 32), null);
  assert.equal(roundsWarning(4, 16), null);
  assert.equal(roundsWarning(5, 4).kind, "many");
  assert.equal(roundsOf({ total_rounds: null }), 5);
  assert.equal(roundsOf({ total_rounds: 6 }), 6);
});

test("รายชื่อพักรอ: not checked in during a round; absent after it until confirmed or withdrawn", async () => {
  const { waitingList, noShowResult } = await import("./competition-day.mjs");
  const regs = [{ athlete_id: "a", registration_status: "confirmed" }, { athlete_id: "b", registration_status: "confirmed" },
    { athlete_id: "c", registration_status: "confirmed" }, { athlete_id: "d", registration_status: "confirmed" }];
  const open = [
    { id: "m1", round_number: 1, board_number: 1, black_athlete_id: "a", white_athlete_id: "b", state: "pending", black_checkin_at: "t", white_checkin_at: null },
    { id: "m2", round_number: 1, board_number: 2, black_athlete_id: "c", white_athlete_id: "d", state: "pending", black_checkin_at: "t", white_checkin_at: "t" },
  ];
  const w1 = waitingList(regs, open, 1);
  assert.deepEqual(w1.map((x) => [x.kind, x.athlete_id, x.opponentHere]), [["not_here", "b", true]]);
  assert.equal(noShowResult("white", true), "black_win_forfeit");
  assert.equal(noShowResult("black", false), "double_forfeit");
  // b did not come: a wins because b is absent. b waits until the organiser decides.
  const done = [{ ...open[0], state: "verified", result_code: "black_win_forfeit", winner_athlete_id: "a" }, { ...open[1], state: "verified", result_code: "black_win", winner_athlete_id: "c" }];
  assert.deepEqual(waitingList(regs, done, 1).map((x) => [x.kind, x.athlete_id]), [["absent", "b"]]);
  assert.equal(waitingList(regs.map((r) => (r.athlete_id === "b" ? { ...r, present_for_round: 2 } : r)), done, 1).length, 0, "confirmed here for round 2");
  assert.equal(waitingList(regs.map((r) => (r.athlete_id === "b" ? { ...r, registration_status: "withdrawn" } : r)), done, 1).length, 0, "withdrawn");
});

test("standingRows hides players who left before playing", async () => {
  const { standingRows } = await import("./competition-day.mjs");
  const rows = [{ athlete_id: "a" }, { athlete_id: "b", withdrawn: true }, { athlete_id: "c", withdrawn: true }, { athlete_id: "d", withdrawn: true }, { athlete_id: null }];
  const matches = [{ round_number: 1, black_athlete_id: "a", white_athlete_id: "c", state: "verified" }, { round_number: 2, black_athlete_id: "a", white_athlete_id: "b", state: "void" }];
  const byes = [{ round_number: 1, athlete_id: "d" }];
  assert.deepEqual(standingRows(rows, matches, byes).map((r) => r.athlete_id), ["a", "c", "d"]);
});
