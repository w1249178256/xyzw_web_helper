import { getDailyTaskStates } from "./dailyTaskState.js";

const taskNames = {
  1: "登录游戏",
  2: "分享游戏",
  3: "赠送好友金币",
  4: "招募",
  5: "领取挂机奖励",
  6: "点金",
  7: "开启宝箱",
  12: "黑市购买物品",
  13: "竞技场战斗",
  14: "收获盐罐",
};

const statusLabels = {
  pending: "未完成",
  claimable: "已完成·待领奖",
  claimed: "已领奖",
};

// 名称跟随完成条件，列表和目标次数以本次服务器配置为准。
export function presentDailyTasks(role, config) {
  const tasks = getDailyTaskStates(role, config).map((state) => ({
    ...state,
    name: taskNames[state.condition] ?? `任务 ${state.id}`,
    completed: state.status !== "pending",
    statusText: statusLabels[state.status],
  }));
  const points = role.dailyTask.dailyPoint;
  return {
    tasks,
    dailyPoint:
      Number.isFinite(points) && points >= 0 ? Math.min(points, 100) : null,
  };
}
