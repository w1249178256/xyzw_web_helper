<template>
  <!-- Task Modal -->
  <n-modal
    v-model:show="show"
    preset="card"
    :title="task ? '编辑定时任务' : '新增定时任务'"
    style="width: 90%; max-width: 600px"
  >
    <div class="settings-content">
      <div class="settings-grid">
        <div class="setting-item">
          <label class="setting-label">任务名称</label>
          <n-input v-model:value="taskForm.name" placeholder="请输入任务名称" />
        </div>
        <div class="setting-item">
          <label class="setting-label">运行类型</label>
          <n-radio-group v-model:value="taskForm.runType">
            <n-radio value="daily">每天固定时间</n-radio>
            <n-radio value="cron">Cron表达式</n-radio>
          </n-radio-group>
        </div>
        <div class="setting-item" v-if="taskForm.runType === 'daily'">
          <label class="setting-label">运行时间</label>
          <n-time-picker
            v-model:formatted-value="taskForm.runTime"
            format="HH:mm"
          />
        </div>
        <div class="setting-item" v-if="taskForm.runType === 'cron'">
          <label class="setting-label">Cron表达式</label>
          <n-input
            v-model:value="taskForm.cronExpression"
            placeholder="请输入Cron表达式"
          />

          <!-- Cron表达式解析结果 -->
          <div class="cron-parser" v-if="taskForm.cronExpression">
            <div v-if="cronValidation.valid" class="cron-validation success">
              <n-text type="success">✓ {{ cronValidation.message }}</n-text>
            </div>
            <div v-else class="cron-validation error">
              <n-text type="error">✗ {{ cronValidation.message }}</n-text>
            </div>

            <!-- 未来执行时间 -->
            <div
              v-if="cronValidation.valid && cronNextRuns.length > 0"
              class="cron-next-runs"
            >
              <h4>未来执行时间：</h4>
              <ul>
                <li v-for="(run, runIndex) in cronNextRuns" :key="runIndex">
                  {{ run }}
                </li>
              </ul>
            </div>
            <n-text v-else-if="cronValidation.valid" type="warning"
              >此表达式没有匹配的执行日期</n-text
            >
          </div>
        </div>
        <div class="setting-item">
          <div
            style="
              display: flex;
              justify-content: space-between;
              align-items: center;
              margin-bottom: 8px;
            "
          >
            <label class="setting-label">选择账号</label>
            <n-space size="small">
              <n-button size="small" @click="selectTokens(true)">
                全选
              </n-button>
              <n-button size="small" @click="selectTokens(false)">
                全不选
              </n-button>
            </n-space>
          </div>

          <!-- 分组快速选择 (仅在定时任务中显示) -->
          <div style="margin-bottom: 12px">
            <div
              style="
                display: flex;
                justify-content: space-between;
                align-items: center;
                margin-bottom: 8px;
              "
            >
              <div style="font-size: 12px; color: var(--text-secondary)">
                快速选择分组：
              </div>
              <n-button
                type="primary"
                size="tiny"
                text
                @click="emit('manageGroups')"
              >
                管理分组
              </n-button>
            </div>
            <div
              v-if="groups.length === 0"
              style="font-size: 12px; color: var(--text-secondary)"
            >
              暂无分组
            </div>
            <div style="display: flex; gap: 6px; flex-wrap: wrap">
              <n-button
                v-for="group in groups"
                :key="group.id"
                size="small"
                :type="
                  selectedGroups.includes(group.id) ? 'primary' : 'default'
                "
                @click="applySelection(selection.toggle(group.id))"
                :style="{
                  borderColor: group.color,
                }"
              >
                {{ group.name }}
              </n-button>
            </div>
          </div>

          <n-checkbox-group
            :value="taskForm.selectedTokens"
            @update:value="applySelection(selection.select($event))"
          >
            <n-grid :cols="2" :x-gap="12" :y-gap="8">
              <n-grid-item v-for="gameToken in tokens" :key="gameToken.id">
                <n-checkbox :value="gameToken.id">{{
                  gameToken.name
                }}</n-checkbox>
              </n-grid-item>
            </n-grid>
          </n-checkbox-group>
        </div>
        <div class="setting-item">
          <div
            style="
              display: flex;
              justify-content: space-between;
              align-items: center;
              margin-bottom: 8px;
            "
          >
            <label class="setting-label">选择任务</label>
            <n-space size="small">
              <n-button size="small" @click="selectTasks(true)">
                全选
              </n-button>
              <n-button size="small" @click="selectTasks(false)">
                全不选
              </n-button>
            </n-space>
          </div>

          <n-checkbox-group
            :value="taskForm.selectedTasks"
            @update:value="updateSelectedTasks"
          >
            <n-tabs
              type="line"
              animated
              size="small"
              pane-style="padding-top: 12px;"
              default-value="daily"
            >
              <n-tab-pane
                v-for="group in taskGroups"
                :key="group.name"
                :name="group.name"
                :tab="group.label"
              >
                <n-grid :cols="2" :x-gap="12" :y-gap="8">
                  <n-grid-item v-for="item in group.tasks" :key="item.value">
                    <n-checkbox :value="item.value">{{
                      item.label
                    }}</n-checkbox>
                  </n-grid-item>
                </n-grid>
              </n-tab-pane>
            </n-tabs>
          </n-checkbox-group>
        </div>
        <div
          v-if="taskForm.selectedTasks.includes('batchApplyLegion')"
          class="setting-item"
        >
          <label class="setting-label">目标俱乐部ID</label>
          <n-input-number
            v-model:value="taskForm.legionApplyTargetId"
            placeholder="请输入目标俱乐部ID"
            :min="1"
            clearable
          />
          <div style="font-size: 12px; color: var(--text-secondary)">
            定时执行“批量申请俱乐部”时会对所有选中账号申请这个俱乐部。
          </div>
        </div>
      </div>
      <div class="modal-actions" style="margin-top: 20px; text-align: right">
        <n-button @click="show = false" style="margin-right: 12px"
          >取消</n-button
        >
        <n-button type="primary" @click="saveTask">保存</n-button>
      </div>
    </div>
  </n-modal>
