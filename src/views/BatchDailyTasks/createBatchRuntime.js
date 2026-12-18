import { computed, nextTick, onScopeDispose, reactive, ref, watch } from "vue";
import { $emit } from "@/stores/events/index.ts";
import {
  calculateMonthProgress,
  createLogManager,
  createTasksApex,
  createTasksArena,
  createTasksBottle,
  createTasksCampChallenge,
  createTasksDungeon,
  createTasksFootball,
  createTasksHangUp,
  createTasksItem,
  createTasksLegacy,
  createTasksStore,
  createTasksTower,
  createTasksXuanwuBlessing,
  defaultBatchSettings,
  defaultHelperSettings,
  defaultSettings,
  getTodayStartSec,
  isTodayAvailable,
  pickArenaTargetId,
} from "@/utils/batch";
import {
  defaultBlackMarketPurchaseList,
  normalizeBlackMarketPurchaseList,
} from "@/utils/batch/blackMarketConfig";
import { createScheduledTaskResolver } from "@/utils/batch/scheduleQueue.js";
import { createEventTasks } from "@/utils/batch/tasksEvents";
import { DailyTaskRunner } from "@/utils/dailyTaskRunner";
import { goldItemsConfig } from "@/utils/dreamConstants";
import { DEFAULT_WEIRD_TOWER_MAX_CLIMB } from "@/utils/towerClimbLimit.js";
import { useBatchSchedules } from "./useBatchSchedules.js";
export const createDefaultBlackMarketPurchaseList = () =>
  defaultBlackMarketPurchaseList.map((item) => ({ ...item }));
export const loadSettings = (tokenId) => {
  try {
    const raw = localStorage.getItem(`daily-settings:${tokenId}`);
    return raw
      ? { ...defaultSettings, ...JSON.parse(raw) }
      : { ...defaultSettings };
  } catch (error) {
    console.error("Failed to load settings:", error);
    return null;
  }
};

