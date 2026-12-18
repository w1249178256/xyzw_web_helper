import assert from "node:assert/strict";
import test from "node:test";
import * as gameValue from "../src/utils/gameValue.js";
import { loadModule } from "./helpers/loadModule.js";

const { createTasksTower } = await loadModule(
  new URL("../src/utils/batch/tasksTower.js", import.meta.url),
  {
    "@/utils/gameValue.js": gameValue,
    "../towerActId.js": {},
    "../towerClimbLimit.js": {},
  },
  { setTimeout: (resolve) => resolve(), console: { error: () => {} } },
);
const pair = {
  1: {
    1: { gridConfId: 0, gridItemId: 3 },
    2: { gridConfId: 0, gridItemId: 3 },
  },
};
function setup({
  keys = 0,
  board = {},
  onRequest,
  connect,
  ids = ["one"],
} = {}) {
  const calls = [];
  const stop = { value: false };
  const status = { value: {} };
  let releases = 0;
  const tasks = createTasksTower({
    selectedTokens: { value: ids },
    tokens: { value: [{ id: "one", name: "test" }] },
    tokenStatus: status,
    isRunning: { value: false },
    shouldStop: stop,
    currentRunningTokenId: {},
    ensureConnection: connect ?? (async (_id, _retries, slot) => slot?.(true)),
    releaseConnectionSlot: () => releases++,
    tokenStore: {
      closeWebSocketConnection: () => {},
      async sendMessageWithPromise(id, cmd, params) {
        calls.push(cmd);
        const override = onRequest?.(cmd, stop, params);
        if (override !== undefined) return override;
        if (cmd === "evotower_getinfo")
          return { evoTower: { lotteryLeftCnt: keys } };
        if (cmd === "mergebox_getinfo")
          return { mergeBox: { gridMap: {}, ...board } };
        return {};
      },
    },
    message: { success: () => {}, warning: () => {}, error: () => {} },
    addLog: () => {},
  });
  return {
    run: tasks.batchUseAndMergeItems,
    merge: tasks.batchMergeItems,
    count: (cmd) => calls.filter((c) => c === cmd).length,
    status: () => status.value.one,
    releases: () => releases,
  };
}

test("stop during a board read prevents all subsequent writes", async () => {
  let reads = 0;
  const f = setup({
    keys: 1,
    onRequest(cmd, stop) {
      if (cmd === "mergebox_getinfo" && ++reads === 2) stop.value = true;
    },
  });
  await f.run();
  assert.equal(f.count("mergebox_openbox"), 0);
  assert.equal(f.count("mergebox_claimcostprogress"), 0);
  assert.equal(f.status(), "stopped");
  assert.equal(f.releases(), 1);
});

test("an uncertain or rate-limited open is never replayed", async () => {
  for (const error of ["timeout", "服务器错误: 200400"]) {
    const f = setup({
      keys: 1,
      onRequest(cmd) {
        if (cmd === "mergebox_openbox") throw new Error(error);
      },
    });
    await f.run();
    assert.equal(f.count("mergebox_openbox"), 1);
    assert.equal(f.status(), "failed");
  }
});

test("a confirmed full board permits retry only after a successful merge", async () => {
  let merged = false;
  let used = false;
  const f = setup({
    onRequest(cmd) {
      if (cmd === "evotower_getinfo")
        return { evoTower: { lotteryLeftCnt: used ? 0 : 1 } };
      if (cmd === "mergebox_getinfo")
        return { mergeBox: { gridMap: merged ? {} : pair } };
      if (cmd === "mergebox_openbox") {
        if (!merged) throw new Error("服务器错误: 12300040");
        used = true;
      }
      if (cmd === "mergebox_mergeitem") merged = true;
    },
  });
  await f.run();
  assert.equal(f.count("mergebox_openbox"), 2);
  assert.equal(f.count("mergebox_mergeitem"), 1);
  assert.equal(used, true);
  assert.equal(f.status(), "completed");
});

test("a settled board still claims outstanding cumulative rewards", async () => {
  const f = setup();
  await f.run();
  assert.equal(f.count("mergebox_claimcostprogress"), 1);
  assert.equal(f.status(), "completed");
});

test("a failed board read is not treated as an empty board", async () => {
  const f = setup({
    onRequest(cmd) {
      if (cmd === "mergebox_getinfo") throw new Error("timeout");
    },
  });
  await f.run();
  assert.equal(f.status(), "failed");
  assert.ok(f.count("mergebox_getinfo") <= 4);
});

