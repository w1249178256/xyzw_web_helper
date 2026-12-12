import { runWithDailyTaskLock } from "@/utils/dailyTaskState";
/**
 * 当前活动（限时活动）一键处理
 *
 * 协议全部来自 2026-12-11 实机抓包（日志 frontend-2026-12-11.log）：
 *   activity_get {}                        → activity.warOrderActivityInfo[actId]
 *   activity_claimsignreward { activityId, patchDay: 0 }  → activity_rewardresp
 *   activity_warorderget { actId }          → 通行证（军需）任务进度/领取标记
 *   activity_warordertaskclaim { actId, missionId }       → activity_warorderclaimresp
 *   activity_warorderrewardclaim { actId }                → activity_warorderclaimresp（通行证奖励）
 *   activity_getlotteryinfo {}              → lotteryInfo.{lotteryNum, cumulativeClaimedMap, boxPackIdList}
 *   activity_lottery { times: 1|10 }        → activity_lotteryresp（抽奖券 itemId 5299 = 机枢珠）
 *   activity_claimlotterycumulative { id }  → lotteryInfo.cumulativeClaimedMap
 *
 * 注意：活动 id 由“活动开始日”决定且整期不变（2612111 = 26/12/11 开的活动），
 * 跨天仍然是同一批 id；签到 id = 活动 id 前缀 + 5（2612111 → 2612115）。
 * 2026-12-12 实测：按“今天日期”推导成 2612125 会签到失败，必须取 activity_get 里的 actId 前缀。
 */
import { formatRewardNames } from "@/utils/itemNames";

/** 抽奖券 itemId（机枢珠） */
const LOTTERY_TICKET_ID = 5299;

/** 累抽奖励档位（界面：寻宝 5/10/15… 次），id 从 135 起逐档 +1 */
const LOTTERY_TIERS = [
  5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 60, 70, 80, 90, 100, 120, 140, 160,
  180,
];
const LOTTERY_TIER_ID_BASE = 135;

/**
 * 通行证任务 id 的有效后缀（末三位）：
 * 实测只有 101~105 与 140~146 这些任务真实存在，
 * 147 以后（含 148~159）服务端没有对应任务，发了也拿不到奖励，白白刷请求。
 */
const MISSION_SUFFIX_MAX = 146;
const MISSION_SUFFIX_GAP_START = 106;
const MISSION_SUFFIX_GAP_END = 139;

/** 该 missionId 是否值得发请求 */
function isValidMission(missionId) {
  const suffix = Number(missionId) % 1000;
  if (suffix > MISSION_SUFFIX_MAX) return false;
  if (suffix >= MISSION_SUFFIX_GAP_START && suffix <= MISSION_SUFFIX_GAP_END) {
    return false;
  }
  return true;
}

/** 签到活动 id 的类型后缀（抓包：2612115） */
const SIGN_ACTIVITY_SUFFIX = "5";

const ACTION_DELAY_MS = 800;

function shortError(error) {
  return String(error?.message || error).replace(
    /^服务器错误:\s*\d+\s*-\s*/,
    "",
  );
}

/** 当天活动 id 前缀：yy + MM + dd，例如 2026-12-11 → 261211 */
export function todayActivityPrefix(now = new Date()) {
  const yy = String(now.getFullYear()).slice(2);
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  return `${yy}${mm}${dd}`;
}

/**
 * 创建当前活动任务执行器
 * @param {object} deps 批量任务依赖（与其它 tasks 模块一致）
 */
