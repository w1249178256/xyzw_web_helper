import assert from "node:assert/strict";
import test from "node:test";
import { createNightmareBrowserClient } from "../src/utils/nightmareBrowserClient.js";
import { NightmareRunner } from "../src/utils/nightmareRunner.js";
import {
  createEmptyNightmareTeam,
  getNightmareStageOrder,
  normalizeNightmareSettings,
  validateNightmareSettings,
  validateNightmareTeam,
} from "../src/utils/nightmareSettings.js";

function team(overrides = {}) {
  return {
    id: "team-a",
    name: "测试十殿",
    enabled: true,
    leaderTokenId: "a",
    mainTokenId: "a",
    members: [
      { tokenId: "a", formation: 1 },
      { tokenId: "b", formation: 2 },
    ],
    stages: [1, 2, 3, 4, 5, 6, 7, 8].map((layer) => ({
      layer,
      order: ["a", "b"],
    })),
    maxRetries: 2,
    maxAttempts: 3,
    fastMode: false,
    fastWaitSeconds: 5,
    crossWeek: true,
    ...overrides,
  };
}

test("manual ten-hall settings normalize team, formations and ordered stages", () => {
  const settings = normalizeNightmareSettings({
    teams: [
      team({
        maxAttempts: 3,
        maxRetries: 2,
      }),
    ],
  });
  assert.equal(settings.teams.length, 1);
  assert.deepEqual(settings.teams[0].members, [
    { tokenId: "a", formation: 1 },
    { tokenId: "b", formation: 2 },
  ]);
  assert.deepEqual(getNightmareStageOrder(settings.teams[0], 8), ["a", "b"]);
  assert.equal(settings.teams[0].maxAttempts, 3);
  assert.equal("starChallenge" in settings, false);
});

test("empty manual team is rejected until members and every stage are configured", () => {
  const empty = createEmptyNightmareTeam(0);
  const invalid = validateNightmareTeam(empty);
  assert.equal(invalid.valid, false);
  assert.match(invalid.errors.join("；"), /2～5/);
  assert.match(invalid.errors.join("；"), /队长/);
  assert.match(invalid.errors.join("；"), /第 1 层/);

  const valid = validateNightmareSettings({ teams: [team()] });
  assert.equal(valid.valid, true);
  assert.deepEqual(valid.errors, []);
});

test("manual challenge retries failed layer runs until maxAttempts", async () => {
  const runner = new NightmareRunner({
    clients: new Map(),
    tokens: new Map(),
    log: () => {},
    sleep: async () => {},
    now: () => new Date("2026-11-23T02:00:00.000Z"),
  });
  let attempts = 0;
  let opened = 0;
  let dismissed = 0;
  runner.attachRoomListeners = () => {};
  runner.dispose = () => {};
  runner.initializeRoleIds = async () => {};
  runner.restoreFormations = async () => {};
  runner.prepareMembers = async () => {
    attempts += 1;
    runner.activeTokenIds = ["a", "b"];
    runner.teamId = `team-${attempts}`;
    return { teamId: runner.teamId, activeTokenIds: ["a", "b"] };
  };
  runner.openRoom = async () => {
    opened += 1;
    runner.roomId = `room-${opened}`;
  };
  runner.runLayer = async () => false;
  runner.dismissChallenge = async () => {
    dismissed += 1;
  };

  const result = await runner.runChallenge(team(), { state: {} });
  assert.deepEqual(result, { success: false, attempts: 3 });
  assert.equal(attempts, 3);
  assert.equal(opened, 3);
  assert.equal(dismissed, 3);
});

test("cross-week pause saves progress and leaves cleanup for the next manual run", async () => {
  const runner = new NightmareRunner({
    clients: new Map(),
    tokens: new Map(),
    log: () => {},
    sleep: async () => {},
    now: () => new Date("2026-11-22T15:30:00.000Z"),
  });
  runner.attachRoomListeners = () => {};
  runner.dispose = () => {};
  runner.initializeRoleIds = async () => {};
  runner.prepareMembers = async () => {
    runner.activeTokenIds = ["a", "b"];
    runner.teamId = "match-team-1";
    return { teamId: runner.teamId, activeTokenIds: ["a", "b"] };
  };
  runner.openRoom = async () => {
    runner.roomId = "room-1";
  };
  runner.releaseNonLeaderConnections = () => [];
  runner.runLayer = async () => true;
  let dismissed = 0;
  runner.dismissChallenge = async () => {
    dismissed += 1;
  };
  let restored = 0;
  runner.restoreFormations = async () => {
    restored += 1;
  };

  const saved = [];
  await assert.rejects(
    runner.runChallenge(team({ maxAttempts: 1 }), {
      state: {},
      saveState: async (state) => saved.push(state),
      onPause: async (state) => {
        throw Object.assign(new Error("等待周一手动续战"), {
          nightmarePaused: true,
          state,
        });
      },
    }),
    (error) => error.nightmarePaused === true,
  );
  assert.equal(dismissed, 0);
  assert.equal(restored, 0);
  assert.ok(saved.some((state) => state.phase === "paused-cross-week"));
});

test("browser nightmare client preserves push handlers across connect", async () => {
  const rawHandlers = new Map();
  const rawClient = {
    on(event, handler) {
      const listeners = rawHandlers.get(event) || new Set();
      listeners.add(handler);
      rawHandlers.set(event, listeners);
      return () => listeners.delete(handler);
    },
    emit(event, data) {
      for (const handler of rawHandlers.get(event) || []) handler(data);
    },
  };
  let status = "disconnected";
  const calls = [];
  const tokenStore = {
    wsConnections: {},
    getWebSocketStatus: () => status,
    getWebSocketClient: () => (status === "connected" ? rawClient : null),
    createWebSocketConnection: async () => {
      status = "connected";
      return rawClient;
    },
    closeWebSocketConnection: () => {
      status = "disconnected";
    },
    sendMessage: () => true,
    sendMessageWithPromise: async (tokenId, cmd, params) => {
      calls.push({ tokenId, cmd, params });
      return { ok: true };
    },
  };
  const client = createNightmareBrowserClient(
    tokenStore,
    { id: "account-a", name: "账号-123456", token: "fixture" },
    async () => {},
  );
  const pushes = [];
  const off = client.on("nightmare_roominfo_notify", (data) =>
    pushes.push(data),
  );
  await client.connect(1_000);
  assert.equal(client.connected, true);
  rawClient.emit("nightmare_roominfo_notify", { roomId: "room-1" });
  assert.deepEqual(pushes, [{ roomId: "room-1" }]);
  await client.sendWithPromise("nightmare_getroominfo", { roomId: "room-1" });
  assert.deepEqual(calls, [
    {
      tokenId: "account-a",
      cmd: "nightmare_getroominfo",
      params: { roomId: "room-1" },
    },
  ]);
  off();
});
