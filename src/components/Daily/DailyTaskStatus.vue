<template>
  <div class="status-card daily-task">
    <div class="card-header">
      <img src="/icons/174023274867420.png" alt="" class="status-icon" />
      <div class="status-info">
        <h3>每日任务</h3>
        <p>每日积分</p>
      </div>
      <div class="header-right">
        <button
          type="button"
          aria-haspopup="dialog"
          class="status-badge"
          :class="{ completed: isFull }"
          @click="showTaskDetails = true"
        >
          任务详情
        </button>

        <button
          type="button"
          class="settings-gear"
          aria-label="任务设置"
          aria-haspopup="dialog"
          :disabled="!accountId || busy"
          @click="showSettings = true"
          title="任务设置"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.5"
          >
            <path
              d="M9.594 3.94c.09-.542.56-.94 1.11-.94h2.593c.55 0 1.02.398 1.11.94l.213 1.281c.063.374.313.686.645.87.074.04.147.083.22.127.324.196.72.257 1.075.124l1.217-.456a1.125 1.125 0 011.37.49l1.296 2.247a1.125 1.125 0 01-.26 1.431l-1.003.827c-.293.24-.438.613-.431.992a6.759 6.759 0 010 .255c-.007.378.138.75.43.99l1.005.828c.424.35.534.954.26 1.43l-1.298 2.247a1.125 1.125 0 01-1.369.491l-1.217-.456c-.355-.133-.75-.072-1.076.124a6.57 6.57 0 01-.22.128c-.331.183-.581.495-.644.869l-.213 1.28c-.09.543-.56.941-1.11.941h-2.594c-.55 0-1.02-.398-1.11-.94l-.213-1.281c-.062-.374-.312-.686-.644-.87a6.52 6.52 0 01-.22-.127c-.325-.196-.72-.257-1.076-.124l-1.217.456a1.125 1.125 0 01-1.369-.49l-1.297-2.247a1.125 1.125 0 01.26-1.431l1.004-.827c.292-.240.437-.613.43-.992a6.932 6.932 0 010-.255c.007-.378-.138-.75-.43-.99l-1.004-.828a1.125 1.125 0 01-.26-1.43l1.297-2.247a1.125 1.125 0 011.37-.491l1.216.456c.356.133.751.072 1.076-.124.072-.044.146-.087.22-.128.332-.183.582-.495.644-.869l.214-1.281z"
            />
            <path d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
          </svg>
        </button>
      </div>
    </div>

    <div class="card-content" role="status">
      <n-progress
        v-if="snapshot?.dailyPoint != null"
        type="line"
        :percentage="snapshot.dailyPoint"
        :height="8"
        :border-radius="4"
        :color="isFull ? 'var(--success-color)' : 'var(--primary-color)'"
        rail-color="var(--bg-tertiary)"
        :show-indicator="false"
      />
      <p class="info-container">{{ statusText }}</p>
    </div>

    <div class="card-actions">
      <button
        v-if="logList.length"
        type="button"
        class="refresh-button"
        aria-haspopup="dialog"
        @click="showLog = true"
      >
        执行日志
      </button>
      <button
        type="button"
        class="action-button"
        :disabled="busy || refreshing || !isConnected"
        @click="runDailyFix"
      >
        {{ busy ? "执行中…" : "一键补差" }}
      </button>
    </div>

    <!-- 任务设置模态框 -->
    <n-modal
      :key="accountId"
      v-model:show="showSettings"
      preset="card"
      title="任务设置"
      style="width: 90%; max-width: 400px"
    >
      <template #header>
        <div class="modal-header">
          <n-icon>
            <Settings />
          </n-icon>
          <span>任务设置</span>
        </div>
      </template>

      <div class="settings-content">
        <div class="settings-grid">
          <!-- 竞技场设置 -->
          <div class="setting-item">
            <label class="setting-label">竞技场阵容</label>
            <n-select
              v-model:value="settings.arenaFormation"
              :options="formationOptions"
              size="small"
            />
          </div>

          <!-- BOSS设置 -->
          <div class="setting-item">
            <label class="setting-label">BOSS阵容</label>
            <n-select
              v-model:value="settings.bossFormation"
              :options="formationOptions"
              size="small"
            />
          </div>

          <!-- BOSS次数 -->
          <div class="setting-item">
            <label class="setting-label">BOSS次数</label>
            <n-select
              v-model:value="settings.bossTimes"
              :options="bossTimesOptions"
              size="small"
            />
          </div>

          <!-- 延迟设置 -->
          <div class="setting-item">
            <label class="setting-label">命令延迟 (毫秒)</label>
            <n-input-number
              v-model:value="settings.commandDelay"
              :min="0"
              :max="5000"
              :step="100"
              size="small"
            />
          </div>

          <div class="setting-item">
            <label class="setting-label">任务延迟 (毫秒)</label>
            <n-input-number
              v-model:value="settings.taskDelay"
              :min="0"
              :max="5000"
              :step="100"
              size="small"
            />
          </div>

          <!-- 功能开关 -->
          <div class="setting-switches">
            <div class="switch-row">
              <span class="switch-label">领罐子</span>
              <n-switch v-model:value="settings.claimBottle" />
            </div>

            <div class="switch-row">
              <span class="switch-label">领挂机</span>
              <n-switch v-model:value="settings.claimHangUp" />
            </div>

            <div class="switch-row">
              <span class="switch-label">竞技场</span>
              <n-switch v-model:value="settings.arenaEnable" />
            </div>

            <div class="switch-row">
              <span class="switch-label">开宝箱</span>
              <n-switch v-model:value="settings.openBox" />
            </div>

            <div class="switch-row">
              <span class="switch-label">领取邮件奖励</span>
              <n-switch v-model:value="settings.claimEmail" />
            </div>
            <div class="switch-row">
              <span class="switch-label">黑市购买物品</span>
              <n-switch v-model:value="settings.blackMarketPurchase" />
            </div>

            <div class="switch-row">
              <span class="switch-label">付费招募</span>
              <n-switch v-model:value="settings.payRecruit" />
            </div>
          </div>
        </div>
      </div>
    </n-modal>

    <!-- 任务详情模态框 -->
    <n-modal
      v-model:show="showTaskDetails"
      preset="card"
      title="每日任务详情"
      style="width: 90%; max-width: 400px"
    >
      <template #header>
        <div class="modal-header">
          <n-icon>
            <Calendar />
          </n-icon>
          <span>每日任务详情</span>
          <button
            type="button"
            class="refresh-button"
            :disabled="busy || refreshing || !isConnected"
            @click="refreshStatus(true)"
          >
            <n-icon>
              <Refresh />
            </n-icon>
            {{ refreshing ? "刷新中…" : "刷新状态" }}
          </button>
        </div>
      </template>

      <p v-if="!snapshot" role="status">{{ statusText }}</p>
      <div v-else class="task-list">
        <div v-for="task in snapshot.tasks" :key="task.id" class="task-item">
          <div class="task-item-left">
            <n-icon
              class="task-status-icon"
              :class="{ completed: task.completed }"
            >
              <CheckmarkCircle v-if="task.completed" />
              <EllipseOutline v-else />
            </n-icon>
            <span class="task-name"
              >{{ task.name }}（{{ task.progress }}/{{ task.required }}）</span
            >
          </div>
          <n-tag :type="task.completed ? 'success' : 'default'" size="small">
            {{ task.statusText }}
          </n-tag>
        </div>
      </div>
    </n-modal>

    <!-- 执行日志模态框 -->
    <n-modal
      v-model:show="showLog"
      preset="card"
      title="任务执行日志"
      style="width: 90%; max-width: 500px"
    >
      <template #header>
        <div class="modal-header">
          <n-icon>
            <DocumentText />
          </n-icon>
          <span>任务执行日志</span>
        </div>
      </template>

      <div ref="logContainer" class="log-container">
        <div v-for="logItem in logList" :key="logItem.id" class="log-item">
          <span class="log-time">{{ logItem.time }}</span>
          <span
            class="log-message"
            :class="{
              error: logItem.type === 'error',
              success: logItem.type === 'success',
              warning: logItem.type === 'warning',
            }"
          >
            {{ logItem.message }}
          </span>
        </div>
      </div>
    </n-modal>
  </div>