export function createTasksActivity(deps) {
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
   * 一键处理当前活动
   * @param {object} options 步骤开关
   * @param {boolean} [options.sign] 领取每日活动签到
   * @param {boolean} [options.warOrder] 通行证：领任务奖励 + 领通行证奖励
   * @param {boolean} [options.draw] 抽奖（每次固定一发十连）
   * @param {boolean} [options.cumulative] 领取累抽奖励
   * @returns {Promise<void>}
   */
  const batchActivityAll = async (options = {}) => {
    if (isRunning.value || selectedTokens.value.length === 0) return;
    const {
      sign = true,
      warOrder = true,
      draw = true,
      cumulative = true,
      // true = 全部抽完（最后一天用），false = 每次只抽一发十连
      drawAll = false,
    } = options;
    isRunning.value = true;
    shouldStop.value = false;
    const label = "当前活动";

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

          // 活动 id 在整期活动内固定（如 2612111），签到 id = 前缀 + 5，
          // 不能用“今天”的日期，否则第二天起签到就会失败
          let warOrderActId = 0;
          if (sign || warOrder) {
            try {
              const act = await send("activity_get", {});
              const ids = Object.keys(
                act?.activity?.warOrderActivityInfo || {},
              ).map(Number);
              warOrderActId = ids.sort((a, b) => b - a)[0] || 0;
            } catch {
              warOrderActId = 0;
            }
          }

          const prefix = warOrderActId
            ? String(warOrderActId).slice(0, -1)
            : todayActivityPrefix();
          let totalRewards = 0;
          const noteReward = (tag, reward) => {
            const text = formatRewardNames(reward);
            if (text && text !== "无") {
              totalRewards += 1;
              log(`${tag}：${text}`, "success");
            } else {
              log(`${tag}：无奖励返回`);
            }
          };

          // 1) 每日活动签到
          /** 从任意回执里读机枢珠数量（回执常带 role.items） */
          const readTickets = (res) => {
            const items = res?.role?.items || res?.items || {};
            return Number(items?.[LOTTERY_TICKET_ID]?.quantity ?? 0);
          };
          let ticketCount = 0;

          if (sign) {
            const activityId = Number(`${prefix}${SIGN_ACTIVITY_SUFFIX}`);
            try {
              const res = await send("activity_claimsignreward", {
                activityId,
                patchDay: 0,
              });
              noteReward("签到", res?.reward);
              ticketCount = Math.max(ticketCount, readTickets(res));
            } catch (error) {
              const text = shortError(error);
              log(
                /领取过|已领取|已领/.test(text)
                  ? `签到：今日已领（${text}）`
                  : `签到跳过：${text}`,
              );
            }
            await sleep(ACTION_DELAY_MS);
          }

          // 2) 通行证（军需）：先查 actId，再领任务奖励与通行证奖励
          if (warOrder) {
            const actId = warOrderActId;

            if (!actId) {
              log(
                "没有可处理的通行证活动（activity_get 未返回 actId）",
                "warning",
              );
            } else {
              try {
                const info = await send("activity_warorderget", { actId });
                const act = info?.activity?.warOrderActivityInfo?.[actId] || {};
                const complete = act.complete || {};
                const claimed = act.taskClaimed || {};
                const allMissions = Object.keys(complete).filter(
                  (missionId) => {
                    const done = Number(complete[missionId]) || 0;
                    return done > 0 && !claimed[missionId];
                  },
                );
                const missions = allMissions.filter((missionId) =>
                  isValidMission(missionId),
                );
                const skipped = allMissions.length - missions.length;
                if (skipped > 0) {
                  log(
                    `通行证：跳过 ${skipped} 个无效任务 id（>146 或 106~139 区间）`,
                  );
                }
                log(
                  `通行证 ${actId}：可领任务 ${missions.length} 个（进度 >0 且未领）`,
                );

                for (const missionId of missions) {
                  if (shouldStop.value) break;
                  try {
                    const res = await send("activity_warordertaskclaim", {
                      actId,
                      missionId: Number(missionId),
                    });
                    noteReward(`任务 ${missionId}`, res?.reward);
                  } catch (error) {
                    log(`任务 ${missionId} 跳过：${shortError(error)}`);
                  }
                  await sleep(ACTION_DELAY_MS);
                }

                try {
                  const res = await send("activity_warorderrewardclaim", {
                    actId,
                  });
                  noteReward("通行证奖励", res?.reward);
                } catch (error) {
                  const text = shortError(error);
                  log(
                    /没有可领取|已领取|已领/.test(text)
                      ? `通行证奖励：暂无可领（${text}）`
                      : `通行证奖励跳过：${text}`,
                  );
                }
              } catch (error) {
                log(`通行证处理失败：${shortError(error)}`, "warning");
              }
            }
            await sleep(ACTION_DELAY_MS);
          }

          // 3) 抽奖：每次只打一发十连（默认策略，券留到下次）
          if (draw) {
            try {
              const info = await send("activity_getlotteryinfo", {});
              const lotteryInfo = info?.lotteryInfo || {};
              // 复用签到回执里的券数，拿不到再补查一次角色信息
              if (ticketCount < 1) {
                try {
                  const roleResp = await send("role_getroleinfo", {});
                  ticketCount = readTickets(roleResp);
                } catch {
                  /* 查询失败就按 0 处理 */
                }
              }
              log(
                `抽奖：机枢珠 ${ticketCount} 张，累计已抽 ${
                  Number(lotteryInfo.lotteryNum) || 0
                } 次`,
              );
              if (ticketCount < 1) {
                log(`抽奖：机枢珠不足（${ticketCount}）`, "warning");
              } else if (drawAll) {
                // 全部抽完（活动最后一天用）：十连优先，余数单抽
                let remain = ticketCount;
                while (remain >= 10 && !shouldStop.value) {
                  const res = await send("activity_lottery", { times: 10 });
                  remain -= 10;
                  noteReward("十连", res?.reward);
                  await sleep(ACTION_DELAY_MS);
                }
                while (remain >= 1 && !shouldStop.value) {
                  const res = await send("activity_lottery", { times: 1 });
                  remain -= 1;
                  noteReward("单抽", res?.reward);
                  await sleep(ACTION_DELAY_MS);
                }
                log(`抽奖：已抽完 ${ticketCount} 张`);
              } else if (ticketCount < 10) {
                log(
                  `抽奖：机枢珠不足 10 张（${ticketCount}），跳过`,
                  "warning",
                );
              } else {
                // 每次只抽一发十连：够当天任务就行，剩下的券留到明天
                const res = await send("activity_lottery", { times: 10 });
                noteReward("十连", res?.reward);
              }
            } catch (error) {
              log(`抽奖失败：${shortError(error)}`, "warning");
            }
            await sleep(ACTION_DELAY_MS);
          }

          // 4) 累抽奖励：按 lotteryNum 判断档位，未领的逐档领取
          if (cumulative) {
            try {
              const info = await send("activity_getlotteryinfo", {});
              const lotteryInfo = info?.lotteryInfo || {};
              const drawn = Number(lotteryInfo.lotteryNum) || 0;
              const claimedMap = lotteryInfo.cumulativeClaimedMap || {};
              const todo = LOTTERY_TIERS.map((threshold, index) => ({
                threshold,
                id: LOTTERY_TIER_ID_BASE + index,
              })).filter(
                (tier) => tier.threshold <= drawn && !claimedMap[tier.id],
              );
              log(
                `累抽 ${drawn} 次，可领档位 ${todo.length} 个（${
                  todo.map((t) => `${t.threshold}次`).join("/") || "无"
                }）`,
              );
              for (const tier of todo) {
                if (shouldStop.value) break;
                try {
                  const res = await send("activity_claimlotterycumulative", {
                    id: tier.id,
                  });
                  noteReward(`累抽 ${tier.threshold} 次`, res?.reward);
                } catch (error) {
                  log(`累抽 ${tier.threshold} 次跳过：${shortError(error)}`);
                }
                await sleep(ACTION_DELAY_MS);
              }
            } catch (error) {
              log(`累抽奖励失败：${shortError(error)}`, "warning");
            }
          }

          tokenStatus.value[tokenId] = "completed";
          log(
            totalRewards
              ? `完成：共 ${totalRewards} 项奖励`
              : "完成：没有可领奖励",
            totalRewards ? "success" : "warning",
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

  /** 全部抽完（最后一天用）：抽完所有机枢珠 + 领所有累抽档位 */
  const batchActivityDrawAll = () =>
    batchActivityAll({
      sign: false,
      warOrder: false,
      draw: true,
      drawAll: true,
      cumulative: true,
    });

  return { batchActivityAll, batchActivityDrawAll };
}
