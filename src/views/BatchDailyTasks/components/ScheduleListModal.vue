<template>
  <!-- Tasks List Modal -->
  <n-modal
    v-model:show="show"
    preset="card"
    title="定时任务列表"
    style="width: 90%; max-width: 800px"
  >
    <div class="tasks-list" style="max-height: 600px; overflow-y: auto">
      <div
        v-for="task in scheduledTasks"
        :key="task.id"
        class="task-item"
        style="
          margin-bottom: 16px;
          padding: 12px;
          border: 1px solid var(--border-light);
          border-radius: 8px;
        "
      >
        <div
          style="
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-bottom: 8px;
          "
        >
          <div style="font-weight: bold">{{ task.name }}</div>
          <n-switch
            :value="task.enabled"
            @update:value="emit('toggle', task, $event)"
          >
          </n-switch>
        </div>
        <div style="margin-bottom: 4px">
          <span style="color: var(--text-secondary)">运行类型：</span>
          <span>{{
            task.runType === "daily" ? "每天固定时间" : "Cron表达式"
          }}</span>
        </div>
        <div style="margin-bottom: 4px">
          <span style="color: var(--text-secondary)">运行时间：</span>
          <span>{{
            task.runType === "daily" ? task.runTime : task.cronExpression
          }}</span>
        </div>
        <div style="margin-bottom: 4px">
          <span style="color: var(--text-secondary)">下次执行：</span>
          <span
            :style="{
              fontWeight: 'bold',
              color: taskCountdowns[task.id]?.isNearExecution
                ? '#ff4d4f'
                : 'var(--primary-color)',
            }"
          >
            {{
              task.enabled
                ? taskCountdowns[task.id]?.formatted || "无匹配时间，请检查设置"
                : "已禁用"
            }}
          </span>
        </div>
        <div style="margin-bottom: 4px">
          <span style="color: var(--text-secondary)">选中账号：</span>
          <span>{{ task.selectedTokens?.length || 0 }} 个</span>
        </div>
        <div style="margin-bottom: 8px">
          <span style="color: var(--text-secondary)">选中任务：</span>
          <span>{{ task.selectedTasks?.length || 0 }} 个</span>
        </div>
        <div style="display: flex; gap: 8px">
          <n-button size="tiny" @click="emit('edit', task)"> 编辑 </n-button>
          <n-button size="tiny" type="error" @click="emit('delete', task)">
            删除
          </n-button>
          <n-button
            size="tiny"
            type="info"
            secondary
            :loading="activeScheduleId === task.id"
            :disabled="executingTaskIds.includes(task.id)"
            @click="emit('execute', task)"
          >
            {{
              activeScheduleId === task.id
                ? "执行中"
                : executingTaskIds.includes(task.id)
                  ? "排队中"
                  : "立即执行"
            }}
          </n-button>
        </div>
      </div>
      <div
        v-if="scheduledTasks.length === 0"
        style="text-align: center; padding: 24px; color: var(--text-secondary)"
      >
        暂无定时任务
      </div>
    </div>
  </n-modal>
</template>
<script setup>
defineProps({
  scheduledTasks: Array,
  taskCountdowns: Object,
  executingTaskIds: Array,
  activeScheduleId: [String, Number],
});
const emit = defineEmits(["edit", "toggle", "delete", "execute"]);
const show = defineModel("show", { type: Boolean });
</script>