</template>
<script setup>
import { useMessage } from "naive-ui";
import { computed, ref, watch } from "vue";
import {
  availableTasks,
  normalizeTowerTasks,
} from "@/utils/batch/constants.js";
import {
  calculateNextRuns,
  validateCronExpression,
} from "@/utils/batch/cronUtils.js";
import {
  buildSchedule,
  createGroupSelection,
  createScheduleDraft,
  validateScheduleDraft,
} from "@/utils/batch/scheduleDraft.js";

const props = defineProps({
  task: Object,
  tokens: Array,
  groups: Array,
  getMembers: Function,
});
const emit = defineEmits(["manageGroups", "save"]);
const show = defineModel("show", { type: Boolean });
const message = useMessage();
const taskForm = ref(createScheduleDraft());
const selectedGroups = ref([]);
let selection;
watch(
  show,
  (visible) => {
    if (!visible) return;
    taskForm.value = createScheduleDraft(props.task);
    selection = createGroupSelection(
      taskForm.value.selectedTokens,
      props.getMembers,
    );
    selectedGroups.value = [];
  },
  { immediate: true },
);
const cronValidation = computed(() =>
  validateCronExpression(taskForm.value.cronExpression),
);
const cronNextRuns = computed(() =>
  cronValidation.value.valid
    ? calculateNextRuns(...taskForm.value.cronExpression.trim().split(/\s+/))
    : [],
);

function applySelection({ ids, groups }) {
  taskForm.value.selectedTokens = ids;
  selectedGroups.value = groups;
}
function selectTokens(all) {
  applySelection(
    selection.select(all ? props.tokens.map((t) => t.id) : [], true),
  );
}
function updateSelectedTasks(names) {
  taskForm.value.selectedTasks = normalizeTowerTasks(
    names,
    taskForm.value.selectedTasks,
  );
}
function selectTasks(all) {
  taskForm.value.selectedTasks = all
    ? normalizeTowerTasks(availableTasks.map((t) => t.value))
    : [];
}
function saveTask() {
  const warning = validateScheduleDraft(taskForm.value);
  if (warning) return message.warning(warning);
  emit("save", buildSchedule(taskForm.value));
}

const taskGroups = [
  { name: "daily", label: "日常" },
  { name: "dungeon", label: "副本" },
  { name: "weirdTower", label: "怪异塔" },
  { name: "resource", label: "资源" },
  { name: "legacy", label: "功法" },
  { name: "monthly", label: "月度" },
].map((group) => ({
  ...group,
  tasks: availableTasks.filter((task) => task.group === group.name),
}));
const other = availableTasks.filter(
  (task) => !taskGroups.some((group) => group.name === task.group),
);
if (other.length)
  taskGroups.push({ name: "other", label: "其他", tasks: other });
</script>
<style scoped>
/* Cron Parser Styles */
.cron-parser {
  margin-top: 12px;
  padding: 12px;
  background-color: var(--bg-tertiary);
  border-radius: 8px;
}

.cron-validation {
  margin-bottom: 12px;
  padding: 8px;
  border-radius: 4px;
}

.cron-validation.success {
  background-color: rgba(24, 160, 88, 0.12);
}

.cron-validation.error {
  background-color: rgba(235, 87, 87, 0.12);
}

.cron-next-runs h4 {
  margin: 0 0 8px 0;
  font-size: 14px;
  font-weight: 600;
  color: var(--text-primary);
}

.cron-next-runs ul {
  list-style: none;
  padding: 0;
  margin: 0;
}

.cron-next-runs li {
  padding: 6px 0;
  font-size: 13px;
  color: var(--text-secondary);
  border-bottom: 1px solid var(--border-color);
}

.cron-next-runs li:last-child {
  border-bottom: none;
}

.settings-grid {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.setting-item {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.setting-label {
  font-size: 14px;
  color: var(--text-secondary);
}
</style>
