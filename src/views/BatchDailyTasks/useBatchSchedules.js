import { computed, onScopeDispose, ref, watch } from "vue";
import { migrateScheduledTasks } from "../../utils/batch/constants.js";
import {
  calculateNextExecutionTime,
  formatTimeDifference,
} from "../../utils/batch/cronUtils.js";
import { addTaskSaveLog } from "../../utils/batch/logUtils.js";
import {
  createScheduleQueue,
  prepareSchedule,
} from "../../utils/batch/scheduleQueue.js";

function readTasks(storage, message) {
  try {
    const revision = storage.getItem("scheduledTasks") ?? null;
    const records = revision === null ? [] : JSON.parse(revision);
    const tasks = migrateScheduledTasks(records);
    if (!Array.isArray(records) || tasks.length !== records.length)
      throw new Error("定时任务数据不完整");
    return { tasks, revision };
  } catch {
    message.error("读取定时任务失败，原记录已保留，请检查本地配置");
    return { tasks: [] };
  }
}

export function useBatchSchedules({
  tokens,
  scheduledAccounts,
  tokenStatus,
  isRunning,
  shouldStop,
  resolve,
  getClosedActivity,
  batchSettings,
  message,
  addLog,
  now,
  storage = localStorage,
  pageActive = ref(true),
  canRun = ref(true),
}) {
  const saved = readTasks(storage, message);
  const scheduledTasks = ref(saved.tasks);
  const executingTaskIds = ref([]);
  const activeScheduleId = ref(null);
  const showTasksModal = ref(false);
  const showTaskModal = ref(false);
  const editingTask = ref(null);
  const log = (text, type = "info") =>
    addLog({ time: new Date().toLocaleTimeString(), message: text, type });

  function refresh() {
    const latest = readTasks(storage, message);
    if (latest.revision === saved.revision) return;
    saved.revision = latest.revision;
    // 排队记录持有任务引用。其他标签页修改无关计划时保留未变化的对象。
    const current = new Map(
      scheduledTasks.value.map((task) => [task.id, task]),
    );
    scheduledTasks.value = latest.tasks.map((task) => {
      const previous = current.get(task.id);
      return previous && JSON.stringify(previous) === JSON.stringify(task)
        ? previous
        : task;
    });
  }
  let draftRevision;
  function saveScheduledTasks(next) {
    try {
      if (saved.revision === undefined) {
        message.error("原定时任务无法读取，请修复本地配置后重新打开页面");
        return false;
      }
      if ((storage.getItem("scheduledTasks") ?? null) !== saved.revision) {
        message.error("定时任务已在其他页面修改，请刷新后重试");
        return false;
      }
      const raw = JSON.stringify(next);
      storage.setItem("scheduledTasks", raw);
      saved.revision = raw;
      scheduledTasks.value = next;
      return true;
    } catch {
      message.error("保存定时任务失败，请检查浏览器存储空间");
      return false;
    }
  }

  function openTaskModal(task = null) {
    draftRevision = saved.revision;
    editingTask.value = task;
    showTaskModal.value = true;
  }

  function saveTask(task) {
    if (draftRevision !== saved.revision)
      return message.error("定时任务已在其他页面修改，请重新打开编辑窗口");
    const next = [...scheduledTasks.value];
    if (editingTask.value) {
      const index = next.indexOf(editingTask.value);
      if (index === -1) return message.error("任务已变更，请重新打开");
      next[index] = task;
    } else next.push(task);
    if (!saveScheduledTasks(next)) return;
    addTaskSaveLog(task, !editingTask.value, addLog);
    showTaskModal.value = false;
    message.success("定时任务已保存");
  }

  function deleteTask(task) {
    if (
      !saveScheduledTasks(scheduledTasks.value.filter((t) => t.id !== task.id))
    )
      return;
    log(`定时任务 ${task.name} 已删除`);
    message.success("定时任务已删除");
  }

  function toggleTaskEnabled(task, enabled) {
    if (
      !saveScheduledTasks(
        scheduledTasks.value.map((t) =>
          t.id === task.id ? { ...t, enabled } : t,
        ),
      )
    )
      return;
    const status = enabled ? "启用" : "禁用";
    log(`定时任务 ${task.name} 已${status}`);
    message.success(`定时任务已${status}`);
  }

  async function execute(task, manual, disposed) {
    const plan = prepareSchedule(task, tokens.value, resolve);
    if (plan.missing.length)
      log(`跳过不存在的账号: ${plan.missing.join(", ")}`, "warning");
    log(`开始执行定时任务: ${task.name}，共 ${plan.accounts.length} 个账号`);
    if (manual) message.info(`开始执行任务: ${task.name}`);
    shouldStop.value = false;
    scheduledAccounts.value = plan.accounts;
    let completed = 0;
    let incomplete = false;
    try {
      for (const step of plan.steps) {
        if (shouldStop.value || disposed()) break;
        const closed = getClosedActivity(step.name);
        if (closed) {
          log(`跳过任务: ${step.label} (不在${closed}开放时间)`, "warning");
          continue;
        }
        log(`执行任务: ${step.label}`);
        await step.run();
        if (
          plan.accounts.some((id) =>
            ["failed", "pending", "stopped"].includes(tokenStatus.value[id]),
          )
        )
          incomplete = true;
        completed++;
      }
      if (disposed()) return;
      const stopped = shouldStop.value;
      const status = stopped
        ? "已停止"
        : completed === 0
          ? "没有可执行的步骤"
          : incomplete
            ? "存在未完成的账号，请查看日志"
            : "执行完成";
      const type = stopped || incomplete || !completed ? "warning" : "success";
      const result = `定时任务 ${task.name} ${status}`;
      log(result, type);
      if (manual) message[type](result);
    } finally {
      scheduledAccounts.value = null;
    }
  }

  const queue = createScheduleQueue({
    storage,
    getTasks: () => scheduledTasks.value,
    isBusy: () => isRunning.value,
    isCurrent: () =>
      canRun.value &&
      saved.revision !== undefined &&
      (storage.getItem("scheduledTasks") ?? null) === saved.revision,
    execute,
    onChange: (ids, activeId) => {
      activeScheduleId.value = activeId;
      executingTaskIds.value = ids;
    },
    onError(task, error, manual) {
      const text = `定时任务 ${task.name} 执行失败: ${error.message}`;
      log(text, "error");
      if (manual) message.error(text);
    },
  });
  watch(isRunning, (busy) => {
    if (!busy) queue.drain();
  });

  // 只在任务变更或进入下一分钟时重新查找下次执行时间。每秒只刷新显示。
  const minute = computed(() => Math.floor(now.value / 60000));
  const upcoming = computed(() => {
    const after = new Date(minute.value * 60000);
    return scheduledTasks.value
      .filter((t) => t.enabled)
      .map((task) => ({ task, at: calculateNextExecutionTime(task, after) }))
      .filter((item) => item.at)
      .sort((a, b) => a.at - b.at);
  });
  const taskCountdowns = computed(() =>
    Object.fromEntries(
      upcoming.value.map(({ task, at }) => {
        const remaining = Math.max(0, at - now.value);
        return [
          task.id,
          {
            formatted: formatTimeDifference(remaining),
            isNearExecution: remaining < 300000,
          },
        ];
      }),
    ),
  );
  const shortestCountdownTask = computed(() => upcoming.value[0]?.task);
  let pageLoadTime = Date.now();
  watch(pageActive, () => {
    pageLoadTime = Date.now();
  });
  watch(
    canRun,
    (allowed) => {
      if (!allowed) queue.cancel();
    },
    { flush: "sync" },
  );
  let checkedMinute;
  let checkedTasks;
  log("定时任务调度服务已启动");
  const timer = setInterval(() => {
    if (!canRun.value) return;
    now.value = Date.now();
    if (
      checkedMinute !== minute.value ||
      checkedTasks !== scheduledTasks.value
    ) {
      checkedMinute = minute.value;
      checkedTasks = scheduledTasks.value;
      queue.tick(new Date(now.value));
    }
    if (
      pageActive.value &&
      !showTaskModal.value &&
      batchSettings.enableRefresh &&
      batchSettings.refreshInterval > 0 &&
      now.value - pageLoadTime >= batchSettings.refreshInterval * 60000 &&
      !isRunning.value &&
      !executingTaskIds.value.length
    )
      window.location.reload();
  }, 1000);
  onScopeDispose(() => {
    clearInterval(timer);
    queue.dispose();
  });
  return {
    refresh,
    scheduledTasks,
    saveScheduledTasks,
    showTasksModal,
    showTaskModal,
    editingTask,
    openTaskModal,
    saveTask,
    deleteTask,
    toggleTaskEnabled,
    executingTaskIds,
    activeScheduleId,
    manualExecuteTask: queue.manual,
    cancelPending: queue.cancel,
    taskCountdowns,
    shortestCountdownTask,
  };
}