// One runtime per app. Only the visible view supplies manual form data.
export function createBatchRuntime({
  tokenStore,
  message,
  pageActive,
  canRun,
}) {
  const tokens = computed(() => tokenStore.gameTokens);
  const warGuessNow = ref(Date.now());
  const activityTime = computed(
    () => new Date(Math.floor(warGuessNow.value / 60000) * 60000),
  );
  const ismengjingActivityOpen = computed(() => {
    const day = activityTime.value.getDay();
    return day === 0 || day === 1 || day === 3 || day === 4;
  });
  const isarenaActivityOpen = computed(() => {
    const hour = activityTime.value.getHours();
    return hour >= 6 && hour < 22;
  });
  const getCurrentActivityWeek = computed(() => {
    const now = activityTime.value;
    const start = new Date("2025-12-12T12:00:00"); // 起始时间：黑市周开始
    const weekDuration = 7 * 24 * 60 * 60 * 1000; // 一周毫秒数
    const cycleDuration = 3 * weekDuration; // 三周期毫秒数

    const elapsed = now - start;
    if (elapsed < 0) return null; // 活动开始前

    const cyclePosition = elapsed % cycleDuration;

    if (cyclePosition < weekDuration) {
      return "黑市周";
    } else if (cyclePosition < 2 * weekDuration) {
      return "招募周";
    } else {
      return "宝箱周";
    }
  });

  const isWeirdTowerActivityOpen = computed(() => {
    if (getCurrentActivityWeek.value !== "黑市周") return false;

    const now = activityTime.value;
    const day = now.getDay();
    const hour = now.getHours();
    // 如果是周五，必须在12点之后
    if (day === 5) {
      return hour >= 12;
    }
    return true;
  });
  const manualAccounts = ref([]);
  const scheduledAccounts = ref(null);
  const selectedTokens = computed(
    () => scheduledAccounts.value ?? manualAccounts.value,
  );
  const tokenStatus = ref({}); // { tokenId: 'waiting' | 'running' | 'completed' | 'failed' }
  const isRunning = ref(false);
  const scheduleActive = computed(() => scheduledAccounts.value !== null);
  const batchBusy = computed(() => isRunning.value || scheduleActive.value);
  const shouldStop = ref(false);
  const defaultDreamPurchaseList = [];
  for (const merchantId in goldItemsConfig) {
    goldItemsConfig[merchantId].forEach((index) => {
      defaultDreamPurchaseList.push(`${merchantId}-${index}`);
    });
  }
  const initialSettings = {
    dreamPurchaseList: defaultDreamPurchaseList,
    blackMarketPurchaseList: createDefaultBlackMarketPurchaseList(),
    ...defaultBatchSettings,
    targetBoxPoints: 1000,
    actionDelay: 300, // 一般操作延迟（开箱、钓鱼、招募等）
    battleDelay: 500, // 战斗延迟（竞技场等）
    refreshDelay: 1000, // 刷新延迟
    longDelay: 3000, // 长延迟（功法赠送等）
    // 页面刷新配置
    enableRefresh: false,
    refreshInterval: 360, // 分钟
  };
  const batchSettings = reactive({ ...initialSettings });

  // Load batch settings from localStorage
  const loadBatchSettings = () => {
    try {
      const saved = localStorage.getItem("batchSettings");
      Object.assign(
        batchSettings,
        initialSettings,
        saved ? JSON.parse(saved) : {},
      );
      batchSettings.cdkCodes = batchSettings.cdkCodes || "";
      batchSettings.cdkPlatformType = batchSettings.cdkPlatformType || "h5";
      batchSettings.blackMarketPurchaseList = normalizeBlackMarketPurchaseList(
        batchSettings.blackMarketPurchaseList?.length
          ? batchSettings.blackMarketPurchaseList
          : createDefaultBlackMarketPurchaseList(),
      );
    } catch (error) {
      console.error("Failed to load batch settings:", error);
    }
  };
  loadBatchSettings();
  const currentRunningTokenId = ref(null);
  const logs = ref([]);
  const logContainer = ref(null);
  const autoScrollLog = ref(true);
  const logManager = createLogManager({
    logs,
    logContainer,
    autoScrollLog,
    batchSettings,
    nextTick,
  });
  const { addLog } = logManager;
  // Token刷新等待处理函数
  const handleTokenRefreshWaiting = (data) => {
    addLog({
      time: new Date().toLocaleTimeString(),
      message: `Token刷新限流等待中，预计等待 ${data.waitSeconds} 秒（队列: ${data.queueSize}）`,
      type: "warning",
    });
  };
  $emit.on("token:refresh:waiting", handleTokenRefreshWaiting);
  onScopeDispose(() => {
    shouldStop.value = true;
    $emit.off("token:refresh:waiting", handleTokenRefreshWaiting);
  });
  const waitForConnection = async (
    tokenId,
    timeout = batchSettings.connectionTimeout,
  ) => {
    const start = Date.now();
    while (Date.now() - start < timeout) {
      const status = tokenStore.getWebSocketStatus(tokenId);
      if (status === "connected") return true;
      await new Promise((r) => setTimeout(r, 500));
    }
    return false;
  };

  // 全局连接队列控制 - 限制并发连接数
  const connectionQueue = { active: 0 };

  const waitForConnectionSlot = async () => {
    while (connectionQueue.active >= batchSettings.maxActive) {
      if (shouldStop.value) break;
      await new Promise((r) => setTimeout(r, 1000));
    }
    if (shouldStop.value) {
      const error = new Error("批量任务已停止，取消等待连接槽位");
      error.interrupted = true;
      throw error;
    }
    connectionQueue.active++;
  };

  const releaseConnectionSlot = () => {
    if (connectionQueue.active > 0) {
      connectionQueue.active--;
    }
  };

  /**
   * Establish a connection and report whether this caller owns a queue slot.
   * @param {string} tokenId Account identity.
   * @param {number} maxRetries Whether connection retry is allowed.
   * @param {Function|null} onSlotChange Optional ownership notification.
   * @returns {Promise<boolean>} True after connection initialization.
   */
  const ensureConnection = async (
    tokenId,
    maxRetries = 2,
    onSlotChange = null,
  ) => {
    const latestToken = tokens.value.find((t) => t.id === tokenId);
    if (!latestToken) {
      throw new Error(`Token not found: ${tokenId}`);
    }

    const status = tokenStore.getWebSocketStatus(tokenId);
    let connected = status === "connected";

    if (!connected) {
      // 等待连接槽位，限制并发连接数
      await waitForConnectionSlot();
      onSlotChange?.(true);

      addLog({
        time: new Date().toLocaleTimeString(),
        message: `正在连接... (队列: ${connectionQueue.active}/${batchSettings.maxActive})`,
        type: "info",
      });

      tokenStore.createWebSocketConnection(
        tokenId,
        latestToken.token,
        latestToken.wsUrl,
      );
      connected = await waitForConnection(tokenId);

      if (!connected && maxRetries > 0) {
        addLog({
          time: new Date().toLocaleTimeString(),
          message: `连接超时，尝试重连...`,
          type: "warning",
        });

        tokenStore.closeWebSocketConnection(tokenId);
        await new Promise((r) => setTimeout(r, batchSettings.reconnectDelay));

        addLog({
          time: new Date().toLocaleTimeString(),
          message: `正在重连...`,
          type: "info",
        });

        const refreshedToken = tokens.value.find((t) => t.id === tokenId);
        tokenStore.createWebSocketConnection(
          tokenId,
          refreshedToken.token,
          refreshedToken.wsUrl,
        );

        connected = await waitForConnection(tokenId);
      }

      if (!connected) {
        // 连接失败，释放槽位
        try {
          tokenStore.closeWebSocketConnection(tokenId);
        } finally {
          releaseConnectionSlot();
          onSlotChange?.(false);
        }
        throw new Error("连接失败 (重试后仍超时)");
      }
    }

    // 连接成功，槽位保持占用，直到任务完成后手动释放

    // Initialize Game Data (Critical for Battle Version and Session)
    try {
      // Fetch Role Info first (Standard flow)
      await tokenStore.sendMessageWithPromise(
        tokenId,
        "role_getroleinfo",
        {},
        5000,
      );

      // Fetch Battle Version
      const res = await tokenStore.sendMessageWithPromise(
        tokenId,
        "fight_startlevel",
        {},
        5000,
      );
      if (res?.battleData?.version) {
        tokenStore.setBattleVersion(res.battleData.version);
      }
    } catch (e) {
      addLog({
        time: new Date().toLocaleTimeString(),
        message: `初始化数据失败: ${e.message}`,
        type: "warning",
      });
    }

    return true;
  };

  function makeActions({
    currentSettings = reactive({ ...defaultSettings }),
    helperSettings = reactive({ ...defaultHelperSettings }),
    weirdTowerMaxClimb = ref(DEFAULT_WEIRD_TOWER_MAX_CLIMB),
    recipientIdInput = ref(""),
    recipientInfo = ref(null),
    securityPassword = ref(""),
    giftQuantity = ref(10),
  } = {}) {
    const deps = {
      selectedTokens,
      tokens,
      tokenStatus,
      isRunning,
      shouldStop,
      ensureConnection,
      waitForConnectionSlot,
      releaseConnectionSlot,
      connectionQueue,
      batchSettings,
      tokenStore,
      addLog,
      message,
      currentRunningTokenId,
      // 延迟配置
      delayConfig: {
        get command() {
          return batchSettings.commandDelay;
        },
        get task() {
          return batchSettings.taskDelay;
        },
        get action() {
          return batchSettings.actionDelay;
        },
        get battle() {
          return batchSettings.battleDelay;
        },
        get refresh() {
          return batchSettings.refreshDelay;
        },
        get long() {
          return batchSettings.longDelay;
        },
      },
      // 其他特定依赖
      logs,
      logContainer,
      autoScrollLog,
      nextTick,
      // 设置相关
      currentSettings,
      helperSettings,
      weirdTowerMaxClimb,
      // 功法赠送相关
      recipientIdInput,
      recipientInfo,
      securityPassword,
      giftQuantity,
      // 竞技场相关辅助函数
      pickArenaTargetId,
      getTodayStartSec,
      isTodayAvailable,
      calculateMonthProgress,
      // 配置加载函数
      loadSettings,
    };
    return {
      ...createTasksHangUp(deps),
      ...createTasksBottle(deps),
      ...createTasksTower(deps),
      ...createTasksItem(deps),
      ...createTasksDungeon(deps),
      ...createTasksArena(deps),
      ...createTasksStore(deps),
      ...createTasksLegacy(deps),
      ...createTasksFootball(deps),
      ...createTasksApex(deps),
      ...createEventTasks(deps),
      ...createTasksCampChallenge(deps),
      ...createTasksXuanwuBlessing(deps),
    };
  }
  const startBatch = async () => {
    if (isRunning.value || selectedTokens.value.length === 0) return;

    isRunning.value = true;
    shouldStop.value = false;

    // Reset status
    selectedTokens.value.forEach((id) => {
      tokenStatus.value[id] = "waiting";
    });

    // 并行执行任务，但通过connectionQueue限制并发连接数
    const taskPromises = selectedTokens.value.map(async (tokenId) => {
      if (shouldStop.value) return;

      tokenStatus.value[tokenId] = "running";

      const token = tokens.value.find((t) => t.id === tokenId);
      if (!token) {
        tokenStatus.value[tokenId] = "failed";
        addLog({
          time: new Date().toLocaleTimeString(),
          message: "账号已移除，跳过执行",
          type: "error",
        });
        return;
      }
      let ownsSlot = false;
      try {
        addLog({
          time: new Date().toLocaleTimeString(),
          message: `=== 开始执行: ${token.name} ===`,
          type: "info",
        });
        await ensureConnection(tokenId, 2, (owned) => {
          ownsSlot = owned;
        });
        const runner = new DailyTaskRunner(tokenStore, {
          commandDelay: batchSettings.commandDelay,
          taskDelay: batchSettings.taskDelay,
        });
        const result = await runner.run(tokenId, {
          shouldStop: () => shouldStop.value,
          onLog: (log) =>
            addLog({ ...log, message: `${token.name}: ${log.message}` }),
          onProgress: (progress) =>
            addLog({
              time: new Date().toLocaleTimeString(),
              message: `${token.name}: 服务器每日任务完成并领奖 ${progress}%`,
              type: "info",
            }),
        });
        tokenStatus.value[tokenId] = result.incomplete
          ? "pending"
          : "completed";
        addLog({
          time: new Date().toLocaleTimeString(),
          message: result.incomplete
            ? `=== ${token.name} 本轮结束，${result.incomplete} 个步骤待继续 ===`
            : `=== ${token.name} 执行完成 ===`,
          type: result.incomplete ? "warning" : "success",
        });
      } catch (error) {
        tokenStatus.value[tokenId] = error.interrupted ? "stopped" : "failed";
        addLog({
          time: new Date().toLocaleTimeString(),
          message: `${token.name}: ${error.message}`,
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
          message: `${token.name} 连接清理结束  (队列: ${connectionQueue.active}/${batchSettings.maxActive})`,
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
    if (shouldStop.value)
      message.info("批量任务已停止，再次开始将按服务器任务列表补差");
    else if (
      selectedTokens.value.some((id) =>
        ["failed", "pending", "stopped"].includes(tokenStatus.value[id]),
      )
    )
      message.warning("本轮结束，仍有未完成任务，可再次开始继续");
    else message.success("批量任务执行结束");
  };

  function getClosedActivity(name) {
    if (
      ["batchmengjing", "batchBuyDreamItems"].includes(name) &&
      !ismengjingActivityOpen.value
    )
      return "梦境";
    if (
      ["batchTopUpArena", "batcharenafight"].includes(name) &&
      !isarenaActivityOpen.value
    )
      return "竞技场";
    if (
      [
        "climbWeirdTower",
        "batchUseItems",
        "batchMergeItems",
        "batchUseAndMergeItems",
        "batchClaimFreeEnergy",
      ].includes(name) &&
      !isWeirdTowerActivityOpen.value
    )
      return "怪异塔";
  }
  const schedules = useBatchSchedules({
    pageActive,
    canRun,
    tokens,
    scheduledAccounts,
    tokenStatus,
    isRunning,
    shouldStop,
    resolve: createScheduledTaskResolver({ ...makeActions(), startBatch }),
    getClosedActivity,
    batchSettings,
    message,
    addLog,
    now: warGuessNow,
  });
  const stopBatch = () => {
    schedules.cancelPending();
    shouldStop.value = true;
    addLog({
      time: new Date().toLocaleTimeString(),
      message: "正在停止...",
      type: "warning",
    });
  };
  watch(
    () => tokens.value.map((t) => t.id),
    (ids) => {
      const valid = new Set(ids);
      manualAccounts.value = manualAccounts.value.filter((id) => valid.has(id));
      if (!ids.length) {
        shouldStop.value = true;
        schedules.cancelPending();
        logs.value = [];
        tokenStatus.value = {};
      }
    },
  );
  return {
    tokens,
    warGuessNow,
    ismengjingActivityOpen,
    isarenaActivityOpen,
    isWeirdTowerActivityOpen,
    manualAccounts,
    scheduleActive,
    selectedTokens,
    tokenStatus,
    batchBusy,
    currentRunningTokenId,
    logs,
    logContainer,
    autoScrollLog,
    logManager,
    addLog,
    batchSettings,
    loadBatchSettings,
    ensureConnection,
    startBatch,
    stopBatch,
    makeActions,
    schedules,
  };
}
