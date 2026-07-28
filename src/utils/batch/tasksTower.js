import { isSameGameValue } from "@/utils/gameValue.js";
import { getTowerActId } from "../towerActId.js";

/**
 * 爬塔类任务
 * 包含: climbTower, climbWeirdTower, batchClaimFreeEnergy
 */
import { normalizeWeirdTowerMaxClimb } from "../towerClimbLimit.js";

// WebSocket 错误形如「服务器错误: 200160 - 模块未开启」。
function towerErrorCode(error) {
  return Number(
    error?.code ??
      String(error?.message ?? error).match(/^服务器错误[:：]\s*(\d+)\b/)?.[1],
  );
}

/**
 * 补领怪异塔未领取的章节通关奖励
 *
 * evoTower.towerId 是层号（如 240 表示已通关第 24 章），rewardTowerId 是已领取到的章号。
 * 两者不一致说明有章节奖励未领取，此时游戏服会拒绝 evotower_readyfight 并返回 12200020，
 * 导致爬塔无法开始。故需在爬塔前按 rewardTowerId 主动补齐。
 *
 * @param {object} tokenStore - token store
 * @param {string} tokenId - token id
 * @param {object} evoTower - evotower_getinfo 返回的 evoTower 对象
 * @param {Function} onLog - 日志回调 (message, type) => void
 * @returns {Promise<number>} 实际补领的章节数
 */
async function claimPendingEvoTowerRewards(
  tokenStore,
  tokenId,
  evoTower,
  onLog,
) {
  const towerId = Number(evoTower?.towerId ?? 0);
  const rewardTowerId = Number(evoTower?.rewardTowerId ?? 0);
  if (!towerId) {
    return 0;
  }

  const clearedChapter = Math.floor(towerId / 10);
  let pending = clearedChapter - rewardTowerId;
  if (pending <= 0) {
    return 0;
  }

  onLog?.(
    `检测到 ${pending} 个未领取的章节通关奖励（已通关第 ${clearedChapter} 章，已领至第 ${rewardTowerId} 章），先行补领`,
    "warning",
  );

  let claimed = 0;
  while (pending > 0) {
    try {
      const res = await tokenStore.sendMessageWithPromise(
        tokenId,
        "evotower_claimreward",
        {},
        5000,
      );
      claimed++;
      pending--;
      onLog?.(
        `已领取第 ${res?.evoTower?.rewardTowerId ?? rewardTowerId + claimed} 章通关奖励`,
        "success",
      );
      await new Promise((r) => setTimeout(r, 300));
    } catch (error) {
      // 领奖失败则停止：继续爬塔只会持续返回 12200020
      onLog?.(
        `领取章节奖励失败，已补领 ${claimed}/${claimed + pending} 个：${error?.message || error}`,
        "error",
      );
      break;
    }
  }
  return claimed;
}

/**
 * 创建爬塔类任务执行器
 * @param {object} deps - 依赖项
 * @returns {object} 任务函数集合
 */
