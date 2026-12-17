/**
 * 营地挑战类任务
 * 包含: batchCampChallenge, batchCampChallengePet, batchCampClaimTasks
 *
 * 每日上限（10 次攻击 / 3 次成功，通行证 15 / 5）统一走 utils/clubWarLimits.js，
 * 别再写死 10 和 3。
 */
import { buildWarBattleTeam, resolveWarLimits } from "@/utils/clubWarLimits";

/**
 * 创建营地挑战类任务执行器
 * @param {object} deps - 依赖项
 * @returns {object} 任务函数集合
 */
export function createTasksCampChallenge(deps) {
  const {
    selectedTokens,
    tokens,
    tokenStatus,
    isRunning,
    shouldStop,
    ensureConnection,
    releaseConnectionSlot,
    tokenStore,
    addLog,
    message,
    currentRunningTokenId,
    loadSettings,
  } = deps;

  /**
   * 一键营地挑战
   */
  const batchCampChallenge = async () => {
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
          message: `=== 开始营地挑战: ${token.name} ===`,
          type: "info",
        });
        await ensureConnection(tokenId);
        if (shouldStop.value) return;

        // 1. 获取我方阵容配置（参考 QuenchAnalysisCard.refreshHeroes）
        const [presetTeamResult, roleInfoResult] = await Promise.all([
          tokenStore.sendMessageWithPromise(
            tokenId,
            "presetteam_getinfo",
            {},
            5000,
          ),
          tokenStore.sendMessageWithPromise(
            tokenId,
            "role_getroleinfo",
            {},
            15000,
          ),
        ]);

        const lordWeaponId = roleInfoResult?.role?.lordWeaponId || 0;

        // 解析阵容数据：优先游戏里当前生效的阵容（useTeamId），竞技场阵容只作兜底
        const tokenSettings = loadSettings ? loadSettings(tokenId) : {};
        const {
          battleTeam,
          usedFormation: formationId,
        } = buildWarBattleTeam(
          presetTeamResult,
          tokenSettings?.arenaFormation || 1,
          roleInfoResult,
        );

        if (Object.keys(battleTeam).length === 0) {
          throw new Error("没有可用的预置阵容，请先在游戏里配好上阵阵容");
        }

        const teamSetParams = {
          lordWeaponId,
          petUId: "",
          battleTeam,
        };

        addLog({
          time: new Date().toLocaleTimeString(),
          message: `${token.name} 使用阵容${formationId}: ${Object.values(battleTeam).join(", ")}`,
          type: "info",
        });

        // 2. 获取营地信息和挑战目标
        const res = await tokenStore.sendMessageWithPromise(
          tokenId,
          "club_getinfo",
          {},
          8000,
        );

        // 检查今日挑战次数
        const now = new Date();
        const todayKey =
          String(now.getFullYear() % 100).padStart(2, "0") +
          String(now.getMonth() + 1).padStart(2, "0") +
          String(now.getDate()).padStart(2, "0");
        const siege = res?.siege || {};
        const attackMap = siege.attackMap || {};
        const todayAttack = attackMap[todayKey] || {};
        const attackCnt = todayAttack.attackCnt || 0;
        const successCnt = todayAttack.aSuccessCnt || 0;
        // 通行证 15 次 / 5 次成功（未开通 10 / 3），令牌识别不到时按未开通
        const limits = resolveWarLimits({
          clubInfo: res,
          roleInfo: roleInfoResult,
        });
        const maxAttacks = limits.maxAttack;
        const maxSuccess = limits.maxSuccess;

        if (attackCnt >= maxAttacks) {
          addLog({
            time: new Date().toLocaleTimeString(),
            message: `${token.name} 今日挑战次数已达上限(${attackCnt}/${maxAttacks})${limits.hasPrivilege ? "（通行证）" : ""}`,
            type: "warning",
          });
          tokenStatus.value[tokenId] = "completed";
          return;
        }

        if (successCnt >= maxSuccess) {
          addLog({
            time: new Date().toLocaleTimeString(),
            message: `${token.name} 今日成功次数已满(${successCnt}/${maxSuccess})，不再出刀`,
            type: "warning",
          });
          tokenStatus.value[tokenId] = "completed";
          return;
        }

        addLog({
          time: new Date().toLocaleTimeString(),
          message: `${token.name} 今日已挑战 ${attackCnt}/${maxAttacks} 次，已成功 ${successCnt}/${maxSuccess}${limits.hasPrivilege ? "（通行证）" : ""}`,
          type: "info",
        });

        const oppoMap = res?.club?.oppoMap || {};
        const opponents = Object.entries(oppoMap).sort(
          ([a], [b]) => Number(a) - Number(b),
        );

        if (opponents.length === 0) {
          addLog({
            time: new Date().toLocaleTimeString(),
            message: `${token.name} 没有可挑战的目标`,
            type: "warning",
          });
          tokenStatus.value[tokenId] = "completed";
          return;
        }

        // 3. 收集所有可挑战的防守者，随机顺序挑战
        //    出刀上限 = min(剩余攻击次数, 剩余成功次数)，成功次数用满后服务器会拒绝出刀
        const successBudget = Math.max(0, maxSuccess - successCnt);
        const remainingAttacks = Math.min(
          maxAttacks - attackCnt,
          successBudget,
        );
        let attackCount = 0;
        let successCount = 0;

        // 收集所有未击败的防守者到一个池子
        const availableTargets = [];
        for (const [oppoKey, opponent] of opponents) {
          const defenders = opponent.defenders || {};
          for (const [nodeId, defender] of Object.entries(defenders)) {
            if (!defender.defeated) {
              availableTargets.push({
                oppoKey,
                opponentName: opponent.name,
                nodeId,
                defender,
              });
            }
          }
        }

        if (availableTargets.length === 0) {
          addLog({
            time: new Date().toLocaleTimeString(),
            message: `${token.name} 所有目标均已击败或无可挑战目标`,
            type: "warning",
          });
          tokenStatus.value[tokenId] = "completed";
          return;
        }

        // 随机打乱顺序
        for (let i = availableTargets.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [availableTargets[i], availableTargets[j]] = [
            availableTargets[j],
            availableTargets[i],
          ];
        }

        for (const target of availableTargets) {
          if (shouldStop.value || attackCount >= remainingAttacks) break;
          if (successCount >= successBudget) {
            addLog({
              time: new Date().toLocaleTimeString(),
              message: `${token.name} 成功次数已用完(${successCount}/${successBudget})，停止出刀`,
              type: "info",
            });
            break;
          }

          const { opponentName, nodeId, defender } = target;

          addLog({
            time: new Date().toLocaleTimeString(),
            message: `${token.name} 挑战目标(${attackCount + 1}/${remainingAttacks}): ${opponentName} - ${defender.name} (节点${nodeId})`,
            type: "info",
          });

          try {
            // 获取目标阵容
            await tokenStore.sendMessageWithPromise(
              tokenId,
              "club_gettargetteam",
              { targetId: defender.roleId },
              5000,
            );

            // 发起挑战
            const attackRes = await tokenStore.sendMessageWithPromise(
              tokenId,
              "club_attack",
              {
                nodeId: Number(nodeId),
                targetId: defender.roleId,
                challengeCnt: defender.challengeCnt || 0,
                failCnt: defender.failCnt || 0,
                useItem: false,
                teamSetParams,
              },
              8000,
            );

            // 判断战斗结果
            const battleResult =
              attackRes?.battleData?.result?.accept?.ext?.curHP;
            const isWin = battleResult === 0;
            const rewardCount = attackRes?.reward?.length || 0;

            attackCount++;
            addLog({
              time: new Date().toLocaleTimeString(),
              message: `${token.name} ${isWin ? "胜利" : "失败"}: ${opponentName} - ${defender.name}${rewardCount > 0 ? ` (获得${rewardCount}个奖励)` : ""}`,
              type: isWin ? "success" : "error",
            });

            if (isWin) {
              successCount += 1;
              defender.defeated = true;
            }
          } catch (err) {
            addLog({
              time: new Date().toLocaleTimeString(),
              message: `${token.name} 挑战 ${defender.name} 失败: ${err.message || "未知错误"}`,
              type: "error",
            });
          }
        }

        addLog({
          time: new Date().toLocaleTimeString(),
          message: `${token.name} 营地挑战完成，共挑战 ${attackCount} 次`,
          type: "info",
        });

        tokenStatus.value[tokenId] = "completed";
      } catch (error) {
        console.error(error);
        tokenStatus.value[tokenId] = "failed";
        addLog({
          time: new Date().toLocaleTimeString(),
          message: `${token.name} 营地挑战失败: ${error.message || "未知错误"}`,
          type: "error",
        });
      } finally {
        tokenStore.closeWebSocketConnection(tokenId);
        releaseConnectionSlot();
        addLog({
          time: new Date().toLocaleTimeString(),
          message: `${token.name} 连接已关闭`,
          type: "info",
        });
      }
    });

    await Promise.all(taskPromises);
    isRunning.value = false;
    currentRunningTokenId.value = null;
    message.success("批量营地挑战结束");

    // 领取任务奖励
    await batchCampClaimTasks();
  };

  /**
   * 一键营地挑战宠物
   */
  const batchCampChallengePet = async () => {
    if (selectedTokens.value.length === 0) return;
    isRunning.value = true;
    shouldStop.value = false;

    selectedTokens.value.forEach((id) => {
      tokenStatus.value[id] = "waiting";
    });

    // 最多 5 轮：未开通通行证时下面会按 maxSuccess=3 静默跳过后面两轮
    const maxRounds = 5;
    for (let round = 1; round <= maxRounds; round++) {
      if (shouldStop.value) break;

      const taskPromises = selectedTokens.value.map(async (tokenId) => {
        if (shouldStop.value) return;
        tokenStatus.value[tokenId] = "running";
        const token = tokens.value.find((t) => t.id === tokenId);
        try {
          addLog({
            time: new Date().toLocaleTimeString(),
            message: `=== 营地挑战宠物 ${token.name} (第${round}/${maxRounds}轮) ===`,
            type: "info",
          });
          await ensureConnection(tokenId);
          if (shouldStop.value) return;

          // 获取我方阵容配置
          const [presetTeamResult, roleInfoResult] = await Promise.all([
            tokenStore.sendMessageWithPromise(
              tokenId,
              "presetteam_getinfo",
              {},
              5000,
            ),
            tokenStore.sendMessageWithPromise(
              tokenId,
              "role_getroleinfo",
              {},
              15000,
            ),
          ]);

          const lordWeaponId = roleInfoResult?.role?.lordWeaponId || 0;

          // 解析阵容数据：优先游戏里当前生效的阵容（useTeamId）
          const tokenSettings = loadSettings ? loadSettings(tokenId) : {};
          const {
            battleTeam,
            usedFormation: formationId,
          } = buildWarBattleTeam(
            presetTeamResult,
            tokenSettings?.arenaFormation || 1,
            roleInfoResult,
          );

          if (Object.keys(battleTeam).length === 0) {
            throw new Error("没有可用的预置阵容，请先在游戏里配好上阵阵容");
          }

          const teamSetParams = {
            lordWeaponId,
            petUId: "",
            battleTeam,
          };

          addLog({
            time: new Date().toLocaleTimeString(),
            message: `${token.name} 使用阵容${formationId}: ${Object.values(battleTeam).join(", ")}`,
            type: "info",
          });

          // 宠物是「保底位」：先看今日剩余次数，成功次数用完就不再打，
          // 上限按通行证动态取（3 或 5），别写死 3 轮
          const petClubRes = await tokenStore
            .sendMessageWithPromise(tokenId, "club_getinfo", {}, 8000)
            .catch(() => null);
          const petLimits = resolveWarLimits({
            clubInfo: petClubRes,
            roleInfo: roleInfoResult,
          });
          const petNow = new Date();
          const petTodayKey =
            String(petNow.getFullYear() % 100).padStart(2, "0") +
            String(petNow.getMonth() + 1).padStart(2, "0") +
            String(petNow.getDate()).padStart(2, "0");
          const petToday =
            (petClubRes?.siege?.attackMap || {})[petTodayKey] || {};
          const petAttackCnt = Number(petToday.attackCnt || 0);
          const petSuccessCnt = Number(petToday.aSuccessCnt || 0);

          if (round > petLimits.maxSuccess) {
            // 未开通通行证时只打 3 次，第 4、5 轮直接跳过，不刷日志
            tokenStatus.value[tokenId] = "completed";
            return;
          }
          if (petSuccessCnt >= petLimits.maxSuccess) {
            addLog({
              time: new Date().toLocaleTimeString(),
              message: `${token.name} 今日成功次数已满(${petSuccessCnt}/${petLimits.maxSuccess})，跳过宠物保底`,
              type: "warning",
            });
            tokenStatus.value[tokenId] = "completed";
            return;
          }
          if (petAttackCnt >= petLimits.maxAttack) {
            addLog({
              time: new Date().toLocaleTimeString(),
              message: `${token.name} 今日挑战次数已满(${petAttackCnt}/${petLimits.maxAttack})，跳过宠物保底`,
              type: "warning",
            });
            tokenStatus.value[tokenId] = "completed";
            return;
          }

          // 挑战宠物
          const attackRes = await tokenStore.sendMessageWithPromise(
            tokenId,
            "club_attackmonster",
            {
              useItem: false,
              teamSetParams,
            },
            8000,
          );

          const battleResult =
            attackRes?.battleData?.result?.accept?.ext?.curHP;
          const isWin = battleResult === 0;
          const rewardCount = attackRes?.reward?.length || 0;

          addLog({
            time: new Date().toLocaleTimeString(),
            message: `${token.name} 挑战宠物${isWin ? "胜利" : "失败"}${rewardCount > 0 ? ` (获得${rewardCount}个奖励)` : ""}`,
            type: isWin ? "success" : "error",
          });

          tokenStatus.value[tokenId] = "completed";
        } catch (error) {
          console.error(error);
          tokenStatus.value[tokenId] = "failed";
          addLog({
            time: new Date().toLocaleTimeString(),
            message: `${token.name} 营地挑战宠物失败: ${error.message || "未知错误"}`,
            type: "error",
          });
        } finally {
          tokenStore.closeWebSocketConnection(tokenId);
          releaseConnectionSlot();
          addLog({
            time: new Date().toLocaleTimeString(),
            message: `${token.name} 连接已关闭`,
            type: "info",
          });
        }
      });

      await Promise.all(taskPromises);
    }

    isRunning.value = false;
    currentRunningTokenId.value = null;
    message.success("批量营地挑战宠物结束");

    // 领取任务奖励
    await batchCampClaimTasks();
  };

  /**
   * 领取营地挑战任务奖励
   * 通过 role_getroleinfo 获取 siege.taskProgress 和 siege.taskClaimedMap
   * taskProgress: 1/2/3 是3个区域(值为1可领取), 4是挑战3次(值>=3可领取)
   * taskClaimedMap 中已有的 key 表示已领取
   */
  const batchCampClaimTasks = async () => {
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
          message: `=== 开始领取营地任务奖励: ${token.name} ===`,
          type: "info",
        });
        await ensureConnection(tokenId);
        if (shouldStop.value) return;

        await tokenStore.sendMessageWithPromise(
          tokenId,
          "club_getinfo",
          {},
          15000,
        );

        let claimedCount = 0;
        for (const confId of [1, 2, 3, 4]) {
          if (shouldStop.value) break;
          try {
            await tokenStore.sendMessageWithPromise(
              tokenId,
              "club_taskclaim",
              { confId },
              5000,
            );
            claimedCount++;
            addLog({
              time: new Date().toLocaleTimeString(),
              message: `${token.name} 成功领取任务 ${confId} 奖励`,
              type: "success",
            });
          } catch (err) {
            addLog({
              time: new Date().toLocaleTimeString(),
              message: `${token.name} 领取任务 ${confId} 失败: ${err.message || "未知错误"}`,
              type: "error",
            });
          }
        }

        addLog({
          time: new Date().toLocaleTimeString(),
          message: `${token.name} 营地任务奖励领取完成，共领取 ${claimedCount} 个`,
          type: "info",
        });

        tokenStatus.value[tokenId] = "completed";
      } catch (error) {
        console.error(error);
        tokenStatus.value[tokenId] = "failed";
        addLog({
          time: new Date().toLocaleTimeString(),
          message: `${token.name} 领取营地任务奖励失败: ${error.message || "未知错误"}`,
          type: "error",
        });
      } finally {
        tokenStore.closeWebSocketConnection(tokenId);
        releaseConnectionSlot();
        addLog({
          time: new Date().toLocaleTimeString(),
          message: `${token.name} 连接已关闭`,
          type: "info",
        });
      }
    });

    await Promise.all(taskPromises);
    isRunning.value = false;
    currentRunningTokenId.value = null;
    message.success("批量领取营地任务奖励结束");
  };

  return {
    batchCampChallenge,
    batchCampChallengePet,
    batchCampClaimTasks,
  };
}
