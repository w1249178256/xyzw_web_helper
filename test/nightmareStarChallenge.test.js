import assert from "node:assert/strict";
import test from "node:test";
import {
  extractNightmareStarCurrentTeam,
  extractNightmareStarEligibility,
  extractNightmareStarPresetTeams,
  extractNightmareStarState,
  isNightmareStarRateLimit,
  nightmareStarPresetTeamType,
  runNightmareStarChallenge,
} from "../src/utils/nightmareStarChallenge.js";

function createStarServer({
  eligible = true,
  starsPerBoss = 1,
  baseCounts = {},
  privilegeCounts = {},
  completedStars = {},
  maxLevel = eligible ? 8 : 7,
  presetTeamTypes = [101, 102, 103, 104, 105, 106, 107, 108],
  currentTeam = {
    battleTeam: { 0: { heroId: 990 } },
    lordWeaponId: 12,
    petData: { petUId: "pet-current" },
  },
  keyedWeekAward = true,
} = {}) {
  const starFightCntMap = { ...baseCounts };
  const privilegeStarFightCntMap = { ...privilegeCounts };
  const starBossCompleteMap = Object.fromEntries(
    Object.entries(completedStars).map(([bossId, stars]) => [
      bossId,
      Object.fromEntries(
        Array.from({ length: Number(stars) }, (_, index) => [index, true]),
      ),
    ]),
  );
  const starRewardsClaimedMap = {};
  const hasKeyCntMap = {};
  const calls = [];
  const startBossCalls = [];
  let startBossFailureCount = 0;

  const presets = Object.fromEntries(
    presetTeamTypes.map((teamType, index) => [
      teamType,
      {
        teamInfo: {
          0: { heroId: 120 + index },
          1: { heroId: 210 + index },
        },
        weapon: { weaponId: 8 },
        petUId: `pet-${teamType}`,
      },
    ]),
  );

  function starState() {
    return {
      roleNMExt: {
        param: 0,
        starResetTime: 1796572800,
        starFightCntMap: { ...starFightCntMap },
        privilegeStarFightCntMap: { ...privilegeStarFightCntMap },
        starBossCompleteMap: JSON.parse(JSON.stringify(starBossCompleteMap)),
        starRewardsClaimedMap: { ...starRewardsClaimedMap },
        hasKeyCntMap: { ...hasKeyCntMap },
        weekAward: {},
      },
    };
  }

  async function send(cmd, params = {}) {
    calls.push({ cmd, params });
    if (cmd === "nmext_getinfo") return starState();
    if (cmd === "nightmare_getroleinfo") {
      return {
        nightMareData: { roleId: 101336362 },
        weekAward: keyedWeekAward
          ? { 20261207: { maxLevel } }
          : { maxLevel, levelReward: { 1: 1 } },
      };
    }
    if (cmd === "presetteam_typegetinfo") {
      return { presetTeamMap: presets };
    }
    if (cmd === "role_getroleinfo") {
      return { role: currentTeam };
    }
    if (cmd === "nmext_startboss") {
      startBossCalls.push(params);
      startBossFailureCount += 1;
      const bossId = Number(params.bossId);
      starFightCntMap[bossId] = (Number(starFightCntMap[bossId]) || 0) + 1;
      const stars = Number(starsPerBoss);
      starBossCompleteMap[bossId] = Object.fromEntries(
        Array.from({ length: stars }, (_, index) => [index, true]),
      );
      return {
        isWin: true,
        nowStarIdxList: Array.from({ length: stars }, (_, index) => index),
        roleNMExt: {},
        battleData: { version: 240526 },
      };
    }
    throw new Error(`unexpected command: ${cmd}`);
  }

  return {
    calls,
    send,
    startBossCalls,
    get failureCount() {
      return startBossFailureCount;
    },
    get starFightCntMap() {
      return starFightCntMap;
    },
    get starBossCompleteMap() {
      return starBossCompleteMap;
    },
  };
}

const options = {
  expectedRoleId: 101336362,
  roleId: 101336362,
  now: new Date("2026-12-07T02:00:00.000Z"),
  delayMs: 0,
  rateLimitDelayMs: 0,
  sleep: async () => {},
};

