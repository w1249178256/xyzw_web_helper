import { runWithDailyTaskLock } from "@/utils/dailyTaskState";
/**
 * 星级挑战（星级罗盘）一键领奖 + 三色转盘
 *
 * 协议来自实机抓包（2026-11-30 / 12-03）：
 *   nmext_getinfo {}                 → { roleNMExt: { hasKeyCntMap:{36997..}, starRewardsClaimedMap, starFightCntMap, starBossCompleteMap, weekAward } }
 *   nmext_claimstarreward {}         → 一次领完所有未领的星级进度奖励，发三色寻宝次数
 *   nmext_drawturntable { itemId }   → 消耗 1 次寻宝次数转一次，回执带 reward / confIdList，
 *                                      roleNMExt.hasKeyCntMap[itemId] 递减，weekAward[itemId][第N次] 记录奖励
 *
 * 三色钥匙 id：铜 36997 / 银 36998 / 金 36999。
 * 金盘没次数时客户端直接拦（提示「挑战阎罗获得寻宝次数」），所以这里先看次数再发请求。
 */
import { createRewardAccumulator, formatRewardNames } from "@/utils/itemNames";

/** 三色寻宝次数（按界面顺序：铜 → 银 → 金） */
const TURNTABLE_KEYS = [
  { label: "铜盘", itemId: 36997 },
  { label: "银盘", itemId: 36998 },
  { label: "金盘", itemId: 36999 },
];

/** 单次转盘间隔（ms） */
const DRAW_DELAY_MS = 1000;

/** 每个盘最多转多少次（防服务端异常死循环） */
const MAX_DRAW_PER_KEY = 30;

/** 去掉 "服务器错误: 12345 - " 前缀 */
function shortError(error) {
  return String(error?.message || error).replace(
    /^服务器错误:\s*\d+\s*-\s*/,
    "",
  );
}

/**
 * 创建星级挑战任务执行器
 * @param {object} deps - 批量任务依赖
 * @returns {object} 任务函数集合
 */
