import assert from "node:assert/strict";
import test from "node:test";
import {
  getCharmInventoryNeeds,
  normalizeSelectedCharmSettings,
  normalizeTaskCharmSettings,
  resolveTokenRoleId,
  runNightmareCharmPurchase,
} from "../src/utils/nightmareCharm.js";

const sendFrom = (handler) => (cmd, params, timeout) =>
  handler(cmd, params, timeout);

test("charm inventory fills only selected missing layers in priority order", () => {
  const settings = normalizeSelectedCharmSettings({
    layers: [2, 5, 6],
    targets: { 1: 9, 2: 2, 5: null, 6: 3 },
  });
  assert.deepEqual(settings.targets, {
    1: 0,
    2: 2,
    3: 0,
    4: 0,
    5: 1,
    6: 3,
  });
  const needs = getCharmInventoryNeeds(
    { 1: 1, 2: 0, 3: 1, 4: 1, 5: 0, 6: 1 },
    settings.targets,
    settings.priority,
  );
  assert.deepEqual(
    needs.map((entry) => entry.layer),
    [2, 5, 6],
  );
});

test("scheduled task charm settings default to layers 2 and 5", () => {
  const settings = normalizeTaskCharmSettings({});
  assert.deepEqual(settings.targets, {
    1: 0,
    2: 1,
    3: 0,
    4: 0,
    5: 1,
    6: 0,
  });
});

test("token role ID falls back to the role suffix in its display name", () => {
  assert.equal(resolveTokenRoleId({ roleId: 123456 }), 123456);
  assert.equal(resolveTokenRoleId({ name: "摸ゆ_安安-0-82533685" }), 82533685);
  assert.equal(resolveTokenRoleId({ name: "no-role-id" }), 0);
});

test("charm task buys missing layers in priority order and stops at target", async () => {
  const counts = { 1: 1, 2: 0, 3: 1, 4: 1, 5: 0, 6: 1 };
  let love = 1000;
  const calls = [];
  const send = sendFrom((cmd, params = {}) => {
    calls.push({ cmd, params });
    if (cmd === "role_getroleinfo") {
      return { role: { roleId: 101, serverId: 9 } };
    }
    if (cmd === "nightmare_getroleinfo") {
      return {
        nightMareData: {
          roleId: 101,
          love,
          charmData: { ...counts },
        },
      };
    }
    if (cmd === "nightmare_getcharm") {
      return {
        charmLeftNumMap: { 1: 10, 2: 10, 3: 10, 4: 10, 5: 10, 6: 10 },
      };
    }
    if (cmd === "nightmare_buycharm") {
      counts[params.charmId] += 1;
      love -= params.charmId <= 3 ? 10 : params.charmId === 4 ? 20 : 30;
      return {
        success: true,
        charmId: params.charmId,
        num: counts[params.charmId],
        love,
      };
    }
    return {};
  });

  const result = await runNightmareCharmPurchase(send, {
    roleId: 101,
    expectedRoleId: 101,
    charmSettings: {
      targets: { 1: 1, 2: 1, 3: 1, 4: 1, 5: 1, 6: 1 },
    },
    sleep: async () => {},
    now: () => 1,
  });

  assert.equal(result.success, true);
  assert.equal(result.status, "success");
  assert.deepEqual(
    calls
      .filter((entry) => entry.cmd === "nightmare_buycharm")
      .map((entry) => entry.params.charmId),
    [2, 5],
  );
});

test("charm task buys multiple copies without touching unselected layers", async () => {
  const counts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 };
  let love = 1000;
  const calls = [];
  const logs = [];
  const send = sendFrom((cmd, params = {}) => {
    calls.push({ cmd, params });
    if (cmd === "role_getroleinfo") {
      return { role: { roleId: 101, serverId: 9 } };
    }
    if (cmd === "nightmare_getroleinfo") {
      return {
        nightMareData: { roleId: 101, love, charmData: { ...counts } },
      };
    }
    if (cmd === "nightmare_getcharm") {
      return { charmLeftNumMap: { 2: 10, 5: 10 } };
    }
    if (cmd === "nightmare_buycharm") {
      counts[params.charmId] += 1;
      love -= params.charmId === 2 ? 10 : 30;
      return { success: true, num: counts[params.charmId], love };
    }
    return {};
  });

  const result = await runNightmareCharmPurchase(send, {
    roleId: 101,
    charmSettings: {
      targets: { 1: 0, 2: 2, 3: 0, 4: 0, 5: 1, 6: 0 },
    },
    log: (message) => logs.push(message),
    sleep: async () => {},
    now: () => 1,
  });

  assert.deepEqual(
    calls
      .filter((entry) => entry.cmd === "nightmare_buycharm")
      .map((entry) => entry.params.charmId),
    [2, 2, 5],
  );
  assert.equal(result.status, "success");
  assert.deepEqual(result.missing, []);
  assert.equal(
    logs.some((message) => /第 [1346] 层符咒未抢到/.test(message)),
    false,
  );
});

test("charm task without selected layers does not query stock or buy", async () => {
  const calls = [];
  const result = await runNightmareCharmPurchase(
    sendFrom((cmd) => {
      calls.push(cmd);
      return {};
    }),
    {
      roleId: 101,
      charmSettings: {
        targets: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 },
      },
    },
  );
  assert.deepEqual(calls, []);
  assert.equal(result.status, "warning");
});

test("charm task stops immediately when shop stock is zero", async () => {
  let sleepCalls = 0;
  const buys = [];
  const send = sendFrom((cmd, params) => {
    if (cmd === "role_getroleinfo") {
      return { role: { roleId: 101, serverId: 9 } };
    }
    if (cmd === "nightmare_getroleinfo") {
      return { nightMareData: { roleId: 101, love: 1000, charmData: {} } };
    }
    if (cmd === "nightmare_getcharm") {
      return {
        charmLeftNumMap: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 },
      };
    }
    if (cmd === "nightmare_buycharm") {
      buys.push(params);
      return {};
    }
    return {};
  });
  const result = await runNightmareCharmPurchase(send, {
    roleId: 101,
    charmSettings: {
      targets: { 1: 1, 2: 1, 3: 1, 4: 1, 5: 1, 6: 1 },
    },
    sleep: async () => {
      sleepCalls += 1;
    },
    now: () => 1,
  });
  assert.equal(buys.length, 0);
  assert.equal(sleepCalls, 0);
  assert.equal(result.status, "warning");
  assert.ok(result.missing.every((entry) => entry.reason === "商店库存不足"));
});

test("charm task rejects a mismatched live role", async () => {
  const send = sendFrom((cmd) => {
    if (cmd === "role_getroleinfo") {
      return { role: { roleId: 202, serverId: 9 } };
    }
    if (cmd === "nightmare_getroleinfo") {
      return { nightMareData: { roleId: 202, charmData: {} } };
    }
    return {};
  });
  await assert.rejects(
    runNightmareCharmPurchase(send, {
      roleId: 101,
      expectedRoleId: 101,
      charmSettings: { targets: { 2: 1 } },
    }),
    /角色不匹配/,
  );
});