test("star state counts three conditions per layer and keeps weekly currencies", () => {
  const state = extractNightmareStarState({
    roleNMExt: {
      starResetTime: 1796572800,
      starFightCntMap: { 1: 1, 2: 2 },
      privilegeStarFightCntMap: { 2: 1 },
      starBossCompleteMap: {
        1: { 0: true, 1: true, 2: false },
        2: { 0: true },
      },
      starRewardsClaimedMap: { 1: true, 2: false },
      hasKeyCntMap: { 36997: 3, 36998: 2, 36999: 1 },
    },
  });
  assert.equal(state.totalStars, 3);
  assert.equal(state.layers[1].stars, 2);
  assert.equal(state.layers[2].attemptedCount, 3);
  assert.deepEqual(state.claimedMilestoneIds, [1]);
  assert.deepEqual(state.items, {
    36997: 3,
    36998: 2,
    36999: 1,
  });
  assert.equal(state.resetAt, "2026-12-06T16:00:00.000Z");
});

test("star eligibility reads keyed and direct weekly rewards", () => {
  assert.deepEqual(
    extractNightmareStarEligibility(
      { weekAward: { 20261207: { maxLevel: 8 } } },
      { now: options.now },
    ),
    { eligible: true, maxLevel: 8, weekKey: "2026-12-07" },
  );
  assert.equal(
    extractNightmareStarEligibility(
      { weekAward: { 20261207: { maxLevel: 7 } } },
      { now: options.now },
    ).eligible,
    false,
  );
  assert.equal(
    extractNightmareStarEligibility(
      { weekAward: { maxLevel: 8, levelReward: { 1: 1 } } },
      { now: options.now },
    ).eligible,
    true,
  );
});

test("star presets map each layer to 101-108 with hero, weapon and pet", () => {
  assert.deepEqual(
    Array.from({ length: 8 }, (_, index) =>
      nightmareStarPresetTeamType(index + 1),
    ),
    [101, 102, 103, 104, 105, 106, 107, 108],
  );
  assert.deepEqual(
    extractNightmareStarPresetTeams({
      presetTeamMap: {
        103: {
          teamInfo: { 0: { heroId: 120 }, 1: { id: 121 } },
          weapon: { weaponId: 8 },
          petUId: "pet-103",
        },
      },
    })[103],
    {
      teamType: 103,
      battleTeam: { 0: 120, 1: 121 },
      lordWeaponId: 8,
      petUId: "pet-103",
    },
  );
  assert.deepEqual(
    extractNightmareStarCurrentTeam({
      role: {
        battleTeam: { 0: { id: 120 } },
        lordWeaponId: 9,
        petData: { petUId: "pet-current" },
      },
    }),
    {
      teamType: 0,
      battleTeam: { 0: 120 },
      lordWeaponId: 9,
      petUId: "pet-current",
    },
  );
});

test("star challenge uses 101-108 presets once per layer and performs no reward writes", async () => {
  const server = createStarServer();
  const result = await runNightmareStarChallenge(server.send, options);

  assert.equal(result.success, true);
  assert.equal(result.challenges.length, 8);
  assert.equal(server.startBossCalls.length, 8);
  assert.deepEqual(
    server.calls.find((entry) => entry.cmd === "presetteam_typegetinfo").params
      .types,
    [101, 102, 103, 104, 105, 106, 107, 108],
  );
  assert.deepEqual(
    server.startBossCalls.map((entry) => entry.presetTeamType),
    [101, 102, 103, 104, 105, 106, 107, 108],
  );
  assert.equal(server.startBossCalls[0].battleTeam.get(0), 120);
  assert.equal(server.startBossCalls[7].battleTeam.get(0), 127);
  assert.equal(result.state.totalStars, 8);
  assert.match(result.summary, /挑战完成 8 层（1星8层）/);
  assert.equal(
    server.calls.some((entry) =>
      ["nmext_claimstarreward", "nmext_drawturntable"].includes(entry.cmd),
    ),
    false,
  );
});

test("layers with an existing weekly attempt or star record are skipped", async () => {
  const server = createStarServer({
    baseCounts: { 1: 1, 2: 1, 4: 1, 5: 1, 6: 1, 7: 1 },
    privilegeCounts: { 7: 1 },
    completedStars: { 3: 1 },
  });
  const result = await runNightmareStarChallenge(server.send, options);

  assert.equal(result.success, true);
  assert.equal(server.startBossCalls.length, 1);
  assert.equal(server.startBossCalls[0].bossId, 8);
  assert.equal(
    result.challenges.filter((entry) => entry.status === "skipped").length,
    7,
  );
  assert.match(result.summary, /跳过已有记录 7 层/);
});

test("accounts without normal layer 8 eligibility send no star challenge", async () => {
  const server = createStarServer({ eligible: false, maxLevel: 7 });
  const result = await runNightmareStarChallenge(server.send, options);

  assert.equal(result.success, true);
  assert.equal(result.skipped, true);
  assert.equal(result.status, "ineligible");
  assert.equal(server.startBossCalls.length, 0);
  assert.match(result.summary, /无普通第8层资格/);
});