</template>

<script setup>
import {
  Calendar,
  CheckmarkCircle,
  DocumentText,
  EllipseOutline,
  Refresh,
  Settings,
} from "@vicons/ionicons5";
import { useMessage } from "naive-ui";
import {
  computed,
  nextTick,
  onBeforeUnmount,
  ref,
  shallowRef,
  watch,
} from "vue";
import { useTokenStore } from "@/stores/tokenStore";
import {
  bossTimesOptions,
  defaultSettings,
  formationOptions,
} from "@/utils/batch/constants";
import { presentDailyTasks } from "@/utils/dailyTaskPresentation";
import { DailyTaskRunner } from "@/utils/dailyTaskRunner";
import { loadDailyTaskConfig } from "@/utils/dailyTaskState";

const tokenStore = useTokenStore();
const message = useMessage();
const accountId = computed(() => tokenStore.selectedToken?.id);
const isConnected = computed(() =>
  Boolean(
    accountId.value &&
    tokenStore.getWebSocketStatus(accountId.value) === "connected",
  ),
);
const showSettings = ref(false);
const showTaskDetails = ref(false);
const showLog = ref(false);
const busy = ref(false);
const refreshing = ref(false);
const snapshot = shallowRef(null);
const isFull = computed(() => snapshot.value?.dailyPoint === 100);
const statusText = computed(() => {
  if (!accountId.value) return "请先选择账号";
  if (!isConnected.value) return "未连接，暂时无法查看任务进度";
  if (refreshing.value) return "正在读取任务进度…";
  if (busy.value) return "正在执行任务，可查看执行日志";
  if (!snapshot.value) return "任务状态未知，请在任务详情中刷新";
  if (snapshot.value.dailyPoint === null) return "积分未知，可查看任务详情";
  return `今日积分 ${snapshot.value.dailyPoint} / 100`;
});

