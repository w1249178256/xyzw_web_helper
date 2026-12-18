import assert from "node:assert/strict";
import test from "node:test";
import * as state from "../src/utils/dailyTaskState.js";
import { loadModule } from "./helpers/loadModule.js";

const schedule = {
  284: { legionWarType: 2, serverDate: "2026/12/27" },
  278: { legionWarType: 2, serverDate: "2026/11/29" },
  277: { legionWarType: 1, serverDate: "2026/11/28" },
};

test("monthly cheering follows LegionScheduleConf, including the fifth Sunday, and ignores Apex dates", () => {
  const dates = state.getWarGuessDates(schedule);
  assert.deepEqual(dates, ["2026/11/29", "2026/12/27"]);
  const at = (day) =>
    state.getWarGuessWindow(dates, Date.parse(`${day}T18:48:00+08:00`));
  assert.equal(at("2026-11-08").open, false);
  assert.equal(at("2026-11-22").open, false);
  assert.match(at("2026-11-22").tip, /2026\/11\/29/);
  assert.equal(at("2026-11-29").open, true);
  assert.equal(at("2026-12-27").open, true);
  assert.equal(at("2027-01-24").open, false);
  assert.deepEqual(state.getWarGuessDates(undefined), []);
});

test("the server day starts at UTC+8 midnight and cheering closes exactly at 19:55", () => {
  const dates = state.getWarGuessDates(schedule);
  const at = (time) => state.getWarGuessWindow(dates, Date.parse(time));
  assert.equal(at("2026-11-28T15:59:59Z").open, false);
  assert.equal(at("2026-11-28T16:00:00Z").open, true);
  assert.equal(at("2026-11-29T11:54:59Z").open, true);
  assert.equal(at("2026-11-29T11:55:00Z").open, false);
  assert.match(at("2026-11-29T11:56:00Z").tip, /已截止/);
});

test("queued accounts do not send a cheer after the deadline passes during a rank request", async () => {
  let now = 1000;
  const { createTasksHangUp } = await loadModule(
    new URL("../src/utils/batch/tasksHangUp.js", import.meta.url),
    { "@/utils/dailyTaskState": state },
    {
      Date: class extends Date {
        static now() {
          return now;
        }
      },
    },
  );
  const calls = [];
  const { batchWarGuessCheer } = createTasksHangUp({
    selectedTokens: { value: ["a"] },
    tokens: { value: [{ id: "a", name: "A" }] },
    tokenStatus: { value: {} },
    isRunning: {},
    shouldStop: {},
    currentRunningTokenId: {},
    ensureConnection: async () => {},
    releaseConnectionSlot: () => {},
    addLog: () => {},
    message: { success: () => {} },
    tokenStore: {
      closeWebSocketConnection: () => {},
      sendMessageWithPromise: async (_, cmd) => {
        calls.push(cmd);
        if (cmd === "warguess_getrank") now = 2000;
        return { list: [] };
      },
    },
  });
  await batchWarGuessCheer(123, 1, 2000);
  assert.ok(calls.includes("warguess_getrank"));
  assert.ok(!calls.includes("warguess_startguess"));
});
