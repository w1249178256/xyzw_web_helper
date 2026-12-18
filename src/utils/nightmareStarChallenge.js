const SHANGHAI_TIME_ZONE = "Asia/Shanghai";
const DAY_MS = 24 * 60 * 60 * 1000;

export const NIGHTMARE_STAR_LAYERS = Object.freeze([1, 2, 3, 4, 5, 6, 7, 8]);

export const NIGHTMARE_STAR_COMMANDS = Object.freeze({
  getInfo: "nmext_getinfo",
  startBoss: "nmext_startboss",
  getRoleInfo: "nightmare_getroleinfo",
  getPresetTeams: "presetteam_typegetinfo",
  getCurrentRole: "role_getroleinfo",
});

export const NIGHTMARE_STAR_WHEELS = Object.freeze({
  copper: Object.freeze({
    label: "铜",
    itemId: 36997,
  }),
  silver: Object.freeze({
    label: "银",
    itemId: 36998,
  }),
  gold: Object.freeze({
    label: "金",
    itemId: 36999,
  }),
});

const STAR_RATE_LIMIT_CODE = 400312;
const STAR_RATE_LIMIT_RETRIES = 8;
const STAR_RATE_LIMIT_DELAY_MS = 2500;
const STAR_LAYER_DELAY_MS = 2500;
const defaultSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function shanghaiDateParts(now) {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: SHANGHAI_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return Object.fromEntries(
    formatter
      .formatToParts(now instanceof Date ? now : new Date(now))
      .filter((entry) => entry.type !== "literal")
      .map((entry) => [entry.type, Number(entry.value)]),
  );
}

export function getNightmareWeekKey(now = new Date()) {
  const { year, month, day } = shanghaiDateParts(now);
  const localDateAsUtc = Date.UTC(year, month - 1, day);
  const weekday = new Date(localDateAsUtc).getUTCDay();
  const daysSinceMonday = (weekday + 6) % 7;
  return new Date(localDateAsUtc - daysSinceMonday * DAY_MS)
    .toISOString()
    .slice(0, 10);
}

function integerInRange(value, fallback, min, max) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, Math.trunc(parsed)));
}

function isTruthyFlag(value) {
  return value === true || value === 1 || value === "1" || value === "true";
}

function isMapLike(value) {
  return Boolean(
    value &&
    typeof value === "object" &&
    (value instanceof Map ||
      value.constructor?.name === "Map" ||
      typeof value.get === "function"),
  );
}

function collectionEntries(value) {
  if (value === undefined || value === null) return [];
  if (isMapLike(value)) {
    if (typeof value.entries === "function") return [...value.entries()];
    const entries = [];
    value.forEach?.((entryValue, entryKey) => {
      entries.push([entryKey, entryValue]);
    });
    return entries;
  }
  if (Array.isArray(value)) {
    if (
      value.every(
        (entry) =>
          Array.isArray(entry) && entry.length >= 2 && !Array.isArray(entry[0]),
      )
    ) {
      return value.map(([entryKey, entryValue]) => [entryKey, entryValue]);
    }
    return value.map((entryValue, entryKey) => [entryKey, entryValue]);
  }
  if (typeof value === "object") {
    return Object.entries(value).filter(([entryKey]) => entryKey !== "_idx");
  }
  return [];
}

function collectionValue(value, key) {
  const expected = String(key);
  for (const [entryKey, entryValue] of collectionEntries(value)) {
    if (String(entryKey) === expected) return entryValue;
  }
  return undefined;
}

