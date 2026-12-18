import assert from "node:assert/strict";
import test from "node:test";
import * as camp from "../src/utils/campChallengeView.js";

test("camp positions inferred from role IDs cannot confirm area totals", () => {
  const members = [{ id: 101, slot: 101, challengeCnt: 5, failCnt: 2 }];
  const guessed = camp.buildCampMap(members, { 101: { roleId: 101 } });
  assert.equal(guessed.positionsConfirmed, false);
  assert.equal(guessed.regions[0].slots[0].member.id, 101);
  const explicit = camp.buildCampMap(members, {
    101: { roleId: 101, nodeId: 12 },
  });
  assert.equal(explicit.positionsConfirmed, true);
  assert.equal(explicit.regions[1].slots[1].member.id, 101);
  assert.deepEqual(explicit.regions[1].remainingAttacks, {
    hard: 0,
    inferno: 1,
    defeat: 2,
  });
});

test("Sunday reports and copied attendance use the same UTC+8 day across year boundaries", () => {
  const startMs = Date.parse("2027-01-02T16:00:00Z");
  assert.deepEqual(camp.getCampDayRange("261228", 0), {
    startMs,
    endMs: startMs + 86400000,
  });
  assert.equal(
    camp.getAttendanceDate("261228", 0, startMs).label,
    "今日（2027-01-03）",
  );
  assert.equal(camp.getAttendanceDate("261228", 0, startMs - 1).isToday, false);
  assert.equal(camp.getCampDayRange("261332", 0), null);
});

test("attendance omits mirrors and duplicate members and keeps PVP and camp power separate", () => {
  const list = camp.getAttendanceMembers(
    [{ id: 101, power: 21 }, { id: "101" }, { id: 202, mirror: true }],
    { 1: { roleId: 101, power: 40 } },
    { 101: { custom: { s_power: 51 } } },
  );
  assert.deepEqual(list, [{ id: 101, power: 21, clubPower: 51 }]);
});