const settings = ref({});
function loadSettings(id) {
  const defaults = { ...defaultSettings, commandDelay: 500, taskDelay: 500 };
  if (!id) return defaults;
  try {
    const raw = localStorage.getItem(`daily-settings:${id}`);
    const saved = raw && JSON.parse(raw);
    if (saved && typeof saved === "object" && !Array.isArray(saved))
      return { ...defaults, ...saved };
  } catch {
    message.warning("无法读取此账号的任务设置，请核对默认设置");
  }
  return defaults;
}

// 先解绑旧账号，再加载新对象。只有用户修改字段才写入当前账号的设置。
watch(
  accountId,
  (id, _, onCleanup) => {
    showSettings.value = false;
    settings.value = loadSettings(id);
    if (!id) return;
    const stop = watch(
      settings.value,
      (value) => {
        try {
          localStorage.setItem(`daily-settings:${id}`, JSON.stringify(value));
        } catch {
          message.error("此账号的任务设置保存失败");
        }
      },
      { flush: "sync" },
    );
    onCleanup(stop);
  },
  { immediate: true, flush: "sync" },
);

const logList = ref([]);
const logContainer = ref(null);
let logId = 0;
function log(context, text, type = "info") {
  if (context !== session) return;
  logList.value.push({
    id: ++logId,
    time: new Date().toLocaleTimeString(),
    message: text,
    type,
  });
  if (logList.value.length > 500) logList.value.shift();
  nextTick(() => {
    const el = logContainer.value;
    if (context === session && el) el.scrollTop = el.scrollHeight;
  });
}

// 全局角色缓存可能由其他账号更新。只使用本次连接发起的读取或执行结果。
let session = null;
async function refreshStatus(manual = false) {
  const current = session;
  if (!current || busy.value || refreshing.value) return;
  refreshing.value = true;
  snapshot.value = null;
  try {
    const response = await tokenStore.sendGetRoleInfo(current.id);
    if (session !== current) return;
    const config = await loadDailyTaskConfig(tokenStore, current.id);
    if (session !== current) return;
    snapshot.value = presentDailyTasks(response?.role, config);
    if (manual) message.success("任务状态已刷新");
  } catch (error) {
    if (manual && session === current)
      message.error(`刷新失败，${error.message}`);
  } finally {
    if (session === current) refreshing.value = false;
  }
}

async function runDailyFix() {
  const current = session;
  if (!current || busy.value || refreshing.value) return;
  busy.value = true;
  snapshot.value = null;
  logList.value = [];
  showLog.value = true;
  log(current, "开始执行一键补差");
  try {
    const options = { ...settings.value };
    const runner = new DailyTaskRunner(tokenStore, {
      commandDelay: options.commandDelay,
      taskDelay: options.taskDelay,
    });
    const result = await runner.run(
      current.id,
      {
        shouldStop: () => session !== current,
        onLog: (item) => log(current, item.message, item.type),
        onProgress: (progress) =>
          log(current, `服务器每日任务完成并领奖 ${progress}%`),
      },
      options,
    );
    if (session !== current) return;
    // 执行器结束前已重新读取并验证角色，复用这次读取以免重复请求。
    snapshot.value = presentDailyTasks(runner.roleData, runner.taskConfig);
    if (result.incomplete) {
      message.warning(`本轮仍有 ${result.incomplete} 个步骤待继续`);
    } else {
      message.success("每日任务补差执行完成");
    }
  } catch (error) {
    if (session !== current) return;
    log(current, `任务执行失败，${error.message}`, "error");
    message.error(`任务执行失败，${error.message}`);
  } finally {
    if (session === current) busy.value = false;
  }
}

watch(
  [
    accountId,
    isConnected,
    () => tokenStore.wsConnections?.[accountId.value]?.client,
  ],
  ([id, connected]) => {
    session = connected ? { id } : null;
    snapshot.value = null;
    busy.value = false;
    refreshing.value = false;
    showTaskDetails.value = false;
    showLog.value = false;
    logList.value = [];
    if (connected) refreshStatus();
  },
  { immediate: true, flush: "sync" },
);

