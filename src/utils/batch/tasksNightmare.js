import {
  normalizeTaskCharmSettings,
  resolveTokenRoleId,
  runNightmareCharmPurchase,
} from "@/utils/nightmareCharm";
import {
  isNightmareLotteryRateLimit,
  runNightmareLottery,
} from "@/utils/nightmareLottery";

const LOTTERY_MAX_ROUNDS = 3;
const LOTTERY_RETRY_DELAY_MS = 15_000;

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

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

  return {
    nightmareAutoLottery,
    nightmareCharmPurchase,
  };
}
