/**
 * 批量日常任务常量配置
 */

// 宝箱类型选项
export const boxTypeOptions = [
  { label: "木质宝箱", value: 2001 },
  { label: "青铜宝箱", value: 2002 },
  { label: "黄金宝箱", value: 2003 },
  { label: "铂金宝箱", value: 2004 },
];

// 鱼竿类型选项
export const fishTypeOptions = [
  { label: "普通鱼竿", value: 1 },
  { label: "黄金鱼竿", value: 2 },
];

// 阵容选项
export const formationOptions = [1, 2, 3, 4, 5, 6].map((v) => ({
  label: `阵容${v}`,
  value: v,
}));

// BOSS次数选项
export const bossTimesOptions = [0, 1, 2, 3, 4].map((v) => ({
  label: `${v}次`,
  value: v,
}));

const towerCombo = "batchUseAndMergeItems";
const towerSteps = ["batchClaimFreeEnergy", "batchUseItems", "batchMergeItems"];

// 全选和导入时优先保留组合任务。手动切换时，以刚勾选的选项为准。
export function normalizeTowerTasks(names, previous = []) {
  const selected = new Set(names);
  if (selected.has(towerCombo)) {
    if (
      previous.includes(towerCombo) &&
      towerSteps.some((step) => selected.has(step))
    ) {
      selected.delete(towerCombo);
    } else {
      for (const step of towerSteps) selected.delete(step);
    }
  }
  return [...selected];
}

// 旧配置可能同时包含已下线的宝库任务和仍可执行的任务。
export function migrateScheduledTasks(tasks) {
  if (!Array.isArray(tasks)) return [];
  return tasks
    .filter((task) => Array.isArray(task?.selectedTasks))
    .map((task) => {
      const selectedTasks = normalizeTowerTasks(
        task.selectedTasks.filter(
          (id) => id !== "batchbaoku13" && id !== "batchbaoku45",
        ),
      );
      return {
        ...task,
        selectedTasks,
        enabled: selectedTasks.length > 0 && task.enabled,
      };
    });
}

// 可用的定时任务列表
export const availableTasks = [
  { label: "日常任务", value: "startBatch", group: "daily" },
  { label: "领取挂机", value: "claimHangUpRewards", group: "daily" },
  { label: "一键加钟", value: "batchAddHangUpTime", group: "daily" },
  { label: "重置罐子", value: "resetBottles", group: "daily" },
  { label: "一键领取罐子", value: "batchlingguanzi", group: "daily" },
  { label: "一键爬塔", value: "climbTower", group: "dungeon" },
  { label: "一键爬怪异塔", value: "climbWeirdTower", group: "weirdTower" },
  { label: "一键答题", value: "batchStudy", group: "daily" },
  { label: "批量开箱", value: "batchOpenBox", group: "resource" },
  { label: "按积分开箱", value: "batchOpenBoxByPoints", group: "resource" },
  {
    label: "领取宝箱积分",
    value: "batchClaimBoxPointReward",
    group: "resource",
  },
  { label: "批量钓鱼", value: "batchFish", group: "resource" },
  { label: "批量招募", value: "batchRecruit", group: "resource" },
  { label: "一键使用兑换码", value: "batchRedeemCodes", group: "resource" },
  { label: "一键梦境", value: "batchmengjing", group: "dungeon" },
  { label: "一键俱乐部签到", value: "batchclubsign", group: "daily" },
  { label: "营地挑战", value: "batchCampChallenge", group: "daily" },
  { label: "营地挑战宠物", value: "batchCampChallengePet", group: "daily" },
  { label: "领取营地任务奖励", value: "batchCampClaimTasks", group: "daily" },
  { label: "批量申请俱乐部", value: "batchApplyLegion", group: "daily" },
  { label: "一键竞技场战斗3次", value: "batcharenafight", group: "daily" },
  { label: "一键钓鱼补齐", value: "batchTopUpFish", group: "monthly" },
  { label: "一键竞技场补齐", value: "batchTopUpArena", group: "monthly" },
  {
    label: "一键领取怪异塔免费道具",
    value: "batchClaimFreeEnergy",
    group: "weirdTower",
  },
  { label: "一键换皮闯关", value: "skinChallenge", group: "dungeon" },
  {
    label: "一键购买四圣碎片",
    value: "legion_storebuygoods",
    group: "resource",
  },
  {
    label: "一键配置黑市采购清单",
    value: "store_syncpurchaseconfig",
    group: "daily",
  },
  { label: "一键黑市采购", value: "store_purchase", group: "daily" },
  {
    label: "免费领取珍宝阁",
    value: "collection_claimfreereward",
    group: "daily",
  },
  { label: "批量领取功法残卷", value: "batchLegacyClaim", group: "legacy" },
  {
    label: "批量赠送功法残卷",
    value: "batchLegacyGiftSendEnhanced",
    group: "legacy",
  },
  { label: "一键使用怪异塔道具", value: "batchUseItems", group: "weirdTower" },
  { label: "一键怪异塔合成", value: "batchMergeItems", group: "weirdTower" },
  {
    label: "一键怪异塔领取+使用+合成",
    value: "batchUseAndMergeItems",
    group: "weirdTower",
  },
  {
    label: "一键领取蟠桃园任务",
    value: "batchClaimPeachTasks",
    group: "dungeon",
  },
  { label: "一键扫荡灯神", value: "batchGenieSweep", group: "daily" },
  { label: "一键购买梦境商品", value: "batchBuyDreamItems", group: "dungeon" },
  { label: "一键玄武赐福", value: "batchXuanwuBlessing", group: "daily" },
];

// 月度任务目标
export const FISH_TARGET = 320;
export const ARENA_TARGET = 240;

// 默认设置
export const defaultSettings = {
  arenaFormation: 1,
  towerFormation: 1,
  bossFormation: 1,
  bossTimes: 2,
  claimBottle: true,
  payRecruit: true,
  openBox: true,
  arenaEnable: true,
  claimHangUp: true,
  claimEmail: true,
  blackMarketPurchase: true,
};

// 默认批量设置
export const defaultBatchSettings = {
  boxCount: 100,
  fishCount: 100,
  recruitCount: 100,
  defaultBoxType: 2001,
  defaultFishType: 1,
  receiverId: "",
  password: "",
  tokenListColumns: 2,
  commandDelay: 500,
  taskDelay: 500,
  maxActive: 2,
  connectionTimeout: 10000,
  reconnectDelay: 1000,
  maxLogEntries: 1000,
  cdkCodes: "",
  cdkPlatformType: "h5",
};

// 默认任务表单
export const defaultTaskForm = {
  name: "",
  runType: "daily",
  runTime: undefined,
  cronExpression: "",
  selectedTokens: [],
  selectedTasks: [],
  legionApplyTargetId: null,
  enabled: true,
};

// 默认助手设置
export const defaultHelperSettings = {
  boxType: 2001,
  fishType: 1,
  count: 100,
};
