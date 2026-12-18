import assert from "node:assert/strict";
import test from "node:test";
import { runWithDailyTaskLock } from "../src/utils/dailyTaskState.js";
import { loadModule } from "./helpers/loadModule.js";
const { createEventTasks } = await loadModule(
  new URL("../src/utils/batch/tasksEvents.js", import.meta.url),
  {
    vue: { toRaw: (value) => value },
    "@/utils/dailyTaskState": { runWithDailyTaskLock },
    "@/utils/apexRateLimit": {
      ApexAction: { READ: "read" },
      runApexAction: (_, fn, opts) => {
        assert.equal(opts.maxRetry, 0);
        return fn(0);
      },
    },
  },
);
function fixture(respond, owned = true) {
  const calls = [];
  const status = {};
  let released = 0;
  let closed = 0;
  const shouldStop = { value: false };
  const running = { value: false };
  const connected = () => ({
    authenticated: true,
    status: "connected",
    client: {},
  });
  const connections = { a: owned ? null : connected() };
  const tasks = createEventTasks({
    selectedTokens: { value: ["a", "a"] },
    tokens: { value: [{ id: "a", name: "test" }] },
    tokenStatus: { value: status },
    isRunning: running,
    shouldStop,
    waitForConnectionSlot: async () => {},
    releaseConnectionSlot: () => released++,
    tokenStore: {
      wsConnections: connections,
      createWebSocketConnection: async () => {
        connections.a = connected();
        return connections.a.client;
      },
      getWebSocketStatus: () => "connected",
      closeWebSocketConnection: () => closed++,
      sendMessageWithPromise: async (id, cmd, p) => {
        calls.push([cmd, { ...p }]);
        return respond(cmd, p, shouldStop, connections);
      },
    },
    addLog() {},
    message: { success() {}, warning() {} },
  });
  return {
    ...tasks,
    calls,
    status,
    cleanup: () => [closed, released, running.value],
  };
}
test("expired appointments fail and release only owned connections", async () => {
  for (const own of [true, false]) {
    const f = fixture((cmd) => {
      if (cmd === "pkroom_getfightroominfo") return { roomId: 1 };
      throw new Error("预约已截止");
    }, own);
    await f.batchAppointPkRoom();
    assert.equal(f.status.a, "failed");
    assert.equal(f.calls.length, 2);
    assert.deepEqual(f.cleanup(), [+own, +own, false]);
  }
});
test("a stop during room lookup prevents the reservation", async () => {
  const f = fixture((cmd, p, stop) => {
    stop.value = true;
    return { roomId: 1 };
  });
  await f.batchAppointPkRoom();
  assert.equal(f.calls.length, 1);
  assert.equal(f.status.a, "stopped");
});
test("only earned unclaimed rewards are submitted and an unconfirmed write is never replayed", async () => {
  const f = fixture((cmd) => {
    if (cmd === "apex_getroleinfo")
      return {
        apexRoleInfo: {
          taskProgress: { 1: 2, 2: 51 },
          taskClaimedMap: { 1: true },
        },
      };
    throw new Error("timeout");
  });
  await f.batchApexClaimTasks();
  assert.deepEqual(f.calls, [
    ["apex_getroleinfo", {}],
    ["apex_taskclaim", { confId: 2 }],
  ]);
  assert.equal(f.status.a, "failed");
  assert.deepEqual(f.cleanup(), [1, 1, false]);
});
test("confirmed appointment and reward receipts finish successfully", async () => {
  const f = fixture((cmd) => {
    if (cmd === "pkroom_getfightroominfo") return { roomInfo: { roomId: 1 } };
    if (cmd === "pkroom_appoint")
      throw new Error("感谢您预约本场比赛，开赛后可领取奖励");
    if (cmd === "apex_getroleinfo")
      return { apexRoleInfo: { taskProgress: { 3: 1 } } };
    return { reward: [{}] };
  });
  await f.batchAppointPkRoom();
  assert.equal(f.status.a, "completed");
  await f.batchApexClaimTasks();
  assert.equal(f.status.a, "completed");
  assert.deepEqual(f.calls.at(-1), ["apex_taskclaim", { confId: 6 }]);
});

test("a replacement socket cannot receive a stale claim or be closed by the old task", async () => {
  const f = fixture((cmd, p, stop, connections) => {
    connections.a = { authenticated: true, status: "connected", client: {} };
    return { apexRoleInfo: { taskProgress: { 1: 1 } } };
  });
  await f.batchApexClaimTasks();
  assert.equal(f.calls.length, 1);
  assert.equal(f.status.a, "failed");
  assert.deepEqual(f.cleanup(), [0, 1, false]);
});
test("stopping during an empty reward lookup does not report completion", async () => {
  const f = fixture((cmd, p, stop) => {
    stop.value = true;
    return { apexRoleInfo: { taskProgress: {} } };
  });
  await f.batchApexClaimTasks();
  assert.equal(f.status.a, "stopped");
  assert.deepEqual(f.cleanup(), [1, 1, false]);
});