export function createTasksTower(deps) {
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
    currentSettings,
    loadSettings,
    weirdTowerMaxClimb,
    delayConfig,
  } = deps;

  /**
   * 爬塔
   */
  const climbTower = async () => {
    if (selectedTokens.value.length === 0) return;

    isRunning.value = true;
    shouldStop.value = false;

    selectedTokens.value.forEach((id) => {
      tokenStatus.value[id] = "waiting";
    });

    const taskPromises = selectedTokens.value.map(async (tokenId) => {
      if (shouldStop.value) return;

      tokenStatus.value[tokenId] = "running";

      const token = tokens.value.find((t) => t.id === tokenId);
      // 加载该Token的独立配置，如果未找到则回退到currentSettings
      const tokenSettings = loadSettings
        ? loadSettings(tokenId) || currentSettings
        : currentSettings;

      try {
        addLog({
          time: new Date().toLocaleTimeString(),
          message: `=== 开始爬塔: ${token.name} ===`,
          type: "info",
        });

        await ensureConnection(tokenId);

        const teamInfo = await tokenStore.sendMessageWithPromise(
          tokenId,
          "presetteam_getinfo",
          {},
          5000,
        );
        if (!teamInfo || !teamInfo.presetTeamInfo) {
          addLog({
            time: new Date().toLocaleTimeString(),
            message: `阵容信息异常: ${JSON.stringify(teamInfo)}`,
            type: "warning",
          });
        }

        const currentFormation = teamInfo?.presetTeamInfo?.useTeamId;
        let Isswitching = false;
        if (currentFormation === tokenSettings.towerFormation) {
          addLog({
            time: new Date().toLocaleTimeString(),
            message: `当前已是阵容${tokenSettings.towerFormation}，无需切换`,
            type: "info",
          });
        } else {
          await tokenStore.sendMessageWithPromise(
            tokenId,
            "presetteam_saveteam",
            { teamId: tokenSettings.towerFormation },
            5000,
          );
          Isswitching = true;
          addLog({
            time: new Date().toLocaleTimeString(),
            message: `成功切换到阵容${tokenSettings.towerFormation}`,
            type: "info",
          });
        }

        // Initial check
        await tokenStore
          .sendMessageWithPromise(tokenId, "tower_getinfo", {}, 5000)
          .catch(() => {});
        let roleInfo = await tokenStore.sendGetRoleInfo(tokenId);
        let energy = roleInfo?.role?.tower?.energy || 0;
        addLog({
          time: new Date().toLocaleTimeString(),
          message: `${token.name} 初始体力: ${energy}`,
          type: "info",
        });

        let count = 0;
        const MAX_CLIMB = 100;
        let consecutiveFailures = 0;

        while (energy > 0 && count < MAX_CLIMB && !shouldStop.value) {
          try {
            await tokenStore.sendMessageWithPromise(
              tokenId,
              "fight_starttower",
              {},
              5000,
            );
            count++;
            consecutiveFailures = 0;
            addLog({
              time: new Date().toLocaleTimeString(),
              message: `${token.name} 爬塔第 ${count} 次`,
              type: "info",
            });

            await new Promise((r) => setTimeout(r, 1000));

            // Refresh energy
            // 默认每5次刷新一次，或体力不足时刷新
            if (count % 5 === 0) {
              try {
                roleInfo = await tokenStore.sendGetRoleInfo(tokenId);
                energy = roleInfo?.role?.tower?.energy || 0;
              } catch (e) {
                // 忽略刷新失败
              }
            } else {
              // 尝试从本地缓存获取最新的体力信息（如果其他地方更新了）
              const storeRoleInfo = tokenStore.gameData?.roleInfo;
              const storeEnergy = storeRoleInfo?.role?.tower?.energy;

              // 如果store中的体力大于当前预计剩余体力，说明可能有额外恢复/奖励，使用store的值
              if (storeEnergy !== undefined && storeEnergy > energy - 1) {
                energy = storeEnergy;
              } else {
                // 本地扣除体力
                energy--;
              }
            }
          } catch (err) {
            if (err.message && err.message.includes("200400")) {
              addLog({
                time: new Date().toLocaleTimeString(),
                message: `${token.name} 操作过快 (200400)，等待5秒后重试...`,
                type: "warning",
              });
              await new Promise((r) => setTimeout(r, 5000));
              continue;
            }

            // 处理"上座塔奖励未领取"错误 (1500040)
            if (err.message && err.message.includes("1500040")) {
              addLog({
                time: new Date().toLocaleTimeString(),
                message: `${token.name} 上座塔奖励未领取，尝试自动领取并等待...`,
                type: "warning",
              });

              // 尝试获取当前塔层数
              try {
                // 如果本地没有roleInfo，尝试获取一次
                if (!roleInfo) {
                  roleInfo = await tokenStore.sendGetRoleInfo(tokenId);
                }
                const towerId = roleInfo?.role?.tower?.id;

                if (towerId !== undefined) {
                  const rewardFloor = Math.floor(towerId / 10);
                  if (rewardFloor > 0) {
                    addLog({
                      time: new Date().toLocaleTimeString(),
                      message: `${token.name} 尝试领取第 ${rewardFloor} 层奖励`,
                      type: "info",
                    });
                    // 发送领取请求，不等待响应，因为可能通过事件处理了
                    tokenStore.sendMessage(tokenId, "tower_claimreward", {
                      rewardId: rewardFloor,
                    });
                  }
                }
              } catch (e) {
                // 忽略获取信息失败
              }

              // 等待较长时间让领取生效
              await new Promise((r) => setTimeout(r, 3000));

              // 刷新角色信息以更新状态
              try {
                roleInfo = await tokenStore.sendGetRoleInfo(tokenId);
                energy = roleInfo?.role?.tower?.energy || 0;
              } catch (e) {}

              // 重置连续失败计数，因为这是一个可恢复的错误
              consecutiveFailures = 0;
              continue;
            }

            consecutiveFailures++;
            addLog({
              time: new Date().toLocaleTimeString(),
              message: `战斗出错: ${err.message} (重试 ${consecutiveFailures}/3)`,
              type: "warning",
            });

            if (consecutiveFailures >= 3) {
              addLog({
                time: new Date().toLocaleTimeString(),
                message: `${token.name} 连续失败次数过多，停止爬塔`,
                type: "error",
              });
              break;
            }

            await new Promise((r) => setTimeout(r, 2000));

            try {
              roleInfo = await tokenStore.sendGetRoleInfo(tokenId);
              energy = roleInfo?.role?.tower?.energy || 0;
            } catch (e) {
              // 忽略刷新失败
            }
          }
        }
        if (Isswitching) {
          await tokenStore.sendMessageWithPromise(
            tokenId,
            "presetteam_saveteam",
            { teamId: currentFormation },
            5000,
          );
        }
        tokenStatus.value[tokenId] = "completed";
        addLog({
          time: new Date().toLocaleTimeString(),
          message: `=== ${token.name} 爬塔结束，共 ${count} 次 ===`,
          type: "success",
        });
      } catch (error) {
        console.error(error);
        tokenStatus.value[tokenId] = "failed";
        addLog({
          time: new Date().toLocaleTimeString(),
          message: `${token.name} 爬塔失败: ${error.message}`,
          type: "error",
        });
      } finally {
        tokenStore.closeWebSocketConnection(tokenId);
        releaseConnectionSlot();
        addLog({
          time: new Date().toLocaleTimeString(),
          message: `${token.name} 连接已关闭  (队列: ${connectionQueue.active}/${batchSettings.maxActive})`,
          type: "info",
        });
      }
    });

    await Promise.all(taskPromises);

    isRunning.value = false;
    currentRunningTokenId.value = null;
    message.success("批量爬塔结束");
  };

  /**
   * 爬怪异塔
   */
  const climbWeirdTower = async () => {
    if (selectedTokens.value.length === 0) return;

    isRunning.value = true;
    shouldStop.value = false;

    selectedTokens.value.forEach((id) => {
      tokenStatus.value[id] = "waiting";
    });

    const taskPromises = selectedTokens.value.map(async (tokenId) => {
      if (shouldStop.value) return;

      tokenStatus.value[tokenId] = "running";

      const token = tokens.value.find((t) => t.id === tokenId);
      // 加载该Token的独立配置，如果未找到则回退到currentSettings
      const tokenSettings = loadSettings
        ? loadSettings(tokenId) || currentSettings
        : currentSettings;

      try {
        addLog({
          time: new Date().toLocaleTimeString(),
          message: `=== 开始爬怪异塔: ${token.name} ===`,
          type: "info",
        });

        await ensureConnection(tokenId);

        const teamInfo = await tokenStore.sendMessageWithPromise(
          tokenId,
          "presetteam_getinfo",
          {},
          5000,
        );
        if (!teamInfo || !teamInfo.presetTeamInfo) {
          addLog({
            time: new Date().toLocaleTimeString(),
            message: `阵容信息异常: ${JSON.stringify(teamInfo)}`,
            type: "warning",
          });
        }

        const currentFormation = teamInfo?.presetTeamInfo?.useTeamId;
        let Isswitching = false;
        if (currentFormation === tokenSettings.towerFormation) {
          addLog({
            time: new Date().toLocaleTimeString(),
            message: `当前已是阵容${tokenSettings.towerFormation}，无需切换`,
            type: "info",
          });
        } else {
          await tokenStore.sendMessageWithPromise(
            tokenId,
            "presetteam_saveteam",
            { teamId: tokenSettings.towerFormation },
            5000,
          );
          Isswitching = true;
          addLog({
            time: new Date().toLocaleTimeString(),
            message: `成功切换到阵容${tokenSettings.towerFormation}`,
            type: "info",
          });
        }

        // 获取怪异塔信息
        const evotowerinfo1 = await tokenStore.sendMessageWithPromise(
          tokenId,
          "evotower_getinfo",
          {},
          5000,
        );

        let currentEnergy = evotowerinfo1?.evoTower?.energy;

        addLog({
          time: new Date().toLocaleTimeString(),
          message: `${token.name} 初始能量: ${currentEnergy}`,
          type: "info",
        });

        // 爬塔前先补领未领取的章节奖励，否则 evotower_readyfight 会被拒绝（12200020）
        await claimPendingEvoTowerRewards(
          tokenStore,
          tokenId,
          evotowerinfo1?.evoTower,
          (message, type) =>
            addLog({
              time: new Date().toLocaleTimeString(),
              message: `${token.name} ${message}`,
              type,
            }),
        );

        let count = 0;
        const MAX_CLIMB = normalizeWeirdTowerMaxClimb(
          weirdTowerMaxClimb?.value ?? weirdTowerMaxClimb,
        );
        let consecutiveFailures = 0;

        addLog({
          time: new Date().toLocaleTimeString(),
          message: `${token.name} 本次最多爬怪异塔 ${MAX_CLIMB} 次`,
          type: "info",
        });

        while (currentEnergy > 0 && count < MAX_CLIMB && !shouldStop.value) {
          try {
            await tokenStore.sendMessageWithPromise(
              tokenId,
              "evotower_readyfight",
              {},
              5000,
            );

            await tokenStore.sendMessageWithPromise(
              tokenId,
              "evotower_fight",
              {
                battleNum: 1,
                winNum: 1,
              },
              10000,
            );

            count++;
            consecutiveFailures = 0;
            addLog({
              time: new Date().toLocaleTimeString(),
              message: `${token.name} 爬怪异塔第 ${count} 次`,
              type: "info",
            });

            await new Promise((resolve) => setTimeout(resolve, delayConfig?.actionDelay || 500));

            const evotowerinfo2 = await tokenStore.sendMessageWithPromise(
              tokenId,
              "evotower_getinfo",
              {},
              5000,
            );

            // 检查并领取每日任务奖励
            if (
              evotowerinfo2 &&
              evotowerinfo2.evoTower &&
              evotowerinfo2.evoTower.taskClaimMap
            ) {
              const now = new Date();
              const year = now.getFullYear().toString().slice(2);
              const month = (now.getMonth() + 1).toString().padStart(2, "0");
              const day = now.getDate().toString().padStart(2, "0");
              const dateKey = `${year}${month}${day}`;

              const dailyTasks =
                evotowerinfo2.evoTower.taskClaimMap[dateKey] || {};
              const taskIds = [1, 2, 3];

              for (const taskId of taskIds) {
                if (!dailyTasks[taskId]) {
                  await tokenStore
                    .sendMessageWithPromise(
                      tokenId,
                      "evotower_claimtask",
                      { taskId },
                      2000,
                    )
                    .then(() => {
                      addLog({
                        time: new Date().toLocaleTimeString(),
                        message: `${token.name} 领取每日任务奖励 ${taskId} 成功`,
                        type: "success",
                      });
                    })
                    .catch(() => {});
                  await new Promise((r) => setTimeout(r, 200));
                }
              }
            }

            // 通关章节奖励：以 rewardTowerId 为准判断是否有未领取的章节
            // （原按 (towerId % 10) + 1 === 1 判断，towerId 为 10 的整数倍时恒成立，
            //   会重复发送领奖命令，且无法感知历史未领取的章节）
            await claimPendingEvoTowerRewards(
              tokenStore,
              tokenId,
              evotowerinfo2?.evoTower,
              (message, type) =>
                addLog({
                  time: new Date().toLocaleTimeString(),
                  message: `${token.name} ${message}`,
                  type,
                }),
            );

            // 刷新能量
            try {
              const evotowerinfoRefresh1 =
                await tokenStore.sendMessageWithPromise(
                  tokenId,
                  "evotower_getinfo",
                  {},
                  5000,
                );
              currentEnergy = evotowerinfoRefresh1?.evoTower?.energy || 0;
            } catch (e) {
              // 忽略刷新失败
            }
          } catch (err) {
            consecutiveFailures++;
            addLog({
              time: new Date().toLocaleTimeString(),
              message: `战斗出错: ${err.message} (重试 ${consecutiveFailures}/3)`,
              type: "warning",
            });

            if (err.message && err.message.includes("400340")) {
              addLog({
                time: new Date().toLocaleTimeString(),
                message: `${token.name} 操作过快 (服务器错误)，等待五分钟后继续...`,
                type: "warning",
              });

              // 关闭连接释放服务器资源，但保持槽位占用（其他token继续等待）
              tokenStore.closeWebSocketConnection(tokenId);

              await new Promise((r) => setTimeout(r, 300000));

              // 直接重新连接（槽位未释放，不需要重新获取）
              const latestToken = tokens.value.find((t) => t.id === tokenId);
              tokenStore.createWebSocketConnection(
                tokenId,
                latestToken.token,
                latestToken.wsUrl,
              );
              // 等待连接成功
              let connected = false;
              const startTime = Date.now();
              while (!connected && Date.now() - startTime < 10000) {
                await new Promise((r) => setTimeout(r, 500));
                connected = tokenStore.getWebSocketStatus(tokenId) === "connected";
              }

              if (!connected) {
                throw new Error("重新连接失败");
              }

              addLog({
                time: new Date().toLocaleTimeString(),
                message: `${token.name} 重新连接成功，继续爬塔...`,
                type: "warning",
              });
            }

            if (consecutiveFailures >= 3) {
              addLog({
                time: new Date().toLocaleTimeString(),
                message: `${token.name} 连续失败次数过多，停止爬怪异塔`,
                type: "error",
              });
              break;
            }

            await new Promise((r) => setTimeout(r, 1000));

            try {
              const evotowerinfoRefresh2 =
                await tokenStore.sendMessageWithPromise(
                  tokenId,
                  "evotower_getinfo",
                  {},
                  5000,
                );
              currentEnergy = evotowerinfoRefresh2?.evoTower?.energy || 0;
            } catch (e) {
              // 忽略刷新失败
            }
          }
        }
        if (Isswitching) {
          await tokenStore.sendMessageWithPromise(
            tokenId,
            "presetteam_saveteam",
            { teamId: currentFormation },
            5000,
          );
        }
        tokenStatus.value[tokenId] = "completed";
        addLog({
          time: new Date().toLocaleTimeString(),
          message: `=== ${token.name} 爬怪异塔结束，共 ${count} 次 ===`,
          type: "success",
        });
      } catch (error) {
        console.error(error);
        tokenStatus.value[tokenId] = "failed";
        addLog({
          time: new Date().toLocaleTimeString(),
          message: `${token.name} 爬怪异塔失败: ${error.message}`,
          type: "error",
        });

        // 保存错误标志到 token，供 finally 中判断是否延迟
        token._hasSpeedError = error.message && error.message.includes("400340");

      } finally {
        tokenStore.closeWebSocketConnection(tokenId);
        addLog({
          time: new Date().toLocaleTimeString(),
          message: `${token.name} 连接已关闭  (队列: ${connectionQueue.active}/${batchSettings.maxActive})`,
          type: "info",
        });

        // 怪异塔爬塔过快时候，暂停五分钟
        if (token._hasSpeedError) {
          addLog({
            time: new Date().toLocaleTimeString(),
            message: `${token.name} 操作过快 (服务器错误)，等待五分钟后继续...`,
            type: "warning",
          });
          await new Promise((r) => setTimeout(r, 300000));
          delete token._hasSpeedError; // 清理标志
        }

        // 释放连接槽位
        releaseConnectionSlot();
      }
    });

    await Promise.all(taskPromises);

    isRunning.value = false;
    currentRunningTokenId.value = null;
    message.success("批量爬怪异塔结束");
  };

  /**
   * 领取怪异塔免费道具
   */
  const batchClaimFreeEnergy = async () => {
    if (selectedTokens.value.length === 0) return;
    isRunning.value = true;
    shouldStop.value = false;

    selectedTokens.value.forEach((id) => {
      tokenStatus.value[id] = "waiting";
    });

    const taskPromises = selectedTokens.value.map(async (tokenId) => {
      if (shouldStop.value) return;
      tokenStatus.value[tokenId] = "running";

      const token = tokens.value.find((t) => t.id === tokenId);
      try {
        addLog({
          time: new Date().toLocaleTimeString(),
          message: `=== 开始领取怪异塔免费道具: ${token.name} ===`,
          type: "info",
        });

        await ensureConnection(tokenId);

        const freeEnergyResult = await tokenStore.sendMessageWithPromise(
          tokenId,
          "mergebox_getinfo",
          {
            actType: 1,
          },
          5000,
        );

        if (freeEnergyResult && freeEnergyResult.mergeBox.freeEnergy > 0) {
          await tokenStore.sendMessageWithPromise(
            tokenId,
            "mergebox_claimfreeenergy",
            {
              actType: 1,
            },
            5000,
          );
          addLog({
            time: new Date().toLocaleTimeString(),
            message: `=== ${token.name} 成功领取免费道具${freeEnergyResult.mergeBox.freeEnergy}个`,
            type: "success",
          });
        } else {
          addLog({
            time: new Date().toLocaleTimeString(),
            message: `===  ${token.name} 暂无免费道具可领取`,
            type: "success",
          });
        }

        tokenStatus.value[tokenId] = "completed";
      } catch (error) {
        console.error(error);
        tokenStatus.value[tokenId] = "failed";
        addLog({
          time: new Date().toLocaleTimeString(),
          message: `=== ${token.name} 领取免费道具失败: ${error.message || "未知错误"}`,
          type: "error",
        });
      } finally {
        tokenStore.closeWebSocketConnection(tokenId);
        releaseConnectionSlot();
        addLog({
          time: new Date().toLocaleTimeString(),
          message: `${token.name} 连接已关闭  (队列: ${connectionQueue.active}/${batchSettings.maxActive})`,
          type: "info",
        });
      }
    });

    await Promise.all(taskPromises);

    isRunning.value = false;
    currentRunningTokenId.value = null;
    message.success("批量领取怪异塔免费道具结束");
  };

  /**
   * 换皮闯关
   */
  const skinChallenge = async () => {
    if (selectedTokens.value.length === 0) return;

    isRunning.value = true;
    shouldStop.value = false;

    selectedTokens.value.forEach((id) => {
      tokenStatus.value[id] = "waiting";
    });

    const taskPromises = selectedTokens.value.map(async (tokenId) => {
      if (shouldStop.value) return;

      tokenStatus.value[tokenId] = "running";
      const token = tokens.value.find((t) => t.id === tokenId);

      try {
        addLog({
          time: new Date().toLocaleTimeString(),
          message: `=== 开始换皮闯关: ${token.name} ===`,
          type: "info",
        });

        await ensureConnection(tokenId);

        var actId=2606261;//先临时写死
        // 获取活动信息
        let res = await tokenStore.sendMessageWithPromise(
          tokenId,
          "towers_getinfo",
          { actId: getTowerActId() },
          5000,
        );

        let towerData = res.actId
          ? res
          : res.towerData && res.towerData.actId
            ? res.towerData
            : res;

        // 检查活动是否有效
        if (!towerData.actId) {
          addLog({
            time: new Date().toLocaleTimeString(),
            message: `${token.name} 换皮闯关活动信息获取失败`,
            type: "warning",
          });
          tokenStatus.value[tokenId] = "failed";
          return;
        }

        //const actId = String(towerData.actId);
        if (actId.length >= 6) {
          const year = `20${actId.substring(0, 2)}`;
          const month = actId.substring(2, 4);
          const day = actId.substring(4, 6);
          const startDate = new Date(`${year}-${month}-${day}T00:00:00`);
          const endDate = new Date(startDate);
          endDate.setDate(startDate.getDate() + 7);
          const now = new Date();
          if (now < startDate || now >= endDate) {
            addLog({
              time: new Date().toLocaleTimeString(),
              message: `${token.name} 换皮闯关活动已结束`,
              type: "warning",
            });
            tokenStatus.value[tokenId] = "completed";
            return;
          }
        }

        let levelRewardMap = towerData.levelRewardMap || {};

        // 计算今日开放的BOSS
        const todayWeekDay = new Date().getDay(); // 0-6 (Sun-Sat)
        const openTowerMap = {
          5: [1], // Friday
          6: [2], // Saturday
          0: [3], // Sunday
          1: [4], // Monday
          2: [5], // Tuesday
          3: [6], // Wednesday
          4: [1, 2, 3, 4, 5, 6], // Thursday (All open)
        };
        const todayOpenTowers = openTowerMap[todayWeekDay] || [];

        // 辅助函数：判断是否已通关
        const isTowerCleared = (type, map) => {
          const key1 = `${type}008`;
          const key2 = Number(key1);
          return !!(map[key1] || map[key2]);
        };

        // 辅助函数：获取当前层数
        const getTowerLevel = (type, map) => {
          for (let i = 8; i >= 1; i--) {
            const key1 = `${type}00${i}`;
            const key2 = Number(key1);
            if (map[key1] || map[key2]) {
              if (i === 8) return 8;
              return i + 1;
            }
          }
          return 1;
        };

        // 筛选未通关的BOSS
        const targetTowers = todayOpenTowers.filter(
          (type) => !isTowerCleared(type, levelRewardMap),
        );

        if (todayWeekDay === 4) {
          addLog({
            time: new Date().toLocaleTimeString(),
            message: `${token.name} 周四全开放，检测到需补打BOSS: ${targetTowers.length > 0 ? targetTowers.join(", ") : "无"}`,
            type: "info",
          });
        } else if (targetTowers.length === 0 && todayOpenTowers.length > 0) {
          addLog({
            time: new Date().toLocaleTimeString(),
            message: `${token.name} 今日BOSS ${todayOpenTowers[0]} 已通关`,
            type: "info",
          });
        }

        if (targetTowers.length === 0) {
          tokenStatus.value[tokenId] = "completed";
          addLog({
            time: new Date().toLocaleTimeString(),
            message: `=== ${token.name} 换皮闯关结束 (无需挑战) ===`,
            type: "success",
          });
          return;
        }

        for (const type of targetTowers) {
          if (shouldStop.value) break;

          addLog({
            time: new Date().toLocaleTimeString(),
            message: `${token.name} 开始挑战 BOSS ${type}`,
            type: "info",
          });

          let needStart = true;
          let loop = true;
          let failCount = 0;

          while (loop && !shouldStop.value) {
            if (needStart) {
              await tokenStore.sendMessageWithPromise(
                tokenId,
                "towers_start",
                { actId: getTowerActId(), towerType: type },
                5000,
              );
              // 稍微等待一下
              await new Promise((r) => setTimeout(r, 500));
            }

            const fightRes = await tokenStore.sendMessageWithPromise(
              tokenId,
              "towers_fight",
              { actId: getTowerActId(), towerType: type },
              5000,
            );
            const battleData = fightRes?.battleData;
            const curHP = battleData?.result?.accept?.ext?.curHP;

            const currentLevel = getTowerLevel(type, levelRewardMap);

            if (curHP === 0) {
              addLog({
                time: new Date().toLocaleTimeString(),
                message: `${token.name} BOSS ${type} 第 ${currentLevel} 层挑战成功`,
                type: "success",
              });

              needStart = false;
              failCount = 0;

              // 刷新数据
              res = await tokenStore.sendMessageWithPromise(
                tokenId,
                "towers_getinfo",
                { actId: getTowerActId() },
                5000,
              );
              towerData = res.actId
                ? res
                : res.towerData && res.towerData.actId
                  ? res.towerData
                  : res;
              levelRewardMap = towerData.levelRewardMap || {};

              if (isTowerCleared(type, levelRewardMap)) {
                loop = false;
                addLog({
                  time: new Date().toLocaleTimeString(),
                  message: `${token.name} BOSS ${type} 全部通关`,
                  type: "success",
                });
              } else {
                await new Promise((r) => setTimeout(r, 1000));
              }
            } else {
              addLog({
                time: new Date().toLocaleTimeString(),
                message: `${token.name} BOSS ${type} 第 ${currentLevel} 层挑战失败`,
                type: "warning",
              });

              needStart = true;
              failCount++;

              if (failCount >= 3) {
                addLog({
                  time: new Date().toLocaleTimeString(),
                  message: `${token.name} BOSS ${type} 连续失败3次，跳过`,
                  type: "error",
                });
                loop = false;
              } else {
                await new Promise((r) => setTimeout(r, 1000));
              }
            }
          }
        }

        // 闯关结束后循环领取奖励
        addLog({
          time: new Date().toLocaleTimeString(),
          message: `${token.name} 闯关结束，开始领取奖励`,
          type: "info",
        });
        let claimCount = 0;
        const claimActId =
          Number(actId) % 10 === 1 ? Number(actId) + 1 : Number(actId);
        try {
          while (!shouldStop.value) {
            await tokenStore.sendMessageWithPromise(
              tokenId,
              "activity_startactegame",
              { actId: claimActId },
              5000,
            );
            claimCount++;
            addLog({
              time: new Date().toLocaleTimeString(),
              message: `${token.name} 活动 ${claimActId} 领取奖励第 ${claimCount} 次`,
              type: "success",
            });
            await new Promise((r) => setTimeout(r, 300));
          }
        } catch (e) {
          addLog({
            time: new Date().toLocaleTimeString(),
            message: `${token.name} 活动 ${claimActId} 领取结束（共 ${claimCount} 次）`,
            type: claimCount > 0 ? "success" : "info",
          });
        }
        if (claimCount > 0) {
          addLog({
            time: new Date().toLocaleTimeString(),
            message: `${token.name} 领取奖励 ${claimCount} 次`,
            type: "success",
          });
        }

        tokenStatus.value[tokenId] = "completed";
        addLog({
          time: new Date().toLocaleTimeString(),
          message: `=== ${token.name} 换皮闯关结束 ===`,
          type: "success",
        });
      } catch (error) {
        console.error(error);
        tokenStatus.value[tokenId] = "failed";

        let errorMessage = error.message;
        if (errorMessage && errorMessage.includes("200330")) {
          errorMessage = "存在未完成的挑战，需要手动处理";
        }

        addLog({
          time: new Date().toLocaleTimeString(),
          message: `${token.name} 换皮闯关失败: ${errorMessage}`,
          type: "error",
        });
      } finally {
        tokenStore.closeWebSocketConnection(tokenId);
        releaseConnectionSlot();
        addLog({
          time: new Date().toLocaleTimeString(),
          message: `${token.name} 断开连接`,
          type: "info",
        });
      }
    });

    await Promise.all(taskPromises);
    isRunning.value = false;
    currentRunningTokenId.value = null;
  };

  /**
   * 批量使用道具
   */
  const batchUseItems = async () => {
    if (selectedTokens.value.length === 0) return;
    isRunning.value = true;
    shouldStop.value = false;

    selectedTokens.value.forEach((id) => {
      tokenStatus.value[id] = "waiting";
    });

    const taskPromises = selectedTokens.value.map(async (tokenId) => {
      if (shouldStop.value) return;
      tokenStatus.value[tokenId] = "running";
      const token = tokens.value.find((t) => t.id === tokenId);

      try {
        addLog({
          time: new Date().toLocaleTimeString(),
          message: `=== 开始使用道具: ${token.name} ===`,
          type: "info",
        });

        await ensureConnection(tokenId);

        // 1. 获取活动信息
        const infoRes = await tokenStore.sendMessageWithPromise(
          tokenId,
          "mergebox_getinfo",
          { actType: 1 },
          5000,
        );

        // 获取怪异塔信息以读取剩余道具数量
        const towerInfoRes = await tokenStore.sendMessageWithPromise(
          tokenId,
          "evotower_getinfo",
          {},
          5000,
        );

        if (!infoRes || !infoRes.mergeBox) {
          throw new Error("获取活动信息失败");
        }

        let costTotalCnt = infoRes.mergeBox.costTotalCnt || 0;
        let lotteryLeftCnt = towerInfoRes?.evoTower?.lotteryLeftCnt || 0;

        if (lotteryLeftCnt <= 0) {
          addLog({
            time: new Date().toLocaleTimeString(),
            message: `${token.name} 没有剩余道具可使用`,
            type: "warning",
          });
          tokenStatus.value[tokenId] = "completed";
          return;
        }

        addLog({
          time: new Date().toLocaleTimeString(),
          message: `${token.name} 开始使用道具，剩余：${lotteryLeftCnt}，已用：${costTotalCnt}`,
          type: "info",
        });

        let processedCount = 0;

        while (lotteryLeftCnt > 0 && !shouldStop.value) {
          let pos = {};
          if (costTotalCnt < 2) {
            pos = { gridX: 4, gridY: 5 };
          } else if (costTotalCnt < 102) {
            pos = { gridX: 7, gridY: 3 };
          } else {
            pos = { gridX: 6, gridY: 3 };
          }

          // 2. 使用道具
          await tokenStore.sendMessageWithPromise(
            tokenId,
            "mergebox_openbox",
            {
              actType: 1,
              pos,
            },
            5000,
          );

          costTotalCnt++;
          lotteryLeftCnt--;
          processedCount++;

          await new Promise((res) => setTimeout(res, 500));
        }

        // 领取累计奖励
        await tokenStore
          .sendMessageWithPromise(
            tokenId,
            "mergebox_claimcostprogress",
            { actType: 1 },
            5000,
          )
          .catch(() => {});
        addLog({
          time: new Date().toLocaleTimeString(),
          message: `${token.name} 尝试领取累计使用奖励`,
          type: "info",
        });

        tokenStatus.value[tokenId] = "completed";
        addLog({
          time: new Date().toLocaleTimeString(),
          message: `=== ${token.name} 使用道具结束，共使用 ${processedCount} 次 ===`,
          type: "success",
        });
      } catch (error) {
        console.error(error);
        tokenStatus.value[tokenId] = "failed";
        addLog({
          time: new Date().toLocaleTimeString(),
          message: `${token.name} 使用道具失败: ${error.message}`,
          type: "error",
        });
      } finally {
        tokenStore.closeWebSocketConnection(tokenId);
        releaseConnectionSlot();
        addLog({
          time: new Date().toLocaleTimeString(),
          message: `${token.name} 断开连接`,
          type: "info",
        });
      }
    });

    await Promise.all(taskPromises);
    isRunning.value = false;
    currentRunningTokenId.value = null;
    message.success("批量使用道具结束");
  };

  // Reward names/descriptions for merge-progress tasks, keyed by task level
  // (last two digits of taskId). Used for log messages only.
  const mergeRewardMapping = {
    2: { name: "短裙手套", reward: "10随机红色碎片" },
    3: { name: "拽拽菜篮", reward: "2黄金鱼竿" },
    4: { name: "狂野菜板", reward: "2招募令" },
    5: { name: "大胃锅", reward: "2珍珠" },
    6: { name: "幽影茶壶", reward: "5皮肤币" },
    7: { name: "愤怒面包机", reward: "2珍珠" },
    8: { name: "惊讶榨汁机", reward: "1四圣宝珠碎片" },
    9: { name: "动感电饭锅", reward: "5000白玉" },
    10: { name: "迅捷烤炉", reward: "12珍珠" },
    11: { name: "至尊打蛋机", reward: "15彩玉" },
    12: { name: "完美烤炉", reward: "24珍珠" },
  };

  const delayMerge = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  const readBoard = async (send) => {
    const info = await send("mergebox_getinfo");
    if (!info?.mergeBox) throw new Error("获取合成盒子信息失败");
    return info.mergeBox;
  };

  // 只忽略明确表示未达成或已经领取的响应。连接异常时无法确定请求结果。
  const claimReward = async (send, cmd, params, timeout) => {
    try {
      await send(cmd, params, timeout);
      return true;
    } catch (error) {
      if (
        [700010, 700020, 3500020, 1000020, 12000116].includes(
          towerErrorCode(error),
        )
      )
        return false;
      throw error;
    }
  };

  const runMergeRound = async (send, log, board) => {
    const { taskMap = {}, taskClaimMap = {}, gridMap = {} } = board;
    let claimed = false;
    for (const [id, progress] of Object.entries(taskMap)) {
      if (!Number(progress) || Number(taskClaimMap[id])) continue;
      const success = await claimReward(
        send,
        "mergebox_claimmergeprogress",
        { actType: 1, taskId: Number(id) },
        2000,
      );
      if (!success) continue;
      const level = Number(id.slice(-2));
      const reward = mergeRewardMapping[level]?.reward;
      log(
        `领取合成奖励 ${reward ? `${level}级 ${reward}` : `任务${id}`}`,
        "success",
      );
      claimed = true;
      await delayMerge(500);
    }

    const groups = new Map();
    for (const [x, column] of Object.entries(gridMap)) {
      for (const [y, cell] of Object.entries(column)) {
        if (
          !isSameGameValue(cell.gridConfId, 0) ||
          !(cell.gridItemId > 0) ||
          cell.isLock
        )
          continue;
        const id = String(cell.gridItemId);
        if (!groups.has(id)) groups.set(id, []);
        groups.get(id).push({ gridX: Number(x), gridY: Number(y) });
      }
    }

    let merged = false;
    for (const group of groups.values()) {
      if (group.length < 2) continue;
      // 合成到 8 级后，服务端一次处理整张棋盘。
      if (Number(taskMap["251212208"]) > 0) {
        await send("mergebox_automergeitem", { actType: 1 }, 10000);
        await delayMerge(1500);
        return { merged: true, claimed };
      }
      for (let i = 1; i < group.length; i += 2) {
        await send(
          "mergebox_mergeitem",
          { actType: 1, sourcePos: group[i - 1], targetPos: group[i] },
          1000,
        );
        merged = true;
        await delayMerge(300);
      }
    }
    return { merged, claimed };
  };

  const claimFreeEnergy = async (send, log, board) => {
    if (!(board.freeEnergy > 0)) return false;
    const success = await claimReward(send, "mergebox_claimfreeenergy");
    if (success) log(`领取免费道具 ${board.freeEnergy} 个`, "success");
    return success;
  };

  const runMergeTask = async (send, log, useKeys) => {
    const maxRounds = useKeys ? 50 : 20;
    let totalUsed = 0;
    let mergeRounds = 0;
    let expectedCost = 0;
    if (useKeys) await claimFreeEnergy(send, log, await readBoard(send));

    for (let round = 1; round <= maxRounds; round++) {
      let full = false;
      if (useKeys) {
        const info = await send("evotower_getinfo", {});
        if (!info?.evoTower) throw new Error("获取怪异塔信息失败");
        const keys = Number(info.evoTower.lotteryLeftCnt ?? 0);
        if (!Number.isSafeInteger(keys) || keys < 0)
          throw new Error("钥匙数量异常");
        log(`第 ${round} 轮，剩余钥匙 ${keys}`);
        if (keys > 0) {
          const board = await readBoard(send);
          let cost = Number(board.costTotalCnt ?? 0);
          if (!Number.isSafeInteger(cost) || cost < expectedCost)
            throw new Error("累计用量尚未同步，停止开箱");
          for (let opened = 0; opened < keys; opened++) {
            const pos =
              cost < 2
                ? { gridX: 4, gridY: 5 }
                : cost < 102
                  ? { gridX: 7, gridY: 3 }
                  : { gridX: 6, gridY: 3 };
            try {
              await send("mergebox_openbox", { actType: 1, pos });
            } catch (error) {
              // 仅满格明确表示钥匙没有消耗。超时、断线或限流时不能重发。
              if (towerErrorCode(error) !== 12300040) throw error;
              full = true;
              log("棋盘已满，尝试合成腾位", "warning");
              break;
            }
            cost++;
            expectedCost = cost;
            totalUsed++;
            await delayMerge(500);
          }
        }
      }

      const board = await readBoard(send);
      const { merged, claimed } = await runMergeRound(send, log, board);
      if (merged) mergeRounds++;
      let toppedUp = false;
      if (useKeys) {
        if (await claimReward(send, "mergebox_claimcostprogress"))
          log("已领取累计消耗奖励", "success");
        if (full && !merged)
          throw new Error("棋盘已满且无可合成物品，仍有钥匙未使用");
        toppedUp = await claimFreeEnergy(send, log, board);
      }
      if (!merged && !claimed && !toppedUp) return { totalUsed, mergeRounds };
      await delayMerge(500);
    }
    throw new Error(`已达上限 ${maxRounds} 轮，任务尚未完成`);
  };

  const runMergeBatch = async (useKeys) => {
    if (isRunning.value || !selectedTokens.value.length) return;
    const ids = [...new Set(selectedTokens.value)];
    const label = useKeys ? "怪异塔领取+使用+合成" : "一键合成";
    isRunning.value = true;
    shouldStop.value = false;
    const checkStop = () => {
      if (shouldStop.value) throw new Error("任务已停止");
    };
    const runAccount = async (tokenId) => {
      const token = tokens.value.find((t) => t.id === tokenId);
      const log = (text, type = "info") =>
        addLog({
          time: new Date().toLocaleTimeString(),
          message: `${token?.name ?? "已移除的账号"} ${text}`,
          type,
        });
      const send = async (cmd, params = { actType: 1 }, timeout = 5000) => {
        checkStop();
        const result = await tokenStore.sendMessageWithPromise(
          tokenId,
          cmd,
          params,
          timeout,
        );
        checkStop();
        return result;
      };
      let ownsSlot = false;
      tokenStatus.value[tokenId] = "waiting";
      try {
        checkStop();
        if (!token) throw new Error("账号已移除");
        await ensureConnection(tokenId, 2, (owned) => {
          ownsSlot = owned;
        });
        checkStop();
        tokenStatus.value[tokenId] = "running";
        log(`开始${label}`);
        const { totalUsed, mergeRounds } = await runMergeTask(
          send,
          log,
          useKeys,
        );
        checkStop();
        tokenStatus.value[tokenId] = "completed";
        const used = useKeys ? `使用钥匙 ${totalUsed} 个，` : "";
        log(`${label}完成，${used}合成 ${mergeRounds} 轮`, "success");
      } catch (error) {
        if (shouldStop.value || error?.interrupted) {
          tokenStatus.value[tokenId] = "stopped";
          log(`${label}已停止`, "warning");
        } else if (towerErrorCode(error) === 200160) {
          tokenStatus.value[tokenId] = "completed";
          log("怪异塔模块未开启，已跳过", "warning");
        } else {
          tokenStatus.value[tokenId] = "failed";
          log(`${label}失败，${error?.message || error}`, "error");
        }
      } finally {
        if (ownsSlot) {
          try {
            tokenStore.closeWebSocketConnection(tokenId);
          } catch (error) {
            log(`关闭连接失败，${error.message}`, "warning");
          } finally {
            releaseConnectionSlot();
          }
        }
      }
    };
    try {
      await Promise.all(ids.map(runAccount));
    } finally {
      isRunning.value = false;
      currentRunningTokenId.value = null;
    }
    if (
      shouldStop.value ||
      ids.some((id) => tokenStatus.value[id] === "stopped")
    )
      message.warning(`批量${label}已停止`);
    else if (ids.some((id) => tokenStatus.value[id] === "failed"))
      message.warning(`批量${label}结束，部分账号未完成`);
    else message.success(`批量${label}结束`);
  };

  const batchMergeItems = () => runMergeBatch(false);
  const batchUseAndMergeItems = () => runMergeBatch(true);

  return {
    climbTower,
    climbWeirdTower,
    batchClaimFreeEnergy,
    skinChallenge,
    batchUseItems,
    batchMergeItems,
    batchUseAndMergeItems,
  };
}

/**
 * 批量使用道具
 * @param {object} deps
 */