export function createTasksStarChallenge(deps) {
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

  /**
   * 一键领取星级进度奖励并把三色寻宝次数全部转掉
   * @returns {Promise<void>} 全部账号处理完或用户停止后 resolve
   */
  const batchStarChallengeReward = async () => {
    if (isRunning.value || selectedTokens.value.length === 0) return;
    isRunning.value = true;
    shouldStop.value = false;
    const label = "星级罗盘";

    selectedTokens.value.forEach((id) => {
      tokenStatus.value[id] = "waiting";
    });

    const taskPromises = selectedTokens.value.map(async (tokenId) => {
      if (shouldStop.value) return;
      tokenStatus.value[tokenId] = "running";
      const token = tokens.value.find((t) => t.id === tokenId);
      const log = (text, type = "info") =>
        addLog({
          time: new Date().toLocaleTimeString(),
          message: `${token?.name || tokenId}: ${text}`,
          type,
        });

      let ownsSlot = false;
      try {
        await runWithDailyTaskLock(tokenId, async () => {
          await ensureConnection(tokenId, 2, (owned) => {
            ownsSlot = owned;
          });

          const send = (cmd, params = {}, timeout = 12000) =>
            tokenStore.sendMessageWithPromise(tokenId, cmd, params, timeout);
          const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

          // 本次执行的全部奖励（进度奖励 + 每次转盘），最后汇成一行总结
          const rewardAcc = createRewardAccumulator();
          let claimCount = 0;

          // 1) 读一次状态，看哪些进度奖励还没领、三色各剩多少次
          let roleNMExt = {};
          try {
            const info = await send("nmext_getinfo", {});
            roleNMExt = info?.roleNMExt || {};
            const counts = TURNTABLE_KEYS.map(
              (key) =>
                `${key.label} ${Number(roleNMExt.hasKeyCntMap?.[key.itemId] ?? 0)}`,
            ).join("｜");
            log(`当前寻宝次数：${counts}`);
          } catch (error) {
            log(`读取星级罗盘状态失败：${shortError(error)}`, "warning");
          }

          // 2) 领取进度奖励。
          // starRewardsClaimedMap 只记录「已领」的档位，没解锁的档位直接不出现，
          // 所以不能靠它推断“是否还有可领”，统一发一次、被拒就当已领完。
          try {
            const res = await send("nmext_claimstarreward", {});
            const nextClaimed = res?.roleNMExt?.starRewardsClaimedMap;
            if (nextClaimed) {
              roleNMExt = { ...roleNMExt, ...(res?.roleNMExt || {}) };
            }
            claimCount += 1;
            rewardAcc.add(res?.reward);
            log(`领取进度奖励：${formatRewardNames(res?.reward)}`, "success");
          } catch (error) {
            log(`进度奖励已领取完：${shortError(error)}`);
          }

          // 3) 三色转盘依次转完（每个盘单独计数：铜/银/金各从 1 开始）
          let totalDraws = 0;
          /** 每个盘各转了多少次，用于总结 */
          const drawsByKey = new Map(
            TURNTABLE_KEYS.map((key) => [key.label, 0]),
          );
          for (const key of TURNTABLE_KEYS) {
            if (shouldStop.value) break;
            let left = Number(roleNMExt.hasKeyCntMap?.[key.itemId] ?? 0);
            if (left <= 0) {
              log(`${key.label}：没有寻宝次数（挑战阎罗可获得寻宝次数）`);
              continue;
            }
            let keyDraws = 0;
            for (let i = 0; i < Math.min(left, MAX_DRAW_PER_KEY); i++) {
              if (shouldStop.value) break;
              try {
                const res = await send("nmext_drawturntable", {
                  itemId: key.itemId,
                });
                const next = res?.roleNMExt?.hasKeyCntMap?.[key.itemId];
                if (Number.isFinite(Number(next))) left = Number(next);
                else left -= 1;
                totalDraws += 1;
                keyDraws += 1;
                drawsByKey.set(key.label, keyDraws);
                rewardAcc.add(res?.reward);
                const conf =
                  res?.confIdList && res.confIdList.length
                    ? `（conf ${res.confIdList.join(",")}）`
                    : "";
                log(
                  `${key.label} 第 ${keyDraws} 次${conf}：${formatRewardNames(res?.reward)}｜剩余 ${left}`,
                );
              } catch (error) {
                log(`${key.label} 转盘失败：${shortError(error)}`, "warning");
                break;
              }
              await sleep(DRAW_DELAY_MS);
            }
          }

          tokenStatus.value[tokenId] =
            totalDraws || claimCount ? "completed" : "pending";

          // 4) 总结：本次执行了多少次、合计拿到什么
          const summaryParts = [];
          if (claimCount) summaryParts.push(`领取进度奖励 ${claimCount} 次`);
          if (totalDraws) {
            const perKey = TURNTABLE_KEYS.map(
              (key) => `${key.label} ${drawsByKey.get(key.label) || 0}`,
            ).join("｜");
            summaryParts.push(`转盘 ${totalDraws} 次（${perKey}）`);
          }
          log(
            summaryParts.length
              ? `总结：本次${summaryParts.join("，")}，累计获得：${rewardAcc.format()}`
              : "总结：本次没有可领的奖励，也没有可转的寻宝次数",
            summaryParts.length ? "success" : "warning",
          );
        });
      } catch (error) {
        tokenStatus.value[tokenId] = error.interrupted ? "stopped" : "failed";
        addLog({
          time: new Date().toLocaleTimeString(),
          message: `${token?.name || tokenId} ${label}失败: ${shortError(error)}`,
          type: error.interrupted ? "warning" : "error",
        });
      } finally {
        if (ownsSlot) {
          try {
            tokenStore.closeWebSocketConnection(tokenId);
          } finally {
            releaseConnectionSlot();
          }
        }
        addLog({
          time: new Date().toLocaleTimeString(),
          message: `${token?.name || tokenId} 连接清理结束 (队列: ${connectionQueue.active}/${batchSettings.maxActive})`,
          type: "info",
        });
      }
    });

    try {
      await Promise.all(taskPromises);
    } finally {
      isRunning.value = false;
      currentRunningTokenId.value = null;
    }
    message.success(`批量${label}结束`);
  };

  return { batchStarChallengeReward };
}
