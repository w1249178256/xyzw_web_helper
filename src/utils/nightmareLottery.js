export const NIGHTMARE_LOTTERY_COMMANDS = Object.freeze({
  getRoleInfo: "nightmare_getroleinfo",
  claimWeekReward: "nightmare_claimweekreward",
  draw: "nightmare_clickturntable",
  claimFiveDrawReward: "nightmare_claimturnrewardtimes",
});

export const DEFAULT_NIGHTMARE_LOTTERY_SETTINGS = Object.freeze({
  enabled: true,
  maxDraws: 100,
});

function numberValue(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function optionalNumber(value) {
  if (value === undefined || value === null || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function currentWeekAward(response) {
  return response?.weekAward || response?.weekInfo || null;
}

export function extractNightmareLotteryState(response = {}) {
  const info =
    response?.nightMareData || response?.nightMare || response?.nightmare || {};
  const week = currentWeekAward(response) || {};
  const levelReward = week?.levelReward;
  const claimedLevels =
    levelReward == null
      ? null
      : levelReward instanceof Map
        ? [...levelReward.keys()].map(Number)
        : Object.keys(levelReward).map(Number);
  const bookScore = optionalNumber(info?.bookScore);
  const turnRewardTime = optionalNumber(info?.turnRewardTime);
  return {
    roleId: info?.roleId ?? null,
    bookScore,
    turnRewardTime,
    fiveDrawProgress:
      bookScore == null || turnRewardTime == null
        ? null
        : Math.max(0, bookScore - turnRewardTime),
    maxLevel: optionalNumber(week?.maxLevel),
    claimedLevels,
    claimedLevelCount:
      claimedLevels == null
        ? null
        : claimedLevels.filter((level) => level > 0).length,
    drawCount: optionalNumber(week?.turntableCnt),
    drawsLeft: optionalNumber(week?.turntableLeftCnt),
  };
}

export function mergeNightmareLotteryState(current, response) {
  const next = extractNightmareLotteryState(response);
  const merged = {
    ...current,
    ...Object.fromEntries(
      Object.entries(next).filter(([, value]) => value !== null),
    ),
  };
  return {
    ...merged,
    fiveDrawProgress:
      merged.bookScore == null || merged.turnRewardTime == null
        ? null
        : Math.max(0, merged.bookScore - merged.turnRewardTime),
  };
}

function rewardText(reward = []) {
  return (Array.isArray(reward) ? reward : [])
    .map((entry) =>
      entry?.name
        ? `${entry.name}×${numberValue(entry.value, 1)}`
        : `物品${entry?.itemId ?? "未知"}×${numberValue(entry?.value, 1)}`,
    )
    .join("、");
}

function normalizeOptions(options = {}) {
  return {
    ...DEFAULT_NIGHTMARE_LOTTERY_SETTINGS,
    ...options,
    enabled: options.enabled !== false,
    maxDraws: Math.max(
      1,
      Math.min(200, Math.trunc(numberValue(options.maxDraws, 100))),
    ),
  };
}

export function normalizeNightmareLotterySettings(input = {}) {
  return normalizeOptions(input);
}

export function isNightmareLotteryRateLimit(error) {
  const message = String(error?.message || error || "");
  return (
    [400312, 400340].includes(Number(error?.code)) ||
    /400312|400340|操作过快|操作太快/.test(message)
  );
}

async function readState(send, roleId) {
  const response = await send(
    NIGHTMARE_LOTTERY_COMMANDS.getRoleInfo,
    { roleId: numberValue(roleId) },
    12_000,
  );
  return { response, state: extractNightmareLotteryState(response) };
}

/**
 * Claim weekly bells, use every free draw chance, and claim each five-draw
 * bonus. Paid chances are never purchased and uncertain writes are reconciled
 * by reading live state before sending anything again.
 */
export async function runNightmareLottery(
  send,
  {
    roleId,
    expectedRoleId = null,
    maxDraws = 100,
    delayMs = 1_200,
    sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    log = () => {},
  } = {},
) {
  const options = normalizeOptions({ maxDraws });
  let { state } = await readState(send, roleId);
  if (
    expectedRoleId != null &&
    state.roleId != null &&
    String(state.roleId) !== String(expectedRoleId)
  ) {
    throw new Error(
      `十殿寻宝角色不匹配：预期 ${expectedRoleId}，实际 ${state.roleId}`,
    );
  }

  const rewards = [];
  let claimedLevels = 0;
  let bonusChances = 0;
  let draws = 0;
  let warning = null;
  let retryable = false;

  log(
    `十殿寻宝初始状态：本周铃铛 ${state.claimedLevelCount}/${state.maxLevel}，剩余寻宝 ${state.drawsLeft} 次，5 次进度 ${state.fiveDrawProgress}/5`,
    "info",
  );

  if (state.claimedLevelCount < state.maxLevel) {
    try {
      const response = await send(
        NIGHTMARE_LOTTERY_COMMANDS.claimWeekReward,
        {},
        12_000,
      );
      state = mergeNightmareLotteryState(state, response);
      claimedLevels = Array.isArray(response?.rewardLevelList)
        ? response.rewardLevelList.length
        : Math.max(0, state.claimedLevelCount - claimedLevels);
      rewards.push(...(Array.isArray(response?.reward) ? response.reward : []));
      log(
        `十殿铃铛已全部领取：${claimedLevels} 个，当前剩余寻宝 ${state.drawsLeft} 次`,
        "success",
      );
    } catch (error) {
      const recovered = await readState(send, roleId).catch(() => null);
      if (
        !recovered ||
        recovered.state.claimedLevelCount <= state.claimedLevelCount
      ) {
        throw new Error(`领取十殿铃铛失败，已停止且未重发：${error.message}`);
      }
      state = recovered.state;
      warning = "领取铃铛结果曾不确定，复查确认已领取";
      log(warning, "warning");
    }
  }

  while (draws < options.maxDraws) {
    if (state.fiveDrawProgress >= 5) {
      try {
        const response = await send(
          NIGHTMARE_LOTTERY_COMMANDS.claimFiveDrawReward,
          {},
          12_000,
        );
        state = mergeNightmareLotteryState(state, response);
        bonusChances += 1;
        log(
          `已领取每 5 次寻宝奖励机会，当前剩余 ${state.drawsLeft} 次`,
          "success",
        );
      } catch (error) {
        const recovered = await readState(send, roleId).catch(() => null);
        if (
          recovered &&
          recovered.state.fiveDrawProgress < state.fiveDrawProgress
        ) {
          state = recovered.state;
          bonusChances += 1;
          log("5 次寻宝奖励结果曾不确定，复查确认已领取", "warning");
        } else if (isNightmareLotteryRateLimit(error)) {
          retryable = true;
          warning = "领取 5 次寻宝奖励遇到服务器限流，等待其他账号完成后再试";
          log(warning, "warning");
          break;
        } else {
          warning = `领取 5 次寻宝奖励失败，已停止且未重发：${error.message}`;
          log(warning, "warning");
          break;
        }
      }
    }

    if (state.drawsLeft <= 0) break;
    const before = state;
    try {
      const response = await send(NIGHTMARE_LOTTERY_COMMANDS.draw, {}, 12_000);
      state = mergeNightmareLotteryState(state, response);
      draws += Math.max(1, before.drawsLeft - state.drawsLeft);
      const drawRewards = Array.isArray(response?.reward)
        ? response.reward
        : [];
      rewards.push(...drawRewards);
      log(
        `十殿寻宝第 ${draws} 次：${rewardText(drawRewards) || "奖励待刷新"}，剩余 ${state.drawsLeft} 次`,
        "success",
      );
    } catch (error) {
      const recovered = await readState(send, roleId).catch(() => null);
      if (
        recovered &&
        (recovered.state.drawsLeft < before.drawsLeft ||
          recovered.state.bookScore > before.bookScore)
      ) {
        state = recovered.state;
        draws += Math.max(1, before.drawsLeft - state.drawsLeft);
        warning = "十殿寻宝结果曾不确定，复查确认本次已消耗，未重发";
        log(warning, "warning");
      } else if (isNightmareLotteryRateLimit(error)) {
        retryable = true;
        warning = "十殿寻宝遇到服务器限流，等待其他账号完成后再试";
        log(warning, "warning");
        break;
      } else {
        warning = `十殿寻宝失败，已停止且未重发：${error.message}`;
        log(warning, "warning");
        break;
      }
    }
    if (delayMs > 0) await sleep(delayMs);
  }

  const finalRead = await readState(send, roleId).catch(() => null);
  if (finalRead) state = finalRead.state;
  log(
    `十殿寻宝结束：铃铛领取 ${claimedLevels}，额外机会 ${bonusChances}，实际寻宝 ${draws}，剩余 ${state.drawsLeft}`,
    warning ? "warning" : "success",
  );
  return {
    success: !warning,
    status: warning ? "warning" : "success",
    warning,
    retryable,
    claimedLevels,
    bonusChances,
    draws,
    rewards,
    state,
  };
}