test("manual and automatic merge failures never report completion", async () => {
  for (const auto of [true, false]) {
    const f = setup({
      board: {
        gridMap: pair,
        taskMap: auto ? { 251212208: 1 } : {},
        taskClaimMap: { 251212208: 1 },
      },
      onRequest(cmd) {
        if (cmd.endsWith("mergeitem")) throw new Error("timeout");
      },
    });
    await f.merge();
    assert.equal(f.status(), "failed");
  }
});

test("a failed connection does not release another account's slot", async () => {
  const f = setup({
    connect: async (_id, _retries, slot) => {
      slot?.(true);
      slot?.(false);
      throw new Error("failed");
    },
  });
  await f.run();
  assert.equal(f.status(), "failed");
  assert.equal(f.releases(), 0);
});

test("unavailable tower modules are skipped without retrying", async () => {
  const f = setup({
    onRequest(cmd) {
      if (cmd === "mergebox_getinfo") throw new Error("服务器错误: 200160");
    },
  });
  await f.run();
  assert.equal(f.count("mergebox_getinfo"), 1);
  assert.equal(f.count("mergebox_openbox"), 0);
  assert.equal(f.status(), "completed");
});

test("full board without a pair leaves unused keys and never retries", async () => {
  const f = setup({
    keys: 2,
    onRequest(cmd) {
      if (cmd === "mergebox_openbox")
        throw new Error("服务器错误: 12300040 - 没有空格子了");
    },
  });
  await f.run();
  assert.equal(f.count("mergebox_openbox"), 1);
  assert.equal(f.count("mergebox_claimcostprogress"), 1);
  assert.equal(f.status(), "failed");
});

test("a stale cost after a successful open cannot spend another key", async () => {
  const f = setup({ keys: 1, board: { gridMap: pair, costTotalCnt: 101 } });
  await f.run();
  assert.equal(f.count("mergebox_openbox"), 1);
  assert.equal(f.status(), "failed");
});

test("a board that never settles cannot run beyond the round limit", async () => {
  let rounds = 0;
  const f = setup({
    board: { gridMap: pair },
    onRequest(cmd) {
      if (cmd === "evotower_getinfo" && ++rounds > 55)
        throw new Error("round limit exceeded");
    },
  });
  await f.run();
  assert.equal(rounds, 50);
  assert.equal(f.status(), "failed");
});

test("standalone merge reuses an existing connection and never spends keys", async () => {
  const f = setup({ keys: 3, connect: async () => true });
  await f.merge();
  assert.equal(f.count("mergebox_openbox"), 0);
  assert.equal(f.count("mergebox_claimcostprogress"), 0);
  assert.equal(f.releases(), 0);
  assert.equal(f.status(), "completed");
});

test("free keys are used in sequence across a position threshold, then rewards are claimed", async () => {
  let keys = 0;
  let cost = 101;
  let freeEnergy = 2;
  const positions = [];
  const f = setup({
    onRequest(cmd, _stop, params) {
      if (cmd === "mergebox_getinfo")
        return { mergeBox: { freeEnergy, costTotalCnt: cost, gridMap: {} } };
      if (cmd === "mergebox_claimfreeenergy") {
        keys += freeEnergy;
        freeEnergy = 0;
      }
      if (cmd === "evotower_getinfo")
        return { evoTower: { lotteryLeftCnt: keys } };
      if (cmd === "mergebox_openbox") {
        positions.push([params.pos.gridX, params.pos.gridY]);
        keys--;
        cost++;
      }
      if (cmd === "mergebox_claimcostprogress")
        throw new Error("服务器错误: 3500020 - 没有可领取的奖励");
    },
  });
  await f.run();
  assert.deepEqual(positions, [
    [7, 3],
    [6, 3],
  ]);
  assert.equal(f.count("mergebox_claimfreeenergy"), 1);
  assert.equal(f.count("mergebox_claimcostprogress"), 1);
  assert.equal(f.status(), "completed");
});

test("duplicate account IDs from a schedule open a single box", async () => {
  const f = setup({ keys: 1, ids: ["one", "one"] });
  await f.run();
  assert.equal(f.count("mergebox_openbox"), 1);
  assert.equal(f.releases(), 1);
});
