import { createNightmareBrowserClient } from "@/utils/nightmareBrowserClient";
import {
  normalizeTaskCharmSettings,
  resolveTokenRoleId,
  runNightmareCharmPurchase,
} from "@/utils/nightmareCharm";
import {
  isNightmareLotteryRateLimit,
  runNightmareLottery,
} from "@/utils/nightmareLottery";
import {
  extractNightmareRoleInfo,
  NIGHTMARE_PREPARATION_ATTEMPTS,
  NightmareRunner,
} from "@/utils/nightmareRunner";
import { assertValidNightmareTeam } from "@/utils/nightmareSettings";
import {
  isNightmareStarRateLimit,
  runNightmareStarChallenge,
} from "@/utils/nightmareStarChallenge";

const LOTTERY_MAX_ROUNDS = 3;
const LOTTERY_RETRY_DELAY_MS = 15_000;
const MANUAL_RUN_STORAGE_PREFIX = "nightmare-manual-run:";

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function loadManualRunState(teamId) {
  try {
    const raw = localStorage.getItem(`${MANUAL_RUN_STORAGE_PREFIX}${teamId}`);
    const parsed = raw ? JSON.parse(raw) : null;
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

function saveManualRunState(teamId, state) {
  try {
    localStorage.setItem(
      `${MANUAL_RUN_STORAGE_PREFIX}${teamId}`,
      JSON.stringify(state),
    );
  } catch {
    // The live run can still continue when localStorage is unavailable.
  }
}

function clearManualRunState(teamId) {
  try {
    localStorage.removeItem(`${MANUAL_RUN_STORAGE_PREFIX}${teamId}`);
  } catch {
    // Ignore storage cleanup failures.
  }
}

/**
 * Create ten-hall lottery and charm purchase tasks.
 * Lottery is exposed as a direct batch action; charm purchase is exposed as a
 * scheduled task option and receives its per-task layer settings from the form.
 */
export function createTasksNightmare(deps) {
  const {
    selectedTokens,
    tokens,
    tokenStatus,
    isRunning,
    shouldStop,
    ensureConnection,
    releaseConnectionSlot,
    connectionQueue,
    batchSettings,
    tokenStore,
    addLog,
    message,
    currentRunningTokenId,
    loadSettings,
    currentSettings,
  } = deps;

  const sendFor = (tokenId) => (cmd, params, timeout) =>
    tokenStore.sendMessageWithPromise(tokenId, cmd, params, timeout);

  const logFor =
    (token) =>
    (text, type = "info") =>
      addLog({
        time: new Date().toLocaleTimeString(),
        message: `${token.name}: ${text}`,
        type,
      });

  const cleanupConnection = (tokenId, token, ownsSlot) => {
    if (ownsSlot) {
      try {
        tokenStore.closeWebSocketConnection(tokenId);
      } finally {
        releaseConnectionSlot();
      }
    }
    addLog({
      time: new Date().toLocaleTimeString(),
      message: `${token.name} 连接清理结束  (队列: ${connectionQueue.active}/${batchSettings.maxActive})`,
      type: "info",
    });
  };

  const runLotteryAccount = async (tokenId) => {
    const token = tokens.value.find((entry) => entry.id === tokenId);
    if (!token) {
      tokenStatus.value[tokenId] = "failed";
      return { success: false, retryable: false };
    }
    tokenStatus.value[tokenId] = "running";
    const log = logFor(token);
    let ownsSlot = false;
    try {
      await ensureConnection(tokenId, 2, (owned) => {
        ownsSlot = owned;
      });
      if (shouldStop.value) {
        tokenStatus.value[tokenId] = "stopped";
        return { success: false, retryable: false, stopped: true };
      }

      const roleId = resolveTokenRoleId(token);
      const result = await runNightmareLottery(sendFor(tokenId), {
        roleId,
        expectedRoleId: roleId || null,
        maxDraws: 100,
        log,
      });
      if (result.success) {
        tokenStatus.value[tokenId] = "completed";
      } else if (result.retryable) {
        tokenStatus.value[tokenId] = "pending";
      } else {
        tokenStatus.value[tokenId] = "failed";
      }
      return {
        success: result.success,
        retryable: result.retryable,
        warning: result.warning,
      };
    } catch (error) {
      const retryable = isNightmareLotteryRateLimit(error);
      tokenStatus.value[tokenId] = retryable ? "pending" : "failed";
      log(
        retryable
          ? "十殿抽奖遇到服务器限流，将等待其他账号完成后重试"
          : `十殿抽奖失败：${error.message || error}`,
        retryable ? "warning" : "error",
      );
      return { success: false, retryable };
    } finally {
      cleanupConnection(tokenId, token, ownsSlot);
    }
  };

  /**
   * 十殿抽奖：
   * - 领取本周铃铛；
   * - 用完全部免费次数并领取每 5 次额外机会；
   * - 400312/400340 限流账号等其他账号完成后延迟补跑。
   */
  const nightmareAutoLottery = async () => {
    if (selectedTokens.value.length === 0) return;
    isRunning.value = true;
    shouldStop.value = false;
    currentRunningTokenId.value = null;
    selectedTokens.value.forEach((tokenId) => {
      tokenStatus.value[tokenId] = "waiting";
    });

    let pendingTokenIds = [...selectedTokens.value];
    for (let round = 0; round < LOTTERY_MAX_ROUNDS; round += 1) {
      if (shouldStop.value || pendingTokenIds.length === 0) break;
      if (round > 0) {
        addLog({
          time: new Date().toLocaleTimeString(),
          message: `十殿抽奖首轮结束，${pendingTokenIds.length} 个限流账号将在 ${LOTTERY_RETRY_DELAY_MS / 1000} 秒后补跑`,
          type: "warning",
        });
        await wait(LOTTERY_RETRY_DELAY_MS);
        if (shouldStop.value) break;
        pendingTokenIds.forEach((tokenId) => {
          tokenStatus.value[tokenId] = "waiting";
        });
      }

      const outcomes = await Promise.all(
        pendingTokenIds.map(async (tokenId) => ({
          tokenId,
          result: await runLotteryAccount(tokenId),
        })),
      );
      pendingTokenIds = outcomes
        .filter(({ result }) => result?.retryable && !result.success)
        .map(({ tokenId }) => tokenId);
    }

    isRunning.value = false;
    currentRunningTokenId.value = null;
    if (shouldStop.value) {
      message.info("十殿抽奖已停止");
    } else if (
      selectedTokens.value.some((tokenId) =>
        ["failed", "pending", "stopped"].includes(tokenStatus.value[tokenId]),
      )
    ) {
      message.warning("十殿抽奖结束，仍有账号未完成，可再次执行");
    } else {
      message.success("批量十殿抽奖结束");
    }
  };

  const runStarAccount = async (tokenId) => {
    const token = tokens.value.find((entry) => entry.id === tokenId);
    if (!token) {
      tokenStatus.value[tokenId] = "failed";
      return false;
    }
    tokenStatus.value[tokenId] = "running";
    const log = logFor(token);
    let ownsSlot = false;
    try {
      await ensureConnection(tokenId, 2, (owned) => {
        ownsSlot = owned;
      });
      if (shouldStop.value) {
        tokenStatus.value[tokenId] = "stopped";
        return false;
      }

      const roleId = resolveTokenRoleId(token);
      const result = await runNightmareStarChallenge(sendFor(tokenId), {
        roleId,
        expectedRoleId: roleId || null,
        log,
      });
      tokenStatus.value[tokenId] = result.success ? "completed" : "pending";
      log(
        result.summary,
        result.success ? (result.skipped ? "warning" : "success") : "warning",
      );
      return Boolean(result.success);
    } catch (error) {
      const retryable =
        isNightmareStarRateLimit(error) || Boolean(error?.retryable);
      tokenStatus.value[tokenId] = retryable ? "pending" : "failed";
      log(
        retryable
          ? "十殿星级挑战遇到服务器限流，可稍后再次执行"
          : `十殿星级挑战失败：${error.message || error}`,
        retryable ? "warning" : "error",
      );
      return false;
    } finally {
      cleanupConnection(tokenId, token, ownsSlot);
    }
  };

  /**
   * 十殿星级挑战：
   * - 只处理当前选中的账号；
   * - 1～8 层优先使用各层 101～108 预设阵容；
   * - 每层仅在没有服务器记录时挑战一次，已有次数或星级直接跳过；
   * - 不自动领取星章，也不自动抽星级罗盘。
   */
  const nightmareStarChallenge = async () => {
    if (selectedTokens.value.length === 0) return;
    if (isRunning.value) {
      message.warning("当前已有批量任务正在执行");
      return;
    }
    isRunning.value = true;
    shouldStop.value = false;
    currentRunningTokenId.value = null;
    selectedTokens.value.forEach((tokenId) => {
      tokenStatus.value[tokenId] = "waiting";
    });
    addLog({
      time: new Date().toLocaleTimeString(),
      message: `=== 开始十殿星级挑战：已选 ${selectedTokens.value.length} 个账号 ===`,
      type: "info",
    });

    await Promise.all(selectedTokens.value.map(runStarAccount));

    isRunning.value = false;
    currentRunningTokenId.value = null;
    if (shouldStop.value) {
      message.info("十殿星级挑战已停止");
    } else if (
      selectedTokens.value.some((tokenId) =>
        ["failed", "pending", "stopped"].includes(tokenStatus.value[tokenId]),
      )
    ) {
      message.warning("十殿星级挑战结束，部分账号未完成，可再次执行");
    } else {
      message.success("十殿星级挑战结束");
    }
  };

  /**
   * 抢十殿符咒：由定时任务调用，每项任务独立保存目标层级和数量。
   * @param {object} task Scheduled task carrying charmLayers/charmTargets.
   */
  const nightmareCharmPurchase = async (task = {}) => {
    if (selectedTokens.value.length === 0) return;
    const charmSettings = normalizeTaskCharmSettings(task);
    const targetLayers = Object.entries(charmSettings.targets)
      .filter(([, target]) => Number(target) > 0)
      .map(([layer]) => Number(layer));
    if (targetLayers.length === 0) {
      addLog({
        time: new Date().toLocaleTimeString(),
        message: "抢十殿符咒未选择任何层级，本次跳过",
        type: "warning",
      });
      return;
    }

    isRunning.value = true;
    shouldStop.value = false;
    currentRunningTokenId.value = null;
    selectedTokens.value.forEach((tokenId) => {
      tokenStatus.value[tokenId] = "waiting";
    });

    const taskPromises = selectedTokens.value.map(async (tokenId) => {
      const token = tokens.value.find((entry) => entry.id === tokenId);
      if (!token) {
        tokenStatus.value[tokenId] = "failed";
        return;
      }
      tokenStatus.value[tokenId] = "running";
      const log = logFor(token);
      let ownsSlot = false;
      try {
        await ensureConnection(tokenId, 2, (owned) => {
          ownsSlot = owned;
        });
        if (shouldStop.value) {
          tokenStatus.value[tokenId] = "stopped";
          return;
        }
        const roleId = resolveTokenRoleId(token);
        const result = await runNightmareCharmPurchase(sendFor(tokenId), {
          roleId,
          expectedRoleId: roleId || null,
          charmSettings,
          log,
        });
        tokenStatus.value[tokenId] =
          result.status === "success"
            ? "completed"
            : result.status === "info"
              ? "completed"
              : "pending";
        log(
          result.message,
          result.status === "success" ? "success" : "warning",
        );
      } catch (error) {
        tokenStatus.value[tokenId] = "failed";
        log(`抢十殿符咒失败：${error.message || error}`, "error");
      } finally {
        cleanupConnection(tokenId, token, ownsSlot);
      }
    });

    await Promise.all(taskPromises);
    isRunning.value = false;
    currentRunningTokenId.value = null;
    if (shouldStop.value) {
      message.info("抢十殿符咒已停止");
    } else if (
      selectedTokens.value.some((tokenId) =>
        ["failed", "pending", "stopped"].includes(tokenStatus.value[tokenId]),
      )
    ) {
      message.warning("抢十殿符咒结束，部分账号未补齐");
    } else {
      message.success("抢十殿符咒结束");
    }
  };

  const buildTeamRuntime = (teamInput) => {
    const team = assertValidNightmareTeam(teamInput);
    const teamTokens = team.members
      .map((member) =>
        tokens.value.find(
          (token) => String(token.id) === String(member.tokenId),
        ),
      )
      .filter(Boolean);
    if (teamTokens.length !== team.members.length) {
      throw new Error("队伍中存在当前浏览器未找到的账号，请重新配置");
    }
    if (teamTokens.length < 2) {
      throw new Error("队伍中的可用浏览器账号不足 2 个");
    }
    const clients = new Map(
      teamTokens.map((token) => [
        String(token.id),
        createNightmareBrowserClient(tokenStore, token),
      ]),
    );
    const tokenMap = new Map(
      teamTokens.map((token) => [String(token.id), token]),
    );
    const arenaFormations = Object.fromEntries(
      team.members.map((member) => {
        const tokenId = String(member.tokenId);
        const saved = loadSettings?.(tokenId) || currentSettings || {};
        return [
          tokenId,
          Math.min(
            6,
            Math.max(1, Math.trunc(Number(saved.arenaFormation) || 1)),
          ),
        ];
      }),
    );
    const runner = new NightmareRunner({
      clients,
      tokens: tokenMap,
      arenaFormations,
      log: (text, type = "info") => {
        addLog({
          time: new Date().toLocaleTimeString(),
          message: `十殿挑战：${text}`,
          type,
        });
      },
    });
    return { team, teamTokens, clients, runner };
  };

  const nightmareTeamStatus = async (teamInput) => {
    const team = assertValidNightmareTeam(teamInput);
    const leaderId = String(team.leaderTokenId);
    const leaderToken = tokens.value.find(
      (token) => String(token.id) === leaderId,
    );
    if (!leaderToken) throw new Error("队长账号未在当前浏览器中找到");
    const client = createNightmareBrowserClient(tokenStore, leaderToken);
    const runner = new NightmareRunner({
      clients: new Map([[leaderId, client]]),
      tokens: new Map([[leaderId, leaderToken]]),
      log: () => {},
    });
    try {
      await client.connect(15_000);
      const current = await runner.currentNightmareTeam(leaderId);
      if (!current?.teamId) {
        return {
          status: "none",
          teamId: null,
          roomId: null,
          memberCount: 0,
          preparedCount: 0,
        };
      }
      const response = await client
        .sendWithPromise(
          "matchteam_getteaminfo",
          { teamId: current.teamId },
          8_000,
        )
        .catch(() => ({}));
      const members = response?.teamInfo?.fightRoleBase || [];
      const roleInfo = await runner.getRoleInfo(leaderId).catch(() => null);
      const roomId = String(extractNightmareRoleInfo(roleInfo)?.roomId || "");
      return {
        status: roomId ? "challenge" : "team",
        teamId: String(current.teamId),
        roomId: roomId || null,
        memberCount: members.length || team.members.length,
        preparedCount: members.filter(
          (member) => Number(member?.prepared) === 1,
        ).length,
      };
    } finally {
      runner.dispose();
      client.disconnect();
    }
  };

  const nightmarePrepareTeam = async (teamInput) => {
    if (isRunning.value) {
      message.warning("当前已有批量任务正在执行");
      return false;
    }
    let runtime;
    try {
      runtime = buildTeamRuntime(teamInput);
    } catch (error) {
      message.error(error.message);
      return false;
    }
    const { team, teamTokens, clients, runner } = runtime;
    isRunning.value = true;
    shouldStop.value = false;
    currentRunningTokenId.value = null;
    teamTokens.forEach((token) => {
      tokenStatus.value[token.id] = "running";
    });
    try {
      await Promise.all(
        [...clients.values()].map((client) => client.connect(15_000)),
      );
      const result = await runner.prepareWithRetry(team, {
        maxAttempts: NIGHTMARE_PREPARATION_ATTEMPTS,
      });
      addLog({
        time: new Date().toLocaleTimeString(),
        message: `十殿队伍已创建或复用：${team.name}，队伍号 ${result.teamId}，可用成员 ${result.activeTokenIds.length} 人`,
        type: "success",
      });
      message.success("十殿队伍已创建并完成准备");
      return true;
    } catch (error) {
      addLog({
        time: new Date().toLocaleTimeString(),
        message: `创建十殿队伍失败：${error.message || error}`,
        type: "error",
      });
      message.error(`创建十殿队伍失败：${error.message || error}`);
      return false;
    } finally {
      runner.dispose();
      for (const client of clients.values()) client.disconnect();
      isRunning.value = false;
      currentRunningTokenId.value = null;
    }
  };

  const nightmareDisbandTeam = async (teamInput) => {
    if (isRunning.value) {
      message.warning("当前已有批量任务正在执行");
      return false;
    }
    let runtime;
    try {
      runtime = buildTeamRuntime(teamInput);
    } catch (error) {
      message.error(error.message);
      return false;
    }
    const { team, teamTokens, clients, runner } = runtime;
    isRunning.value = true;
    shouldStop.value = false;
    currentRunningTokenId.value = null;
    teamTokens.forEach((token) => {
      tokenStatus.value[token.id] = "running";
    });
    try {
      await Promise.all(
        [...clients.values()].map((client) => client.connect(15_000)),
      );
      runner.leaderTokenId = String(team.leaderTokenId);
      await runner.initializeRoleIds();
      await runner.findExistingRoom(team).catch(() => null);
      await runner.dismissChallenge(team);
      const restored = await runner.restoreFormations();
      addLog({
        time: new Date().toLocaleTimeString(),
        message: `十殿队伍“${team.name}”已解散${
          restored.success ? "，竞技场阵容已恢复" : "，部分竞技场阵容待恢复"
        }`,
        type: restored.success ? "success" : "warning",
      });
      message.success(
        restored.success
          ? "十殿队伍已解散，竞技场阵容已恢复"
          : "十殿队伍已解散，部分竞技场阵容恢复失败",
      );
      return true;
    } catch (error) {
      addLog({
        time: new Date().toLocaleTimeString(),
        message: `解散十殿队伍失败：${error.message || error}`,
        type: "error",
      });
      message.error(`解散十殿队伍失败：${error.message || error}`);
      return false;
    } finally {
      runner.dispose();
      for (const client of clients.values()) client.disconnect();
      isRunning.value = false;
      currentRunningTokenId.value = null;
    }
  };

  const nightmareChallenge = async (teamInput) => {
    if (isRunning.value) {
      message.warning("当前已有批量任务正在执行");
      return false;
    }
    let runtime;
    try {
      runtime = buildTeamRuntime(teamInput);
    } catch (error) {
      message.error(error.message);
      return false;
    }
    const { team, teamTokens, clients, runner } = runtime;
    isRunning.value = true;
    shouldStop.value = false;
    currentRunningTokenId.value = null;
    teamTokens.forEach((token) => {
      tokenStatus.value[token.id] = "waiting";
    });
    const savedState = loadManualRunState(team.id);

    const connectAll = () =>
      Promise.all(
        [...clients.values()].map((client) => client.connect(15_000)),
      );

    try {
      addLog({
        time: new Date().toLocaleTimeString(),
        message: `=== 开始十殿挑战：${team.name}，共 ${teamTokens.length} 个账号 ===`,
        type: "info",
      });
      teamTokens.forEach((token) => {
        tokenStatus.value[token.id] = "running";
      });
      await connectAll();
      const existingTeam = await runner
        .currentNightmareTeam(team.leaderTokenId)
        .catch(() => null);
      addLog({
        time: new Date().toLocaleTimeString(),
        message: existingTeam?.teamId
          ? `检测到游戏内已有十殿队伍 ${existingTeam.teamId}，按现有流程继续执行`
          : "未检测到游戏内十殿队伍，将按流程自动创建队伍",
        type: "info",
      });

      const result = await runner.runChallenge(team, {
        state: savedState || {},
        saveState: async (state) => {
          saveManualRunState(team.id, state);
        },
        onPause: async (state) => {
          saveManualRunState(team.id, state);
          throw Object.assign(
            new Error("十殿跨周暂停，进度已保存，请在周一刷新后手动再次执行"),
            { nightmarePaused: true },
          );
        },
        onResume: async () => {
          await connectAll();
          return clients;
        },
        restoreFormationsOnComplete: true,
      });

      if (result?.success) {
        clearManualRunState(team.id);
        teamTokens.forEach((token) => {
          tokenStatus.value[token.id] = "completed";
        });
        message.success(
          `十殿挑战完成：${team.name}，第 ${result.attempts} 次挑战通关 1-8 层`,
        );
      } else {
        teamTokens.forEach((token) => {
          tokenStatus.value[token.id] = "failed";
        });
        message.warning(
          `十殿挑战未完成：${team.name}，已执行 ${result?.attempts || 0} 次`,
        );
      }
      return Boolean(result?.success);
    } catch (error) {
      const paused = Boolean(error?.nightmarePaused);
      teamTokens.forEach((token) => {
        tokenStatus.value[token.id] = paused ? "pending" : "failed";
      });
      addLog({
        time: new Date().toLocaleTimeString(),
        message: paused
          ? `十殿跨周暂停：${error.message}`
          : `十殿挑战失败：${error.message || error}`,
        type: paused ? "warning" : "error",
      });
      if (paused) {
        message.info("十殿已跨周暂停，周一刷新后再次点击执行即可续战");
      } else {
        message.error(`十殿挑战失败：${error.message || error}`);
      }
      return false;
    } finally {
      runner.dispose();
      for (const client of clients.values()) {
        client.disconnect();
      }
      isRunning.value = false;
      currentRunningTokenId.value = null;
    }
  };

  return {
    nightmareAutoLottery,
    nightmareStarChallenge,
    nightmareCharmPurchase,
    nightmareTeamStatus,
    nightmarePrepareTeam,
    nightmareDisbandTeam,
    nightmareChallenge,
  };
}