function numberValue(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function optionalNumber(value) {
  if (value === undefined || value === null || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function starCount(value) {
  return collectionEntries(value).reduce(
    (total, [, completed]) => total + (isTruthyFlag(completed) ? 1 : 0),
    0,
  );
}

function normalizeChallengeOptions(input = {}) {
  return {
    delayMs: integerInRange(input.delayMs, STAR_LAYER_DELAY_MS, 0, 60_000),
    unknownResultRetry: integerInRange(input.unknownResultRetry, 1, 0, 1),
    rateLimitRetries: integerInRange(
      input.rateLimitRetries,
      STAR_RATE_LIMIT_RETRIES,
      0,
      20,
    ),
    rateLimitDelayMs: integerInRange(
      input.rateLimitDelayMs,
      STAR_RATE_LIMIT_DELAY_MS,
      0,
      60_000,
    ),
  };
}

export function extractNightmareStarState(response = {}) {
  const root = response?.roleNMExt || response || {};
  const starFightCntMap = root.starFightCntMap;
  const privilegeStarFightCntMap = root.privilegeStarFightCntMap;
  const starBossCompleteMap = root.starBossCompleteMap;
  const rewardsClaimed = new Set(
    collectionEntries(root.starRewardsClaimedMap)
      .filter(([, claimed]) => isTruthyFlag(claimed))
      .map(([id]) => numberValue(id)),
  );
  const layers = Object.fromEntries(
    NIGHTMARE_STAR_LAYERS.map((bossId) => [
      bossId,
      {
        bossId,
        baseCount: numberValue(collectionValue(starFightCntMap, bossId)),
        privilegeCount: numberValue(
          collectionValue(privilegeStarFightCntMap, bossId),
        ),
        stars: starCount(collectionValue(starBossCompleteMap, bossId)),
      },
    ]),
  );
  for (const layer of Object.values(layers)) {
    layer.attemptedCount = layer.baseCount + layer.privilegeCount;
  }
  const items = Object.fromEntries(
    Object.values(NIGHTMARE_STAR_WHEELS).map((wheel) => [
      wheel.itemId,
      numberValue(collectionValue(root.hasKeyCntMap, wheel.itemId)),
    ]),
  );
  const resetSeconds = optionalNumber(root.starResetTime);
  return {
    resetAt:
      resetSeconds && resetSeconds > 0
        ? new Date(resetSeconds * 1000).toISOString()
        : null,
    totalStars: Object.values(layers).reduce(
      (total, layer) => total + layer.stars,
      0,
    ),
    layers,
    claimedMilestoneIds: [...rewardsClaimed].filter(
      (id) => Number.isInteger(id) && id > 0,
    ),
    items,
  };
}

export function extractNightmareStarEligibility(
  response = {},
  { now = new Date() } = {},
) {
  const weekKey = getNightmareWeekKey(now);
  const weekAward =
    response?.weekAward || response?.nightMareData?.weekAward || {};
  const compactWeekKey = weekKey.replaceAll("-", "");
  const directWeek =
    weekAward &&
    typeof weekAward === "object" &&
    (Object.hasOwn(weekAward, "maxLevel") ||
      Object.hasOwn(weekAward, "levelReward"))
      ? weekAward
      : null;
  const week =
    collectionValue(weekAward, compactWeekKey) ||
    collectionValue(weekAward, weekKey) ||
    directWeek ||
    null;
  const maxLevel = numberValue(week?.maxLevel);
  return {
    eligible: maxLevel >= 8,
    maxLevel,
    weekKey,
  };
}

export function nightmareStarPresetTeamType(bossId) {
  const layer = numberValue(bossId);
  if (!NIGHTMARE_STAR_LAYERS.includes(layer)) return 0;
  return 100 + layer;
}

export function extractNightmareStarPresetTeams(response = {}) {
  const teamMap =
    response?.presetTeamMap ||
    response?.presetTeamInfo?.presetTeamMap ||
    response?.presetTeamInfo?.presetTeamInfo ||
    response?.presetTeamInfo ||
    response;
  const presets = {};
  for (const [teamTypeValue, preset] of collectionEntries(teamMap)) {
    const teamType = numberValue(teamTypeValue);
    if (teamType < 101 || teamType > 108 || !preset) continue;
    const battleTeam = {};
    for (const [slotValue, hero] of collectionEntries(preset.teamInfo)) {
      const slot = numberValue(slotValue);
      const heroId = numberValue(hero?.heroId ?? hero?.id ?? hero);
      if (Number.isInteger(slot) && heroId > 0) {
        battleTeam[String(slot)] = heroId;
      }
    }
    if (Object.keys(battleTeam).length === 0) continue;
    presets[teamType] = {
      teamType,
      battleTeam,
      lordWeaponId:
        preset?.weapon?.weaponId === undefined ||
        preset?.weapon?.weaponId === null
          ? null
          : numberValue(preset.weapon.weaponId),
      petUId:
        preset?.petUId === undefined || preset?.petUId === null
          ? null
          : String(preset.petUId),
    };
  }
  return presets;
}

export function extractNightmareStarCurrentTeam(response = {}) {
  const role = response?.role || response?.roleInfo || response || {};
  const battleTeam = {};
  for (const [slotValue, hero] of collectionEntries(
    role.battleTeam || role.team || {},
  )) {
    const slot = numberValue(hero?.slot ?? slotValue);
    const heroId = numberValue(hero?.heroId ?? hero?.id ?? hero);
    if (Number.isInteger(slot) && heroId > 0) {
      battleTeam[String(slot)] = heroId;
    }
  }
  return {
    teamType: 0,
    battleTeam,
    lordWeaponId: numberValue(role.lordWeaponId ?? role.weaponId),
    petUId: String(role.petData?.petUId || role.petUId || ""),
  };
}

function errorCode(error) {
  const direct = Number(error?.code);
  if (Number.isInteger(direct) && direct > 0) return direct;
  const match = String(error?.message || error || "").match(
    /服务器错误[:：]\s*(\d+)/,
  );
  return match ? Number(match[1]) : 0;
}

export function isNightmareStarRateLimit(error) {
  return (
    errorCode(error) === STAR_RATE_LIMIT_CODE ||
    /400312|操作过快|操作太快/.test(String(error?.message || error || ""))
  );
}

function protocolError(error) {
  return errorCode(error) > 0;
}

async function sendStarCommand(
  send,
  cmd,
  params,
  timeout,
  { label, log, sleep, options },
) {
  for (let retry = 0; ; retry += 1) {
    try {
      return await send(cmd, params, timeout);
    } catch (error) {
      if (
        !isNightmareStarRateLimit(error) ||
        retry >= options.rateLimitRetries
      ) {
        throw error;
      }
      log(
        `${label}触发服务器限流（400312），${options.rateLimitDelayMs / 1000} 秒后重试本步骤（${retry + 1}/${options.rateLimitRetries}）`,
        "warning",
      );
      await sleep(options.rateLimitDelayMs);
    }
  }
}

async function readStarState(send) {
  const response = await send(NIGHTMARE_STAR_COMMANDS.getInfo, {}, 12_000);
  return { response, state: extractNightmareStarState(response) };
}

function layerChanged(before, after, bossId) {
  const previous = before?.layers?.[bossId] || {
    attemptedCount: 0,
    stars: 0,
  };
  const current = after?.layers?.[bossId] || {};
  return (
    numberValue(current.attemptedCount) >
      numberValue(previous.attemptedCount) ||
    numberValue(current.stars) > numberValue(previous.stars)
  );
}

async function confirmLayerResult(
  send,
  bossId,
  before,
  { sleep, attempts = 3, delayMs = 350 } = {},
) {
  let latest = null;
  for (let index = 0; index < attempts; index += 1) {
    try {
      latest = await readStarState(send);
      if (layerChanged(before, latest.state, bossId)) {
        return { confirmed: true, ...latest };
      }
    } catch (error) {
      if (index === attempts - 1) {
        return { confirmed: false, error, state: latest?.state || before };
      }
    }
    if (index < attempts - 1) await sleep(delayMs);
  }
  return {
    confirmed: false,
    state: latest?.state || before,
    querySucceeded: Boolean(latest),
  };
}

async function challengeLayer(
  send,
  { bossId, state, team, options, log, sleep },
) {
  const presetTeamType = nightmareStarPresetTeamType(bossId);
  const maxSends = 1 + options.unknownResultRetry;
  let currentState = state;
  let sends = 0;

  while (sends < maxSends) {
    sends += 1;
    const before = currentState.layers[bossId];
    const teamText = Object.entries(team.battleTeam)
      .sort(([left], [right]) => Number(left) - Number(right))
      .map(([slot, heroId]) => `${slot}:${heroId}`)
      .join("/");
    log(
      `第 ${bossId} 层开始挑战（第 ${sends} 次发送，阵容${
        presetTeamType === team.teamType
          ? `预设 ${presetTeamType}`
          : "当前主力回退"
      }；英雄 ${teamText}；武器 ${numberValue(team.lordWeaponId)}）`,
      "info",
    );
    try {
      const response = await sendStarCommand(
        send,
        NIGHTMARE_STAR_COMMANDS.startBoss,
        {
          bossId,
          battleTeam: new Map(
            Object.entries(team.battleTeam).map(([slot, heroId]) => [
              Number(slot),
              Number(heroId),
            ]),
          ),
          lordWeaponId: numberValue(team.lordWeaponId),
          presetTeamType: numberValue(team.teamType),
          petUId: String(team.petUId || ""),
        },
        35_000,
        {
          label: `第 ${bossId} 层挑战`,
          log,
          sleep,
          options,
        },
      );
      const confirmed = await confirmLayerResult(send, bossId, currentState, {
        sleep,
      });
      if (confirmed.confirmed) {
        currentState = confirmed.state;
        const layer = currentState.layers[bossId];
        log(
          `第 ${bossId} 层完成：${layer.stars} 星，本次累计挑战 ${layer.attemptedCount} 次${
            response?.isWin === false ? "，战斗未胜利" : ""
          }`,
          "success",
        );
        return {
          state: currentState,
          result: {
            bossId,
            sends,
            status: "completed",
            stars: layer.stars,
            attemptedCount: layer.attemptedCount,
          },
        };
      }
      if (sends >= maxSends) {
        log(
          `第 ${bossId} 层请求返回成功，但复查后次数和星级均未变化，已停止补发`,
          "warning",
        );
        return {
          state: currentState,
          result: {
            bossId,
            sends,
            status: "unknown",
            reason: "挑战响应与服务器状态不一致",
            stars: before.stars,
            attemptedCount: before.attemptedCount,
          },
        };
      }
      log(
        `第 ${bossId} 层请求返回成功但次数未变化，按配置补触发一次`,
        "warning",
      );
    } catch (error) {
      if (isNightmareStarRateLimit(error)) {
        log(
          `第 ${bossId} 层连续触发服务器限流，已停止本层，可稍后再次执行`,
          "warning",
        );
        return {
          state: currentState,
          result: {
            bossId,
            sends,
            status: "error",
            reason: error.message,
            retryable: true,
            stars: before.stars,
            attemptedCount: before.attemptedCount,
          },
        };
      }
      if (protocolError(error)) {
        log(`第 ${bossId} 层服务器拒绝：${error.message}`, "error");
        return {
          state: currentState,
          result: {
            bossId,
            sends,
            status: "error",
            reason: error.message,
            stars: before.stars,
            attemptedCount: before.attemptedCount,
          },
        };
      }
      const confirmed = await confirmLayerResult(send, bossId, currentState, {
        sleep,
      });
      if (confirmed.confirmed) {
        currentState = confirmed.state;
        const layer = currentState.layers[bossId];
        log(
          `第 ${bossId} 层请求结果曾不确定，复查确认已执行：${layer.stars} 星`,
          "warning",
        );
        return {
          state: currentState,
          result: {
            bossId,
            sends,
            status: "completed-after-recovery",
            stars: layer.stars,
            attemptedCount: layer.attemptedCount,
          },
        };
      }
      if (!confirmed.querySucceeded) {
        log(
          `第 ${bossId} 层结果未知且无法复查，已停止该关卡以避免重复消耗：${error.message}`,
          "error",
        );
        return {
          state: currentState,
          result: {
            bossId,
            sends,
            status: "unknown",
            reason: `${error.message}；复查失败`,
            stars: before.stars,
            attemptedCount: before.attemptedCount,
          },
        };
      }
      if (sends >= maxSends) {
        log(
          `第 ${bossId} 层两次发送后次数仍未变化，已停止且不发送第三次`,
          "error",
        );
        return {
          state: currentState,
          result: {
            bossId,
            sends,
            status: "unknown",
            reason: error.message,
            stars: before.stars,
            attemptedCount: before.attemptedCount,
          },
        };
      }
      log(
        `第 ${bossId} 层结果不确定且复查次数未变化，按配置补触发一次：${error.message}`,
        "warning",
      );
    }
    if (sends < maxSends) await sleep(500);
  }

  return {
    state: currentState,
    result: {
      bossId,
      sends,
      status: "unknown",
      reason: "未知结果",
    },
  };
}

function summarizeResult({ eligibility, initial, finalState, challenges }) {
  const completedChallenges = challenges.filter((entry) =>
    ["completed", "completed-after-recovery"].includes(entry.status),
  );
  const skippedChallenges = challenges.filter(
    (entry) => entry.status === "skipped",
  );
  const failedChallenges = challenges.filter((entry) =>
    ["error", "unknown"].includes(entry.status),
  );
  const starDistribution = completedChallenges.reduce(
    (counts, entry) => {
      const stars = Math.min(3, Math.max(0, numberValue(entry.stars)));
      counts[stars] += 1;
      return counts;
    },
    { 0: 0, 1: 0, 2: 0, 3: 0 },
  );
  const distributionText = [3, 2, 1, 0]
    .filter((stars) => starDistribution[stars] > 0)
    .map((stars) => `${stars}星${starDistribution[stars]}层`)
    .join("，");
  const parts = [];
  if (completedChallenges.length > 0) {
    parts.push(
      `挑战完成 ${completedChallenges.length} 层${
        distributionText ? `（${distributionText}）` : ""
      }`,
    );
  } else if (failedChallenges.length === 0) {
    parts.push("无新挑战");
  }
  if (skippedChallenges.length > 0) {
    parts.push(`跳过已有记录 ${skippedChallenges.length} 层`);
  }
  if (failedChallenges.length > 0) {
    parts.push(`失败 ${failedChallenges.length} 层`);
  }
  const challengeText = parts.join("，");
  const hadErrors = failedChallenges.length > 0;
  return `${eligibility.eligible ? "已通关普通十殿第8层" : "无普通第8层资格"}；初始${initial.totalStars}星，当前${finalState.totalStars}星；${challengeText}；${hadErrors ? "存在需要复查的步骤" : "流程完成"}`;
}

/**
 * Run the weekly star challenge for one live account.
 * Every layer is challenged at most once when the account has no server-side
 * weekly record. Existing attempts or stars always skip that layer.
 */
export async function runNightmareStarChallenge(
  send,
  {
    roleId,
    expectedRoleId = null,
    log = () => {},
    sleep = defaultSleep,
    now = new Date(),
    delayMs,
    unknownResultRetry,
    rateLimitRetries,
    rateLimitDelayMs,
  } = {},
) {
  const options = normalizeChallengeOptions({
    delayMs,
    unknownResultRetry,
    rateLimitRetries,
    rateLimitDelayMs,
  });
  const sendCommand = (cmd, params, timeout) => send(cmd, params, timeout);
  const initialRead = await readStarState(sendCommand);
  let state = initialRead.state;
  const initial = {
    totalStars: state.totalStars,
    layers: state.layers,
  };
  log(
    `星级挑战初始状态：${state.totalStars} 星，重置时间 ${
      state.resetAt || "未知"
    }，铜/银/金星章 ${state.items[36997]}/${state.items[36998]}/${state.items[36999]}`,
    "info",
  );

  const normalResponse = await sendCommand(
    NIGHTMARE_STAR_COMMANDS.getRoleInfo,
    { roleId: numberValue(roleId) },
    15_000,
  );
  const liveRoleId = optionalNumber(
    normalResponse?.nightMareData?.roleId || normalResponse?.roleId,
  );
  if (
    expectedRoleId != null &&
    liveRoleId != null &&
    String(liveRoleId) !== String(expectedRoleId)
  ) {
    const identityError = new Error(
      `星级挑战角色不匹配：预期 ${expectedRoleId}，实际 ${liveRoleId}`,
    );
    identityError.roleIdentityMismatch = true;
    throw identityError;
  }
  const eligibility = extractNightmareStarEligibility(normalResponse, { now });
  log(
    `普通十殿资格：${
      eligibility.eligible
        ? `本周已通关第 ${eligibility.maxLevel} 层`
        : `本周最高第 ${eligibility.maxLevel || 0} 层，未通关第 8 层`
    }`,
    eligibility.eligible ? "success" : "info",
  );

  if (!eligibility.eligible) {
    const summary = summarizeResult({
      eligibility,
      initial,
      finalState: state,
      challenges: [],
    });
    return {
      success: true,
      status: "ineligible",
      skipped: true,
      eligible: false,
      maxLevel: eligibility.maxLevel,
      weekKey: eligibility.weekKey,
      summary,
      initial,
      state,
      challenges: [],
      unresolved: [],
      retryable: false,
    };
  }

  let presets = {};
  try {
    const presetResponse = await sendCommand(
      NIGHTMARE_STAR_COMMANDS.getPresetTeams,
      {
        types: [...NIGHTMARE_STAR_LAYERS].map(nightmareStarPresetTeamType),
      },
      12_000,
    );
    presets = extractNightmareStarPresetTeams(presetResponse);
  } catch (error) {
    log(
      `读取星级预设阵容失败，将尝试回退当前主力阵容：${error.message}`,
      "warning",
    );
  }

  let currentTeam = null;
  try {
    const roleResponse = await sendCommand(
      NIGHTMARE_STAR_COMMANDS.getCurrentRole,
      {},
      12_000,
    );
    currentTeam = extractNightmareStarCurrentTeam(roleResponse);
  } catch (error) {
    log(`读取当前主力阵容失败：${error.message}`, "warning");
  }

  const challenges = [];
  const unresolved = [];
  for (const bossId of NIGHTMARE_STAR_LAYERS) {
    const currentLayer = state.layers[bossId];
    if (currentLayer.attemptedCount > 0 || currentLayer.stars > 0) {
      log(
        `第 ${bossId} 层本周已有挑战记录（次数 ${currentLayer.attemptedCount}，星级 ${currentLayer.stars}），跳过`,
        "info",
      );
      challenges.push({
        bossId,
        sends: 0,
        status: "skipped",
        stars: currentLayer.stars,
        attemptedCount: currentLayer.attemptedCount,
      });
      continue;
    }
    const teamType = nightmareStarPresetTeamType(bossId);
    const presetTeam = presets[teamType];
    let team = presetTeam
      ? {
          ...presetTeam,
          lordWeaponId:
            presetTeam.lordWeaponId ?? currentTeam?.lordWeaponId ?? 0,
          petUId: presetTeam.petUId ?? currentTeam?.petUId ?? "",
        }
      : null;
    if (!team) {
      team = currentTeam;
      if (team?.battleTeam && Object.keys(team.battleTeam).length > 0) {
        log(
          `第 ${bossId} 层未找到预设 ${teamType}，回退当前主力阵容`,
          "warning",
        );
      }
    }
    if (!team?.battleTeam || Object.keys(team.battleTeam).length === 0) {
      log(`第 ${bossId} 层没有可用阵容，跳过`, "error");
      unresolved.push({ bossId, reason: "没有可用阵容" });
      challenges.push({
        bossId,
        sends: 0,
        status: "error",
        reason: "没有可用阵容",
      });
      continue;
    }
    const outcome = await challengeLayer(sendCommand, {
      bossId,
      state,
      team,
      options,
      log,
      sleep,
    });
    state = outcome.state;
    challenges.push(outcome.result);
    if (
      outcome.result.status === "unknown" ||
      outcome.result.status === "error"
    ) {
      unresolved.push({
        bossId,
        reason: outcome.result.reason || outcome.result.status,
      });
    }
    await sleep(options.delayMs);
  }

  let latest = null;
  try {
    latest = await readStarState(sendCommand);
    state = latest.state;
  } catch (error) {
    log(
      `挑战后刷新星级状态失败，本次结果以最后一次成功读取为准：${error.message}`,
      "warning",
    );
  }

  const hadErrors = unresolved.length > 0;
  const summary = summarizeResult({
    eligibility,
    initial,
    finalState: state,
    challenges,
  });
  return {
    success: !hadErrors,
    status: hadErrors ? "warning" : "success",
    skipped: false,
    eligible: true,
    maxLevel: eligibility.maxLevel,
    weekKey: eligibility.weekKey,
    summary,
    initial,
    state,
    challenges,
    unresolved,
    retryable: challenges.some((entry) => entry.retryable),
  };
}