test("a missing per-layer preset falls back to the current main formation", async () => {
  const server = createStarServer({
    presetTeamTypes: [101, 102, 103, 104, 105, 106, 107],
  });
  const result = await runNightmareStarChallenge(server.send, options);

  assert.equal(result.success, true);
  const last = server.startBossCalls.at(-1);
  assert.equal(last.bossId, 8);
  assert.equal(last.presetTeamType, 0);
  assert.equal(last.battleTeam.get(0), 990);
  assert.equal(last.lordWeaponId, 12);
  assert.equal(last.petUId, "pet-current");
});

test("rate-limited challenge retries after cooldown without skipping the layer", async () => {
  const server = createStarServer({
    baseCounts: { 1: 1, 2: 1, 3: 1, 5: 1, 6: 1, 7: 1, 8: 1 },
  });
  let rateLimited = 0;
  const send = async (cmd, params, timeout) => {
    if (cmd === "nmext_startboss" && rateLimited < 2) {
      rateLimited += 1;
      server.startBossCalls.push(params);
      const error = new Error("服务器错误: 400312 - 操作过快，请稍后再试");
      assert.equal(isNightmareStarRateLimit(error), true);
      throw error;
    }
    return server.send(cmd, params, timeout);
  };

  const result = await runNightmareStarChallenge(send, options);
  assert.equal(result.success, true);
  assert.equal(server.startBossCalls.length, 3);
  assert.equal(server.startBossCalls[0].bossId, 4);
  assert.equal(server.starFightCntMap[4], 1);
  assert.equal(
    result.challenges.find((entry) => entry.bossId === 4).status,
    "completed",
  );
});

test("an unknown result is retried once only when the server confirms no attempt", async () => {
  const server = createStarServer({
    baseCounts: { 2: 1, 3: 1, 4: 1, 5: 1, 6: 1, 7: 1, 8: 1 },
  });
  let failures = 0;
  const send = async (cmd, params, timeout) => {
    if (cmd === "nmext_startboss" && failures < 2) {
      failures += 1;
      server.startBossCalls.push(params);
      throw new Error("request timeout");
    }
    return server.send(cmd, params, timeout);
  };

  const result = await runNightmareStarChallenge(send, options);
  assert.equal(result.success, false);
  assert.equal(server.startBossCalls.length, 2);
  assert.equal(server.starFightCntMap[1], undefined);
  assert.equal(
    result.unresolved.some((entry) => entry.bossId === 1),
    true,
  );
  assert.match(result.summary, /失败 1 层/);
});

test("an uncertain response that already consumed the attempt is recovered without resending", async () => {
  const server = createStarServer({
    baseCounts: { 2: 1, 3: 1, 4: 1, 5: 1, 6: 1, 7: 1, 8: 1 },
  });
  let dropFirstResponse = true;
  const send = async (cmd, params, timeout) => {
    const response = await server.send(cmd, params, timeout);
    if (cmd === "nmext_startboss" && dropFirstResponse) {
      dropFirstResponse = false;
      throw new Error("request timeout");
    }
    return response;
  };

  const result = await runNightmareStarChallenge(send, options);
  assert.equal(result.success, true);
  assert.equal(server.startBossCalls.length, 1);
  assert.equal(
    result.challenges.find((entry) => entry.bossId === 1).status,
    "completed-after-recovery",
  );
});

test("explicit server rejection is not retried", async () => {
  const server = createStarServer({
    baseCounts: { 2: 1, 3: 1, 4: 1, 5: 1, 6: 1, 7: 1, 8: 1 },
  });
  let failures = 0;
  const send = async (cmd, params, timeout) => {
    if (cmd === "nmext_startboss") {
      failures += 1;
      server.startBossCalls.push(params);
      throw new Error("服务器错误: 7100100 - 未通关普通十殿第8层");
    }
    return server.send(cmd, params, timeout);
  };

  const result = await runNightmareStarChallenge(send, options);
  assert.equal(result.success, false);
  assert.equal(failures, 1);
  assert.equal(server.startBossCalls.length, 1);
});

test("star challenge rejects a different live role before any write", async () => {
  const server = createStarServer();
  await assert.rejects(
    runNightmareStarChallenge(server.send, {
      ...options,
      expectedRoleId: 1001,
    }),
    /角色不匹配/,
  );
  assert.equal(server.startBossCalls.length, 0);
});