onBeforeUnmount(() => {
  session = null;
});
</script>

<style scoped lang="scss">
.daily-task {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-md);
  min-width: 0;
  min-height: 240px;
  padding: var(--spacing-lg);
  color: var(--text-primary);
  background: var(--bg-primary);
  border: 1px solid var(--border-light);
  border-left: 4px solid var(--warning-color);
  border-radius: var(--border-radius-large);
}

.card-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--spacing-sm);
}

.status-icon {
  width: 32px;
  height: 32px;
  object-fit: contain;
}

.status-info {
  h3 {
    margin: 0;
    color: var(--text-primary);
    font-size: var(--font-size-md);
  }

  p {
    margin: 0;
    color: var(--text-secondary);
    font-size: var(--font-size-sm);
  }
}

.header-right {
  display: flex;
  align-items: center;
  gap: var(--spacing-sm);
  margin-left: auto;
}

.card-content {
  display: grid;
  align-content: center;
  gap: var(--spacing-sm);
  flex: 1;
}

.info-container {
  margin: 0;
  color: var(--text-secondary);
  font-size: var(--font-size-sm);
  text-align: center;
}

.card-actions {
  display: flex;
  gap: var(--spacing-sm);
  margin-top: auto;
}

button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--spacing-xs);
  padding: var(--spacing-sm);
  border: 0;
  border-radius: var(--border-radius-medium);
  background: var(--bg-tertiary);
  color: var(--text-secondary);
  font-size: var(--font-size-sm);
  cursor: pointer;

  &:focus-visible {
    outline: 2px solid var(--primary-color);
    outline-offset: 2px;
  }

  &:hover:not(:disabled) {
    color: var(--primary-color-hover);
    background: var(--primary-color-light);
  }

  &:disabled {
    cursor: not-allowed;
    opacity: 0.65;
  }
}

.status-badge {
  color: var(--primary-color);
  background: var(--primary-color-light);

  &.completed::before {
    content: "";
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--success-color);
  }
}

.settings-gear svg {
  width: 18px;
  height: 18px;
}

.action-button {
  flex: 1;
  font-weight: var(--font-weight-medium);

  &:enabled {
    background: var(--primary-color);
    color: var(--bg-primary);
  }

  &:hover:enabled {
    background: var(--primary-color-hover);
    color: var(--bg-primary);
  }
}

.modal-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--spacing-sm);
}

.refresh-button {
  margin-left: auto;
  white-space: nowrap;
}

.settings-content {
  padding: var(--spacing-sm) 0;
}

.settings-grid {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-lg);
}

.setting-item {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-sm);
}

.setting-label {
  font-size: var(--font-size-sm);
  color: var(--text-secondary);
}

.setting-switches {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-md);
}

.switch-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: var(--spacing-sm) 0;
  border-bottom: 1px solid var(--border-light);

  &:last-child {
    border-bottom: none;
  }
}

.switch-label {
  font-size: var(--font-size-sm);
  color: var(--text-secondary);
}

.task-list {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-sm);
}

.task-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: var(--spacing-sm) 0;
  border-bottom: 1px solid var(--border-light);

  &:last-child {
    border-bottom: none;
  }
}

.task-item-left {
  display: flex;
  align-items: center;
  gap: var(--spacing-sm);
}

.task-status-icon {
  width: 20px;
  height: 20px;
  color: var(--text-tertiary);

  &.completed {
    color: var(--success-color);
  }
}

.task-name {
  font-size: var(--font-size-sm);
  color: var(--text-secondary);
}

.log-container {
  background: var(--bg-tertiary);
  border-radius: var(--border-radius-medium);
  padding: var(--spacing-md);
  max-height: min(400px, 60vh);
  overflow-y: auto;
}

.log-item {
  display: flex;
  gap: var(--spacing-sm);
  padding: var(--spacing-xs) 0;
  font-size: var(--font-size-sm);
}

.log-time {
  color: var(--text-tertiary);
  min-width: 80px;
  flex-shrink: 0;
}

.log-message {
  min-width: 0;
  overflow-wrap: anywhere;
  color: var(--text-secondary);

  &.error {
    color: var(--error-color);
  }

  &.success {
    color: var(--success-color);
  }

  &.warning {
    color: var(--warning-color);
  }
}

// 响应式设计
@media (max-width: 768px) {
  .daily-task {
    padding: var(--spacing-md);
    min-height: auto;
  }

  .header-right {
    width: 100%;
    justify-content: space-between;
  }

  .log-item {
    flex-wrap: wrap;
    gap: var(--spacing-xs);
  }
}
</style>
