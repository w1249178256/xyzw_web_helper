import { defaultTaskForm, normalizeTowerTasks } from "./constants.js";
import { normalizeDailyTime, validateCronExpression } from "./cronUtils.js";

export function createScheduleDraft(task) {
  return {
    ...defaultTaskForm,
    ...task,
    runTime: normalizeDailyTime(task?.runTime),
    selectedTokens: Array.isArray(task?.selectedTokens)
      ? [...new Set(task.selectedTokens)]
      : [],
    selectedTasks: normalizeTowerTasks(task?.selectedTasks ?? []),
  };
}

export function validateScheduleDraft(draft) {
  if (!draft.name?.trim()) return "请输入任务名称";
  if (draft.runType === "daily" && !normalizeDailyTime(draft.runTime))
    return "请选择运行时间";
  if (draft.runType === "cron") {
    const validation = validateCronExpression(draft.cronExpression);
    if (!validation.valid) return validation.message;
  }
  if (!draft.selectedTokens.length) return "请选择至少一个账号";
  if (!draft.selectedTasks.length) return "请选择至少一个任务";
  if (
    draft.selectedTasks.includes("batchApplyLegion") &&
    !Number(draft.legionApplyTargetId)
  )
    return "请为批量申请俱乐部任务填写目标俱乐部ID";
}

export function buildSchedule(draft) {
  const { connectedTokens: _runtime, ...saved } = draft;
  return {
    ...saved,
    id: draft.id ?? `task_${Date.now()}`,
    name: draft.name.trim(),
    runTime:
      draft.runType === "daily" ? normalizeDailyTime(draft.runTime) : null,
    cronExpression: draft.runType === "cron" ? draft.cronExpression.trim() : "",
    selectedTokens: [...draft.selectedTokens],
    selectedTasks: normalizeTowerTasks(draft.selectedTasks),
    legionApplyTargetId: Number(draft.legionApplyTargetId || 0) || null,
  };
}

// 记录分组选择之前的手动勾选。取消一个组时保留其他组和手动勾选的账号。
export function createGroupSelection(initialIds, getMembers) {
  let manual = new Set(initialIds);
  let groups = [];
  const members = () => new Set(groups.flatMap(getMembers));
  const refresh = () => ({
    groups,
    ids: [...new Set([...manual, ...members()])],
  });
  function toggle(groupId) {
    groups = groups.includes(groupId)
      ? groups.filter((id) => id !== groupId)
      : [...groups, groupId];
    return refresh();
  }
  function select(ids, reset = false) {
    groups = reset
      ? []
      : groups.filter((group) =>
          getMembers(group).every((id) => ids.includes(id)),
        );
    const fromGroups = members();
    manual = new Set(ids.filter((id) => manual.has(id) || !fromGroups.has(id)));
    return { groups, ids };
  }
  return { select, toggle, refresh };
}
