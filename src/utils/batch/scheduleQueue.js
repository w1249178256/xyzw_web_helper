import { availableTasks, normalizeTowerTasks } from "./constants.js";
import { matchesCronExpression, normalizeDailyTime } from "./cronUtils.js";

const labels = new Map(
  availableTasks.map(({ value, label }) => [value, label]),
);
const scheduledFlag = new Set([
  "batchOpenBox",
  "batchOpenBoxByPoints",
  "batchFish",
  "batchRecruit",
  "batchLegacyGiftSendEnhanced",
]);

export function matchesSchedule(task, now) {
  if (task.runType === "cron")
    return matchesCronExpression(task.cronExpression, now);
  const time = normalizeDailyTime(task.runTime);
  return (
    task.runType === "daily" &&
    time !== null &&
    Number(time.slice(0, 2)) === now.getHours() &&
    Number(time.slice(3)) === now.getMinutes()
  );
}

// 配置只保存用户选择，运行时账号和回调仅属于本次调度。
export function prepareSchedule(task, tokens, resolve) {
  const ids = [
    ...new Set(Array.isArray(task.selectedTokens) ? task.selectedTokens : []),
  ];
  const existing = new Set(tokens.map((token) => token.id));
  const accounts = ids.filter((id) => existing.has(id));
  const missing = ids.filter((id) => !existing.has(id));
  if (!accounts.length) throw new Error("没有可用的账号");
  const steps = normalizeTowerTasks(task.selectedTasks).map((name) => {
    const run = resolve(name);
    if (typeof run !== "function")
      throw new TypeError(`任务函数不存在: ${name}`);
    if (name === "batchApplyLegion" && !Number(task.legionApplyTargetId))
      throw new Error("缺少目标俱乐部ID");
    const args = scheduledFlag.has(name)
      ? [true]
      : name === "batchApplyLegion"
        ? [task.legionApplyTargetId]
        : [];
    return { name, label: labels.get(name) || name, run: () => run(...args) };
  });
  if (!steps.length) throw new Error("没有可执行的任务");
  return { accounts, missing, steps };
}

// 批量任务共用运行状态和账号引用。按任务串行调度，单个任务内部继续管理账号并发。
export function createScheduleQueue({
  storage,
  getTasks,
  isBusy,
  execute,
  onChange,
  onError,
}) {
  const pending = [];
  const queuedThisMinute = new Set();
  let lastMinute;
  let active = null;
  let disposed = false;
  const notify = () =>
    onChange(
      [...(active ? [active.id] : []), ...pending.map((entry) => entry.id)],
      active?.id ?? null,
    );
  const contains = (id) =>
    active?.id === id || pending.some((entry) => entry.id === id);
  const key = (id) => `lastTaskExecution_${id}`;

  function cancel() {
    pending.length = 0;
    notify();
  }

  async function drain() {
    while (pending.length) {
      if (disposed || active || isBusy()) return;
      const entry = pending.shift();
      const task = getTasks().find((item) => item.id === entry.id);
      // 排队时可能已删除、禁用或重新编辑，不能让旧触发执行新选择。
      if (entry.task !== task || (!entry.manual && !task.enabled)) {
        notify();
        continue;
      }
      active = entry;
      notify();
      try {
        if (!entry.manual) {
          if (storage.getItem(key(task.id)) === entry.minute) continue;
          storage.setItem(key(task.id), entry.minute);
        }
        await execute(task, entry.manual, () => disposed);
      } catch (error) {
        onError(task, error, entry.manual);
      } finally {
        active = null;
        notify();
      }
    }
  }

  function tick(now) {
    if (disposed) return;
    const minute = [
      now.getFullYear(),
      now.getMonth() + 1,
      now.getDate(),
      now.getHours(),
      now.getMinutes(),
    ].join("_");
    if (minute !== lastMinute) {
      queuedThisMinute.clear();
      lastMinute = minute;
    }
    for (const task of getTasks()) {
      if (
        !task.enabled ||
        queuedThisMinute.has(task.id) ||
        contains(task.id) ||
        !matchesSchedule(task, now)
      )
        continue;
      queuedThisMinute.add(task.id);
      pending.push({ task, id: task.id, minute, manual: false });
    }
    if (pending.length) notify();
    return drain();
  }

  function manual(task) {
    if (disposed || contains(task.id)) return;
    pending.push({ task, id: task.id, manual: true });
    notify();
    return drain();
  }

  function dispose() {
    disposed = true;
    cancel();
  }

  return { tick, manual, drain, cancel, dispose };
}
