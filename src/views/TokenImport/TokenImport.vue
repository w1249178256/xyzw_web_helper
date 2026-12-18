<template>
  <main class="token-import-page">
    <div class="account-container">
      <header class="page-header">
        <div class="page-title">
          <img src="/icons/xiaoyugan.png" width="44" height="44" alt="" />
          <h1>账号管理</h1>
          <span v-if="tokenStore.hasTokens" class="count">{{
            tokenStore.gameTokens.length
          }}</span>
        </div>
        <nav v-if="tokenStore.hasTokens" aria-label="常用功能">
          <n-button quaternary @click="openGame">
            <template #icon>
              <NIcon><GameControllerOutline /></NIcon>
            </template>
            打开游戏
          </n-button>
          <n-button quaternary @click="goToBatchTasks">
            <template #icon>
              <NIcon><ListOutline /></NIcon>
            </template>
            批量功能
          </n-button>
          <n-button quaternary @click="goToPushingLevels">
            <template #icon>
              <NIcon><RocketOutline /></NIcon>
            </template>
            主线推关
          </n-button>
        </nav>
        <div class="header-actions">
          <ThemeToggle />
          <n-button
            v-if="tokenStore.hasTokens"
            type="primary"
            @click="showImportForm = true"
          >
            <template #icon>
              <NIcon><Add /></NIcon>
            </template>
            添加账号
          </n-button>
        </div>
      </header>
      <NAlert v-if="rateLimitWaiting" type="warning" class="rate-limit">{{
        rateLimitMessage
      }}</NAlert>
      <!-- Token导入区域 -->
      <a-modal
        class="token-import-modal"
        v-model:visible="showImportForm"
        width="min(52rem, calc(100vw - 24px))"
        title-align="start"
        :footer="false"
        :default-visible="!tokenStore.hasTokens"
        :closable="!importLocked"
        :mask-closable="!importLocked"
        :esc-to-close="!importLocked"
      >
        <template #title>
          <h2>
            <NIcon>
              <Add />
            </NIcon>
            添加账号
          </h2>
        </template>
        <!-- 导入方式选择 -->
        <n-radio-group
          v-model:value="importMethod"
          aria-label="导入方式"
          class="import-method-tabs"
          name="token-import-method"
          size="small"
          :disabled="importLocked"
        >
          <n-radio
            v-for="method in importMethods"
            :key="method.value"
            :value="method.value"
            >{{ method.label }}</n-radio
          >
        </n-radio-group>

        <div class="config-import-bar">
          <span class="config-import-tip">
            已有备份？可一次导入账号和全部配置
          </span>
          <n-upload
            :show-file-list="false"
            accept=".json"
            :disabled="importLocked"
            :custom-request="handleImportConfigFile"
          >
            <n-button
              :disabled="importLocked"
              size="small"
              type="primary"
              ghost
            >
              <template #icon>
                <NIcon><CloudUpload /></NIcon>
              </template>
              导入配置
            </n-button>
          </n-upload>
        </div>
        <NAlert v-if="formLoadFailed" type="error" role="alert">
          表单加载失败，请检查网络后重试。如果仍然失败，请刷新页面。
          <n-button size="small" @click="formAttempt++">重试</n-button>
        </NAlert>
        <component
          :is="activeForm"
          v-else-if="activeForm"
          v-bind="
            importMethod === 'singlebin'
              ? { restoring: restoringConfig, onLock: setBinBusy }
              : {}
          "
          @cancel="showImportForm = false"
          @ok="showImportForm = false"
        />
        <p v-else-if="showImportForm" role="status">正在加载表单…</p>
      </a-modal>

      <section v-if="tokenStore.hasTokens" aria-label="账号列表">
        <div class="account-search">
          <n-input
            v-model:value="search"
            clearable
            placeholder="搜索账号名、区服或备注"
            aria-label="搜索账号名、区服或备注"
            ><template #prefix
              ><NIcon><SearchOutline /></NIcon></template
          ></n-input>
          <span v-if="filtering" role="status"
            >找到 {{ visibleTokens.length }} 个，已选 {{ selectedCount }} 个{{
              hiddenSelected ? `（含筛选外 ${hiddenSelected} 个）` : ""
            }}</span
          >
        </div>
        <div class="toolbar" :class="{ rounded: viewMode === 'card' }">
          <div class="selection">
            <n-checkbox
              :checked="allMultiGameTokensSelected"
              :indeterminate="
                visibleSelectedCount > 0 && !allMultiGameTokensSelected
              "
              :disabled="isOpeningMultiGame || !visibleTokens.length"
              @update:checked="toggleAll"
              >{{ filtering ? "选本页" : "全选" }}</n-checkbox
            >
            <n-button
              size="small"
              quaternary
              :disabled="!selectedCount || isOpeningMultiGame"
              @click="clearMultiGameTokenSelection"
            >
              清空
            </n-button>
            <n-button
              type="primary"
              secondary
              :disabled="!selectedCount || isOpeningMultiGame"
              :loading="isOpeningMultiGame"
              @click="openSelectedGames"
            >
              <span aria-live="polite">
                {{ isOpeningMultiGame ? "正在准备" : "批量进入游戏"
                }}{{ selectedCount ? `（${selectedCount}）` : "" }}
              </span>
            </n-button>
          </div>
          <div class="view-tools">
            <div class="sort">
              <select
                :value="sortConfig.field"
                aria-label="排序字段"
                @change="toggleSort($event.target.value)"
              >
                <option
                  v-for="field in sortFields"
                  :value="field.value"
                  :key="field.value"
                >
                  {{ field.label }}
                </option>
              </select>
              <n-button
                v-if="sortConfig.field !== 'manual'"
                size="small"
                quaternary
                :aria-label="sortLabel"
                :title="sortLabel"
                @click="toggleSort(sortConfig.field)"
              >
                <template #icon>
                  <NIcon>
                    <ArrowUpOutline v-if="sortConfig.direction === 'asc'" />
                    <ArrowDownOutline v-else />
                  </NIcon>
                </template>
              </n-button>
            </div>
            <div class="view-switch" role="group" aria-label="账号视图">
              <button
                type="button"
                :aria-pressed="viewMode === 'list'"
                title="列表"
                aria-label="列表"
                @click="viewMode = 'list'"
              >
                <NIcon><ListOutline /></NIcon><span>列表</span>
              </button>
              <button
                type="button"
                :aria-pressed="viewMode === 'card'"
                title="卡片"
                aria-label="卡片"
                @click="viewMode = 'card'"
              >
                <NIcon><GridOutline /></NIcon><span>卡片</span>
              </button>
            </div>
            <n-dropdown
              trigger="click"
              placement="bottom-end"
              :options="bulkOptions"
              @select="handleBulkAction"
            >
              <n-button
                :disabled="filtering"
                aria-haspopup="menu"
                :title="filtering ? '清除搜索后可管理全部账号' : '管理全部账号'"
                >批量操作<NIcon class="chevron"><ChevronDownOutline /></NIcon
              ></n-button>
            </n-dropdown>
          </div>
        </div>
        <div v-if="!visibleTokens.length" class="empty-state">
          <p>没有匹配的账号</p>
          <n-button @click="search = ''">清除搜索</n-button>
        </div>
        <div
          v-else
          :class="viewMode === 'card' ? 'tokens-grid' : 'tokens-list'"
        >
          <TokenAccount
            v-for="(account, index) in visibleTokens"
            :key="account.id"
            :token="account"
            :card="viewMode === 'card'"
            :can-move-up="!filtering && index > 0"
            :can-move-down="!filtering && index < sortedTokens.length - 1"
            :active="selectedTokenId === account.id"
            :status="getConnectionStatus(account.id)"
            :authenticated="tokenStore.wsConnections[account.id]?.authenticated"
            :error="tokenStore.wsConnections[account.id]?.lastError?.error"
            :checked="multiGameSelectedTokenIds.has(account.id)"
            :selection-locked="isOpeningMultiGame"
            :connecting="connectingTokens.has(account.id)"
            :refreshing="refreshingTokens.has(account.id)"
            :draggable="!filtering"
            @dragstart="handleDragStart(account.id, $event)"
            @dragend="dragId = null"
            @move="reorder(account.id, sortedTokens[index + $event]?.id)"
            @dragover="handleDragOver"
            @drop="handleDrop(account.id, $event)"
            @check="setMultiGameTokenSelected(account.id, $event)"
            @connect="selectToken(account)"
            @console="startTaskManagement(account)"
            @action="handleTokenAction($event, account)"
            @remark="saveRemark(account.id, $event)"
            @upgrade="upgradeTokenToPermanent(account)"
          />
        </div>
      </section>
      <section v-else-if="!showImportForm" class="empty-state">
        <h2>{{ isImporting ? "正在导入账号…" : "还没有账号" }}</h2>
        <template v-if="!isImporting">
          <p>添加游戏账号，或从备份文件恢复账号和配置。</p>
          <n-button type="primary" @click="showImportForm = true">
            <template #icon>
              <NIcon><Add /></NIcon>
            </template>
            添加账号
          </n-button>
        </template>
      </section>
    </div>
    <!-- 编辑Token模态框 -->
    <n-modal
      v-model:show="showEditModal"
      preset="card"
      title="编辑账号"
      style="width: min(500px, calc(100vw - 24px))"
    >
      <n-form
        ref="editFormRef"
        :model="editForm"
        :rules="editRules"
        label-placement="top"
      >
        <n-form-item label="名称" path="name">
          <n-input v-model:value="editForm.name" />
        </n-form-item>
        <n-form-item label="Token 字符串" path="token">
          <n-input
            v-model:value="editForm.token"
            type="textarea"
            :rows="3"
            placeholder="粘贴Token字符串..."
            clearable
          />
        </n-form-item>
        <n-form-item label="服务器">
          <n-input v-model:value="editForm.server" />
        </n-form-item>
        <n-form-item label="WebSocket 地址">
          <n-input v-model:value="editForm.wsUrl" />
        </n-form-item>
        <n-form-item label="备注">
          <n-input
            v-model:value="editForm.remark"
            type="textarea"
            :rows="2"
            placeholder="添加备注信息..."
          />
        </n-form-item>
      </n-form>

      <template #footer>
        <div class="modal-actions">
          <n-button @click="showEditModal = false"> 取消 </n-button>
          <n-button type="primary" @click="saveEdit"> 保存 </n-button>
        </div>
      </template>
    </n-modal>
  </main>
</template>

<script setup>
import {
  Add,
  ArrowDownOutline,
  ArrowUpOutline,
  ChevronDownOutline,
  CloudUpload,
  GameControllerOutline,
  GridOutline,
  ListOutline,
  RocketOutline,
  SearchOutline,
} from "@vicons/ionicons5";
import lz4 from "lz4js";
import { NAlert, NIcon, useDialog, useMessage } from "naive-ui";
import {
  computed,
  onMounted,
  onUnmounted,
  reactive,
  ref,
  shallowRef,
  toRaw,
  watch,
} from "vue";
import { onBeforeRouteLeave, useRouter } from "vue-router";
import { useBackupRestore } from "@/composables/useBackupRestore";

import useIndexedDB from "@/hooks/useIndexedDB";
import { $emit } from "@/stores/events/index.ts";
import { selectedTokenId, useTokenStore } from "@/stores/tokenStore";
import {
  buildRoleBin,
  downloadBinFile,
  getBinPayload,
  getRoleBinFileName,
} from "@/utils/binFile";
import { prepareMultiGameLaunch } from "@/utils/gameLauncher";
import {
  pruneTokenSelection,
  selectAllTokenIds,
  toggleTokenSelection,
} from "@/utils/gameSelection";
import { loadImportRuntime, needsFormRuntime } from "@/utils/importRuntime.js";
import { scheduleAuthUserRequest, transformToken } from "@/utils/token";
import { sortFields, useTokenSort } from "@/utils/tokenSort.js";
import {
  generateBinFromCombUser,
  refreshTokenFromCombUser,
  roleIndexFromServerId,
} from "@/utils/wechatForceLogout";
import TokenAccount from "./components/TokenAccount.vue";
import { filterAccounts, moveToken } from "./tokenPresentation.js";
// 接收路由参数
const props = defineProps({
  token: String,
  name: String,
  server: String,
  wsUrl: String,
  api: String,
  auto: Boolean,
  initialMethod: { type: String, default: "" },
});
const { getArrayBuffer, storeArrayBuffer, deleteArrayBuffer } = useIndexedDB();
const router = useRouter();
const message = useMessage();
const dialog = useDialog();
const tokenStore = useTokenStore();

// 限流等待状态
const rateLimitWaiting = ref(false);
const rateLimitMessage = ref("");

// 响应式数据
const showImportForm = ref(Boolean(props.initialMethod));
const binBusy = ref(false);
const {
  restoring: restoringConfig,
  handleRestoreFile: handleImportConfigFile,
} = useBackupRestore({
  blocked: () => binBusy.value,
  importPartial: importAccountConfig,
});
const importLocked = computed(() => binBusy.value || restoringConfig.value);
const isImporting = ref(false);
const showEditModal = ref(false);

const editFormRef = ref(null);
const editingToken = ref(null);
const importMethods = [
  {
    value: "manual",
    label: "手动输入",
    load: () => import("./ManualTokenForm.vue"),
  },
  { value: "url", label: "URL 获取", load: () => import("./UrlTokenForm.vue") },
  {
    value: "wxQrcode",
    label: "微信扫码",
    load: () => import("./WxQrcodeForm.vue"),
  },
  {
    value: "mobile",
    label: "手机验证码",
    load: () => import("./MobileTokenForm.vue"),
  },
  {
    value: "bin",
    label: "BIN 多角色",
    load: () => import("./BinTokenForm.vue"),
  },
  {
    value: "singlebin",
    label: "BIN 单角色",
    load: () => import("./SingleBinTokenForm.vue"),
  },
];
const importMethod = ref(props.initialMethod || "manual");
watch(
  () => props.initialMethod,
  (method) => {
    importMethod.value = method || "manual";
    showImportForm.value = Boolean(method) || !tokenStore.hasTokens;
  },
);
const activeForm = shallowRef(null);
const formLoadFailed = ref(false);
const formAttempt = ref(0);
function setBinBusy(locked) {
  binBusy.value = locked;
}
watch(
  [showImportForm, importMethod, formAttempt],
  async ([visible, method], _, onCleanup) => {
    activeForm.value = null;
    formLoadFailed.value = false;
    if (!visible) return;

    let current = true;
    onCleanup(() => {
      current = false;
    });
    try {
      if (needsFormRuntime(method)) await loadImportRuntime();
      if (!current) return;
      const form = importMethods.find(({ value }) => value === method);
      const loaded = await form.load();
      if (current) activeForm.value = loaded.default;
    } catch {
      if (current) formLoadFailed.value = true;
    }
  },
  { immediate: true },
);
const refreshingTokens = ref(new Set());
const connectingTokens = ref(new Set());

onBeforeRouteLeave(() => {
  if (importLocked.value) {
    message.warning("正在导入，请完成或停止后再离开");
    return false;
  }
});

watch(
  () =>
    tokenStore.gameTokens.map((token) => ({
      id: token.id,
      name: token.name,
      status: tokenStore.wsConnections[token.id]?.status,
      authenticated: tokenStore.wsConnections[token.id]?.authenticated,
      error: tokenStore.wsConnections[token.id]?.lastError,
    })),
  (states, previous = []) => {
    for (const state of states) {
      const old = previous.find((item) => item.id === state.id);
      if (state.error && state.error !== old?.error) {
        connectingTokens.value.delete(state.id);
        message.error(`${state.name}：${state.error.error}`, {
          duration: 6000,
        });
      } else if (old?.status && !state.status) {
        connectingTokens.value.delete(state.id);
      } else if (state.authenticated && connectingTokens.value.has(state.id)) {
        connectingTokens.value.delete(state.id);
        message.success(`${state.name} 登录成功`);
      }
    }
    for (const id of connectingTokens.value) {
      if (!states.some((state) => state.id === id))
        connectingTokens.value.delete(id);
    }
  },
);
const viewMode = ref(
  localStorage.getItem("tokenViewMode") === "card" ? "card" : "list",
);
const dragId = ref(null);
const multiGameSelectedTokenIds = ref(new Set());
const selectedCount = computed(() => multiGameSelectedTokenIds.value.size);
const isOpeningMultiGame = ref(false);

watch(viewMode, (mode) => localStorage.setItem("tokenViewMode", mode));
const { sortConfig, sortedTokens, toggleSort } = useTokenSort(
  () => tokenStore.gameTokens,
);
const search = ref("");
const filtering = computed(() => Boolean(search.value.trim()));
const visibleTokens = computed(() =>
  filterAccounts(sortedTokens.value, search.value),
);
const visibleSelectedCount = computed(
  () =>
    visibleTokens.value.filter(({ id }) =>
      multiGameSelectedTokenIds.value.has(id),
    ).length,
);
const hiddenSelected = computed(
  () => selectedCount.value - visibleSelectedCount.value,
);
const sortLabel = computed(() =>
  sortConfig.value.direction === "asc"
    ? "当前升序，切换为降序"
    : "当前降序，切换为升序",
);

const selectedMultiGameTokens = computed(() =>
  sortedTokens.value.filter((token) =>
    multiGameSelectedTokenIds.value.has(token.id),
  ),
);
const allMultiGameTokensSelected = computed(
  () =>
    visibleTokens.value.length > 0 &&
    visibleSelectedCount.value === visibleTokens.value.length,
);

function setMultiGameTokenSelected(tokenId, checked) {
  multiGameSelectedTokenIds.value = toggleTokenSelection(
    multiGameSelectedTokenIds.value,
    tokenId,
    checked,
  );
}

function toggleAll(checked) {
  multiGameSelectedTokenIds.value = selectAllTokenIds(
    visibleTokens.value,
    multiGameSelectedTokenIds.value,
    checked,
  );
}

function clearMultiGameTokenSelection() {
  multiGameSelectedTokenIds.value = new Set();
}

watch(
  () => tokenStore.gameTokens.map((token) => token.id),
  () => {
    multiGameSelectedTokenIds.value = pruneTokenSelection(
      multiGameSelectedTokenIds.value,
      tokenStore.gameTokens,
    );
  },
);

function handleDragStart(id, event) {
  dragId.value = id;
  event.dataTransfer.effectAllowed = "move";
}

function handleDragOver(event) {
  if (dragId.value == null) return;
  event.preventDefault();
  event.dataTransfer.dropEffect = "move";
}

function handleDrop(id, event) {
  if (dragId.value == null) return;
  event.preventDefault();
  reorder(dragId.value, id);
  dragId.value = null;
}

function reorder(sourceId, targetId) {
  if (filtering.value) return;
  const reordered = moveToken(sortedTokens.value, sourceId, targetId);
  if (reordered === sortedTokens.value) return;
  tokenStore.gameTokens = reordered;
  toggleSort("manual");
  message.success("账号顺序已更新");
}

// 编辑表单
const editForm = reactive({
  name: "",
  token: "",
  server: "",
  wsUrl: "",
  remark: "",
});

const editRules = {
  name: [{ required: true, message: "请输入账号名称", trigger: "blur" }],
  token: [{ required: true, message: "请输入 Token 字符串", trigger: "blur" }],
};

const bulkOptions = [
  { label: "刷新所有 Token", key: "refreshAll" },
  { label: "更新账号信息", key: "updateInfo" },
  { label: "导出所有 Token", key: "export" },
  { label: "导入 Token 文件", key: "import" },
  { label: "清理过期 Token", key: "clean" },
  { label: "断开所有连接", key: "disconnect" },
  { type: "divider" },
  { label: "清除所有 Token", key: "clear" },
];

// 刷新Token
const refreshToken = async (token) => {
  refreshingTokens.value.add(token.id);

  try {
    if (token.importMethod === "url") {
      // 有源URL的token - 从URL重新获取（使用限流）
      const data = await scheduleAuthUserRequest(async () => {
        let response;

        const isLocalUrl =
          token.sourceUrl.startsWith(window.location.origin) ||
          token.sourceUrl.startsWith("/") ||
          token.sourceUrl.startsWith("http://localhost") ||
          token.sourceUrl.startsWith("http://127.0.0.1");

        if (isLocalUrl) {
          response = await fetch(token.sourceUrl);
        } else {
          try {
            response = await fetch(token.sourceUrl, {
              method: "GET",
              headers: {
                Accept: "application/json",
              },
              mode: "cors",
            });
          } catch (corsError) {
            throw new Error(
              `跨域请求被阻止。请确保目标服务器支持CORS。错误详情: ${corsError.message}`,
            );
          }
        }

        if (!response.ok) {
          throw new Error(
            `请求失败: ${response.status} ${response.statusText}`,
          );
        }

        const result = await response.json();

        if (!result.token) {
          throw new Error("返回数据中未找到token字段");
        }

        return result;
      });

      // 更新token信息
      tokenStore.updateToken(token.id, {
        token: data.token,
        server: data.server || token.server,
        lastRefreshed: Date.now(),
      });

      message.success("Token刷新成功");
    } else if (token.combUser || token.importMethod === "wxForceLogout") {
      if (!token.combUser) {
        throw new Error("该账号未保存 combUser，无法自动刷新");
      }
      const refreshed = await refreshTokenFromCombUser(token.combUser, {
        serverId: token.serverId,
        roleIndex: token.roleIndex,
        roleId: token.roleId,
      });
      tokenStore.updateToken(token.id, {
        token: refreshed.token,
        serverId: refreshed.role.serverId,
        roleId: refreshed.role.roleId,
        roleIndex: roleIndexFromServerId(refreshed.role.serverId),
        lastRefreshed: Date.now(),
      });
      message.success("combUser Token刷新成功");
    } else if (
      token.importMethod === "wxQrcode" ||
      token.importMethod === "bin" ||
      token.importMethod === "mobile"
    ) {
      let userToken = await getArrayBuffer(token.id);
      let usedOldKey = false;
      if (!userToken) {
        userToken = await getArrayBuffer(token.name);
        usedOldKey = true;
      }
      if (userToken) {
        const newToken = await transformToken(userToken);
        tokenStore.updateToken(token.id, {
          token: newToken,
          lastRefreshed: Date.now(),
        });
        if (usedOldKey) {
          await storeArrayBuffer(token.id, userToken);
          await deleteArrayBuffer(token.name);
          console.log("已迁移IndexedDB数据:", token.name, "->", token.id);
        }
        message.success("Token刷新成功");
      }
    } else {
      dialog.info({
        title: "重新获取Token",
        content: `Token "${token.name}" 没有配置自动刷新地址。

请选择以下操作：
1. 重新手动导入新的Token
2. 尝试重新连接现有Token`,
        positiveText: "重新导入",
        negativeText: "重新连接",
        onPositiveClick: () => {
          showImportForm.value = true;
          importMethod.value = "manual";
        },
        onNegativeClick: () => {
          // 断开现有连接
          if (tokenStore.getWebSocketStatus(token.id) === "connected") {
            tokenStore.closeWebSocketConnection(token.id);
          }

          // 尝试重新连接
          setTimeout(() => {
            tokenStore.createWebSocketConnection(
              token.id,
              token.token,
              token.wsUrl,
            );
            message.info("正在尝试重新连接...");
          }, 500);
        },
      });
      return;
    }

    // 如果当前token有连接，需要重新连接
    if (tokenStore.getWebSocketStatus(token.id) === "connected") {
      tokenStore.closeWebSocketConnection(token.id);
      setTimeout(() => {
        tokenStore.createWebSocketConnection(
          token.id,
          token.token,
          token.wsUrl,
        );
      }, 500);
    }
  } catch (error) {
    console.error("刷新Token失败:", error);
    message.error(error.message || "Token刷新失败");
  } finally {
    refreshingTokens.value.delete(token.id);
    // 关闭限流等待提示
    rateLimitWaiting.value = false;
  }
};

// 升级Token为长期有效
const upgradeTokenToPermanent = (token) => {
  dialog.warning({
    title: "升级为长期有效",
    content: `确认要将Token "${token.name}" 升级为长期有效吗？升级后该Token将不会因24小时未使用而被自动清理。`,
    positiveText: "确认升级",
    negativeText: "取消",
    onPositiveClick: () => {
      const success = tokenStore.upgradeTokenToPermanent(token.id);
      if (success) {
        message.success(`Token "${token.name}" 已升级为长期有效！`);
      } else {
        message.error("升级失败，该Token可能已经是长期有效状态");
      }
    },
  });
};

const selectToken = (token, forceReconnect = false) => {
  const connectionStatus = getConnectionStatus(token.id);

  if (connectionStatus === "disconnecting") {
    message.info("正在断开连接，请稍候");
    return;
  }
  if (
    connectingTokens.value.has(token.id) ||
    connectionStatus === "connecting"
  ) {
    message.info(`${token.name} 正在登录，请稍候`);
    return;
  }

  // 已连接的账号再次点击时断开连接。
  if (connectionStatus === "connected" && !forceReconnect) {
    // 断开连接
    tokenStore.closeWebSocketConnection(token.id);
    message.success(`已断开 ${token.name} 的连接`);
    return;
  }

  // 选择token（带智能连接判断）
  connectingTokens.value.add(token.id);
  const result = tokenStore.selectToken(token.id, forceReconnect);

  if (result) {
    message.info(`正在登录：${token.name}`);
  } else {
    connectingTokens.value.delete(token.id);
    message.error(`选择Token失败：${token.name}`);
  }
};

const getConnectionStatus = (tokenId) => {
  return tokenStore.getWebSocketStatus(tokenId);
};

const handleTokenAction = async (key, token) => {
  switch (key) {
    case "edit":
      editToken(token);
      break;
    case "copy":
      copyToken(token);
      break;
    case "download-bin":
      downloadTokenBin(token);
      break;
    case "refresh":
    case "refresh-url":
      refreshToken(token);
      break;
    case "delete":
      deleteToken(token);
      break;
  }
};

const editToken = (token) => {
  editingToken.value = token;
  Object.assign(editForm, {
    name: token.name,
    token: token.token,
    server: token.server || "",
    wsUrl: token.wsUrl || "",
    remark: token.remark || "",
  });
  showEditModal.value = true;
};

const saveEdit = async () => {
  if (!editFormRef.value || !editingToken.value) return;

  try {
    await editFormRef.value.validate();

    tokenStore.updateToken(editingToken.value.id, {
      name: editForm.name,
      token: editForm.token,
      server: editForm.server,
      wsUrl: editForm.wsUrl,
      remark: editForm.remark,
    });

    message.success("Token信息已更新");
    showEditModal.value = false;
    editingToken.value = null;
  } catch (error) {
    // 验证失败
  }
};

const copyToken = async (token) => {
  try {
    await navigator.clipboard.writeText(token.token);
    message.success("Token已复制到剪贴板");
  } catch (error) {
    message.error("复制失败");
  }
};

const downloadTokenBin = async (token) => {
  try {
    let sourceBin;
    if (token.combUser) {
      sourceBin = generateBinFromCombUser(token.combUser, token.serverId);
    } else {
      sourceBin = await getArrayBuffer(token.id);
      if (!sourceBin) sourceBin = await getArrayBuffer(token.name);
      if (!sourceBin) {
        throw new Error("该账号未保存 BIN 登录凭据，无法下载");
      }
    }

    const payload = getBinPayload(sourceBin);
    const serverId = token.serverId ?? payload.serverId;
    if (serverId === undefined || serverId === null || serverId === "") {
      throw new Error("BIN 登录凭据缺少区服信息");
    }

    const bin = buildRoleBin(payload, serverId);
    const fileName = getRoleBinFileName({
      serverId,
      roleId: token.roleId ?? token.id,
      name: token.name,
    });
    downloadBinFile(fileName, bin);
    message.success(`已开始下载: ${fileName}`);
  } catch (error) {
    console.error("下载 BIN 失败:", error);
    message.error(error.message || "下载 BIN 失败");
  }
};

const saveRemark = (id, remark) => {
  if (tokenStore.updateToken(id, { remark })) message.success("备注已保存");
  else message.error("账号已不存在，备注未保存");
};

const deleteToken = (token) => {
  dialog.warning({
    title: "删除Token",
    content: `确定要删除Token "${token.name}" 吗？此操作无法恢复。`,
    positiveText: "确定删除",
    negativeText: "取消",
    onPositiveClick: async () => {
      await tokenStore.removeToken(token.id);
      message.success("Token已删除");
    },
  });
};

// 批量刷新所有URLToken
const refreshAllTokens = async () => {
  if (!tokenStore.gameTokens.length) {
    message.warning("没有可刷新的Token");
    return;
  }

  const tokensToRefresh = tokenStore.gameTokens.filter(
    (token) =>
      token.importMethod === "url" ||
      token.importMethod === "wxQrcode" ||
      token.importMethod === "mobile" ||
      token.importMethod === "wxForceLogout" ||
      token.importMethod === "bin",
  );
  const manualTokens = tokenStore.gameTokens.filter(
    (token) => token.importMethod === "manual",
  );

  if (tokensToRefresh.length === 0) {
    message.warning("没有支持自动刷新的Token");
    return;
  }

  // 显示确认对话框
  dialog.warning({
    title: "批量刷新Token",
    content: "确定要刷新所有支持自动刷新的Token吗?",
    positiveText: "开始刷新",
    negativeText: "取消",
    onPositiveClick: async () => {
      try {
        let successCount = 0;
        let failCount = 0;

        // 显示进度提示
        const loadingMessage = message.loading(
          `正在批量刷新Token (0/${tokensToRefresh.length})`,
          {
            duration: 0,
          },
        );

        for (let i = 0; i < tokensToRefresh.length; i++) {
          const token = tokensToRefresh[i];

          try {
            // 更新进度显示
            loadingMessage.content = `正在刷新Token (${i + 1}/${tokensToRefresh.length}): ${token.name}`;

            // 调用单个刷新函数（限流器会自动处理等待）
            await refreshToken(token);
            successCount++;
          } catch (error) {
            console.error(`刷新Token "${token.name}" 失败:`, error);
            failCount++;
          }
        }

        // 关闭进度提示
        loadingMessage.destroy();

        // 关闭限流等待提示
        rateLimitWaiting.value = false;

        // 显示结果
        if (failCount === 0) {
          message.success(`批量刷新完成！成功刷新 ${successCount} 个Token`);
        } else {
          message.warning(
            `批量刷新完成，成功 ${successCount} 个，失败 ${failCount} 个`,
          );
        }

        // 如果有手动导入的Token，提示用户
        if (manualTokens.length > 0) {
          message.info(`${manualTokens.length} 个手动导入的Token需要手动刷新`);
        }
      } catch (error) {
        message.error(`批量刷新过程中发生错误: ${error.message}`);
      }
    },
  });
};

const handleBulkAction = (key) => {
  switch (key) {
    case "refreshAll":
      refreshAllTokens();
      break;
    case "updateInfo":
      updateAllTokenInfo();
      break;
    case "export":
      exportTokens();
      break;
    case "import":
      importTokenFile();
      break;
    case "clean":
      cleanExpiredTokens();
      break;
    case "disconnect":
      disconnectAll();
      break;
    case "clear":
      clearAllTokens();
      break;
  }
};

const exportTokens = () => {
  try {
    const data = tokenStore.exportTokens();
    const dataStr = JSON.stringify(data, null, 2);
    const dataBlob = new Blob([dataStr], { type: "application/json" });

    const link = document.createElement("a");
    link.href = URL.createObjectURL(dataBlob);
    link.download = `tokens_backup_${new Date().toISOString().split("T")[0]}.json`;
    link.click();

    message.success("Token数据已导出");
  } catch (error) {
    message.error("导出失败");
  }
};

const importTokenFile = () => {
  const input = document.createElement("input");
  input.type = "file";
  input.accept = ".json";
  input.onchange = (e) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const data = JSON.parse(e.target.result);
          const result = tokenStore.importTokens(data);
          if (result.success) {
            message.success(result.message);
          } else {
            message.error(result.message);
          }
        } catch (error) {
          message.error("文件格式错误");
        }
      };
      reader.readAsText(file);
    }
  };
  input.click();
};

function importAccountConfig(data) {
  if (data.version && Array.isArray(data.scheduledTasks))
    return importBatchConfig(data);
  const result = tokenStore.importTokens(data);
  if (result.success) message.success(result.message);
  else message.error(result.message);
}
// Import a batch-daily config export: tokens, scheduled tasks, batch settings
// and per-account daily settings. Existing entries are skipped (add-only).
const importBatchConfig = (data) => {
  try {
    let importedTokens = 0;
    let importedTasks = 0;

    data.tokens.forEach((token) => {
      const exists = tokenStore.gameTokens.some(
        (t) => t.token === token.token || t.id === token.id,
      );
      if (!exists && token.token) {
        tokenStore.gameTokens.push({
          id:
            token.id ||
            `token_${Date.now()}${Math.random().toString(36).slice(2)}`,
          name: token.name || "",
          token: token.token,
          server: token.server || "",
          wsUrl: token.wsUrl || null,
          remark: token.remark || "",
          importMethod: token.importMethod || "import",
          sourceUrl: token.sourceUrl || null,
          upgradedToPermanent: true,
          upgradedAt: token.upgradedAt || null,
          updatedAt: token.updatedAt || new Date().toISOString(),
          createdAt: new Date().toISOString(),
          lastUsed: new Date().toISOString(),
        });
        importedTokens++;
      }
    });

    // Scheduled tasks: append only the ones not present locally.
    const existingTasks = JSON.parse(
      localStorage.getItem("scheduledTasks") || "[]",
    );
    const existingTaskIds = new Set(existingTasks.map((t) => t.id));
    data.scheduledTasks.forEach((task) => {
      if (task.id && !existingTaskIds.has(task.id)) {
        existingTasks.push(task);
        importedTasks++;
      }
    });
    localStorage.setItem("scheduledTasks", JSON.stringify(existingTasks));

    // Batch settings and per-account daily settings (overwrite if present).
    if (data.batchSettings) {
      localStorage.setItem("batchSettings", JSON.stringify(data.batchSettings));
    }

    if (Array.isArray(data.tokenSettings)) {
      data.tokenSettings.forEach((item) => {
        if (item.tokenId && item.settings) {
          localStorage.setItem(
            `daily-settings:${item.tokenId}`,
            JSON.stringify(item.settings),
          );
        }
      });
    }

    window.dispatchEvent(new Event("batch-config-imported"));
    message.success(
      `导入成功：${importedTokens} 个新账号，${importedTasks} 个新定时任务${
        data.tokenSettings?.length
          ? `，${data.tokenSettings.length} 份账号设置`
          : ""
      }`,
    );
  } catch (error) {
    console.error("导入配置失败:", error);
    message.error(`导入失败：${error.message}`);
  }
};

const cleanExpiredTokens = async () => {
  const count = await tokenStore.cleanExpiredTokens();
  message.success(`已清理 ${count} 个过期Token`);
};

const disconnectAll = () => {
  connectingTokens.value.clear();
  tokenStore.gameTokens.forEach((token) => {
    tokenStore.closeWebSocketConnection(token.id);
  });
  message.success("所有连接已断开");
};

const clearAllTokens = () => {
  dialog.error({
    title: "清除所有Token",
    content: "确定要清除所有Token吗？此操作无法恢复！",
    positiveText: "确定清除",
    negativeText: "取消",
    onPositiveClick: async () => {
      await tokenStore.clearAllTokens();
      message.success("所有Token已清除");
    },
  });
};

// A temporary connection belongs to this update only until another client replaces it.
const refreshAccountInfo = async (token) => {
  const id = token.id;
  const existing = tokenStore.wsConnections[id];
  if (existing?.authenticated) {
    const data = await tokenStore.sendMessageWithPromise(
      id,
      "role_getroleinfo",
      {},
      15000,
    );
    if (!data?.role || tokenStore.wsConnections[id] !== existing)
      throw new Error("未获取到当前角色信息");
    return;
  }
  if (["connecting", "connected", "disconnecting"].includes(existing?.status))
    throw new Error("该账号正在连接或断开");
  const client = await tokenStore.createWebSocketConnection(
    id,
    token.token,
    token.wsUrl,
  );
  const connection = tokenStore.wsConnections[id];
  if (!client || !connection || toRaw(connection.client) !== client)
    throw new Error("无法连接");
  try {
    await new Promise((resolve, reject) => {
      const check = () => {
        if (
          tokenStore.wsConnections[id] !== connection ||
          connection.status === "disconnecting" ||
          connection.lastError
        ) {
          reject(new Error(connection.lastError?.error || "连接已取消"));
        } else if (connection.authenticated) resolve();
        else return;
        stop();
        clearTimeout(timer);
      };
      const stop = watch(
        () => [
          tokenStore.wsConnections[id],
          connection.authenticated,
          connection.status,
          connection.lastError,
        ],
        check,
      );
      const timer = setTimeout(() => {
        stop();
        reject(new Error("获取角色信息超时"));
      }, 21000);
      check();
    });
  } finally {
    if (tokenStore.wsConnections[id] === connection && connection.authenticated)
      await tokenStore.closeWebSocketConnection(id);
  }
};

// 一键连接更新所有token信息
const updateAllTokenInfo = async () => {
  if (tokenStore.gameTokens.length === 0) {
    message.warning("没有可更新的Token");
    return;
  }

  dialog.warning({
    title: "更新所有Token信息",
    content:
      "逐个获取角色信息，仅断开本次新建的连接。正在连接或断开的账号将跳过。",
    positiveText: "开始更新",
    negativeText: "取消",
    onPositiveClick: async () => {
      try {
        let successCount = 0;
        let failCount = 0;
        const totalTokens = tokenStore.gameTokens.length;

        // 显示进度提示
        const loadingMessage = message.loading(
          `正在更新Token信息 (0/${totalTokens})`,
          {
            duration: 0,
          },
        );

        // 顺序处理每个token
        for (let i = 0; i < tokenStore.gameTokens.length; i++) {
          const token = tokenStore.gameTokens[i];

          // 更新进度显示
          loadingMessage.content = `正在更新Token信息 (${i + 1}/${totalTokens}): ${token.name}`;

          try {
            await refreshAccountInfo(token);

            successCount++;
            message.success(`Token "${token.name}" 信息更新成功`);
          } catch (error) {
            console.error(`更新Token "${token.name}" 失败:`, error);
            failCount++;
            message.error(`Token "${token.name}" 信息更新失败`);
          }

          // 添加短暂延迟，避免服务器压力过大
          if (i < tokenStore.gameTokens.length - 1) {
            await new Promise((resolve) => setTimeout(resolve, 500));
          }
        }

        // 关闭进度提示
        loadingMessage.destroy();

        // 显示结果
        if (failCount === 0) {
          message.success(
            `所有Token信息更新完成！成功更新 ${successCount} 个Token`,
          );
        } else {
          message.warning(
            `Token信息更新完成，成功 ${successCount} 个，失败 ${failCount} 个`,
          );
        }
      } catch (error) {
        message.error(`更新过程中发生错误: ${error.message}`);
      }
    },
  });
};

const goToBatchTasks = () => {
  router.push("/admin/batch-daily-tasks");
};

const goToPushingLevels = () => {
  router.push("/admin/PushingLevels");
};

// ============ BIN 格式转换（来自 convertBin.mjs） ============

function extractKey(bytes) {
  return (
    (((bytes[2] >> 6) & 1) << 7) |
    (((bytes[2] >> 4) & 1) << 6) |
    (((bytes[2] >> 2) & 1) << 5) |
    ((bytes[2] & 1) << 4) |
    (((bytes[3] >> 6) & 1) << 3) |
    (((bytes[3] >> 4) & 1) << 2) |
    (((bytes[3] >> 2) & 1) << 1) |
    (bytes[3] & 1)
  );
}

function encodeKey(bytes, r) {
  bytes[2] =
    (bytes[2] & 0b10101010) |
    (((r >> 7) & 1) << 6) |
    (((r >> 6) & 1) << 4) |
    (((r >> 5) & 1) << 2) |
    ((r >> 4) & 1);
  bytes[3] =
    (bytes[3] & 0b10101010) |
    (((r >> 3) & 1) << 6) |
    (((r >> 2) & 1) << 4) |
    (((r >> 1) & 1) << 2) |
    (r & 1);
}

function xDecrypt(buf) {
  const e = new Uint8Array(buf);
  const t = extractKey(e);
  const out = new Uint8Array(e);
  for (let n = out.length; --n >= 4;) out[n] ^= t;
  return out.subarray(4);
}

function lxEncrypt(plain) {
  const compressed = lz4.compress(plain);
  const out = new Uint8Array(compressed.length);
  out.set(compressed);
  const r = 2 + ~~(Math.random() * 248);
  for (let n = Math.min(out.length, 100); --n >= 0;) out[n] ^= r;
  out[0] = 112; // 'p'
  out[1] = 108; // 'l'
  encodeKey(out, r);
  return out;
}

function convertBinToLx(buf) {
  const e = new Uint8Array(buf);
  // 已经是 lx 格式
  if (e.length > 4 && e[0] === 112 && e[1] === 108) return e;
  // x 格式，转换为 lx
  if (e.length > 4 && e[0] === 112 && e[1] === 120) {
    const plain = xDecrypt(e);
    return lxEncrypt(plain);
  }
  // 其他格式原样返回
  return e;
}

async function openSelectedGames() {
  if (selectedMultiGameTokens.value.length === 0 || isOpeningMultiGame.value)
    return;
  const tokensToOpen = [...selectedMultiGameTokens.value];
  isOpeningMultiGame.value = true;
  try {
    const { launch, failures } = await prepareMultiGameLaunch({
      tokens: tokensToOpen,
      getArrayBuffer,
      localStorage: window.localStorage,
      sessionStorage: window.sessionStorage,
    });

    if (launch.sessions.length === 0) {
      message.error("所选账号均准备失败，请检查 BIN 数据后重试");
      return;
    }
    if (failures.length > 0) {
      const failedNames = failures.map((failure) => failure.name).join("、");
      message.warning(`已跳过 ${failures.length} 个账号：${failedNames}`);
    }
    await router.push("/multi-game");
  } catch (error) {
    console.error("Batch game launch failed:", error);
    message.error("批量进入游戏失败，请重试");
  } finally {
    isOpeningMultiGame.value = false;
  }
}

const openGame = async () => {
  const token = tokenStore.selectedToken;
  if (!token) {
    message.warning("请先选择一个Token");
    return;
  }
  // 从 IndexedDB 获取 BIN 数据，同步到 localStorage
  const binData = await getArrayBuffer(token.id);
  if (!binData) {
    message.error("未找到该Token的BIN数据");
    return;
  }
  // 转换为 lx 格式后存入 localStorage
  const converted = convertBinToLx(binData);
  const hex = Array.from(converted)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  localStorage.setItem(`bin_data_${token.id}`, hex);
  localStorage.setItem("current_bin_id", token.id);
  let binList = [];
  try {
    binList = JSON.parse(localStorage.getItem("bin_file_list") || "[]");
  } catch (e) {}
  if (!binList.find((i) => i.id === token.id)) {
    binList.push({
      id: token.id,
      name: token.name || "Token",
      byteLength: binData.byteLength,
      size: `${(binData.byteLength / 1024).toFixed(1)} KB`,
      order: binList.length,
    });
    localStorage.setItem("bin_file_list", JSON.stringify(binList));
  }
  router.push("/game");
};

// 开始任务管理 - 直接跳转到控制台
const startTaskManagement = (token) => {
  // 选择token
  if (!tokenStore.selectToken(token.id)) {
    message.error("无法选择该账号，请检查账号状态");
    return;
  }
  // 直接跳转到控制台，不等待连接
  message.success(`正在进入 ${token.name} 的控制台`);
  router.push("/admin/dashboard");
};

// URL参数处理函数
const handleUrlParams = async () => {
  // 检查是否通过URL传递了token参数
  if (props.token || props.api) {
    try {
      isImporting.value = true;
      let tokenResult = null;

      if (props.api) {
        // 通过API获取token
        // 降噪
        message.info("正在从API获取token...");

        const response = await fetch(props.api, {
          method: "GET",
          headers: {
            Accept: "application/json",
          },
          mode: "cors",
        });

        if (!response.ok) {
          throw new Error(
            `API请求失败: ${response.status} ${response.statusText}`,
          );
        }

        const data = await response.json();

        if (!data.token) {
          throw new Error("API返回数据中未找到token字段");
        }

        // 使用API获取的token
        tokenResult = tokenStore.importBase64Token(
          props.name || data.name || "通过API导入的Token",
          data.token,
          {
            server: props.server || data.server,
            wsUrl: props.wsUrl,
            sourceUrl: props.api,
            importMethod: "url",
          },
        );
      } else if (props.token) {
        // 直接使用URL中的token
        // 降噪
        message.info("正在导入token...");

        tokenResult = tokenStore.importBase64Token(
          props.name || "通过URL导入的Token",
          props.token,
          {
            server: props.server,
            wsUrl: props.wsUrl,
            importMethod: "url",
          },
        );
      }

      if (tokenResult && tokenResult.success) {
        message.success(`Token "${tokenResult.tokenName}" 导入成功！`);

        // 如果auto=true，自动选择并跳转到控制台
        if (props.auto && tokenResult.token) {
          if (!tokenStore.selectToken(tokenResult.token.id)) {
            message.error("无法选择该账号，请检查账号状态");
            router.replace("/tokens");
            return;
          }
          message.success("正在跳转到控制台...");
          setTimeout(() => {
            router.push("/admin/dashboard");
          }, 1500);
        } else {
          // 清除URL参数，避免重复处理
          router.replace("/tokens");
        }
      } else {
        throw new Error(tokenResult?.message || "Token导入失败");
      }
    } catch (error) {
      console.error("URL参数处理失败:", error);
      message.error(`导入失败: ${error.message}`);
      // 清除URL参数
      router.replace("/tokens");
    } finally {
      isImporting.value = false;
    }
  }
};

// 监听路由参数变化
watch(() => [props.token, props.api], handleUrlParams, { immediate: false });

// 限流等待事件处理
const handleRateLimitWaiting = (data) => {
  rateLimitWaiting.value = data.waitSeconds > 0;
  if (!rateLimitWaiting.value) return;
  rateLimitMessage.value = `Token刷新限流等待中，预计等待 ${data.waitSeconds} 秒（队列: ${data.queueSize}）`;
};

// 生命周期
onMounted(async () => {
  tokenStore.initTokenStore();

  // 监听限流等待事件
  $emit.on("token:refresh:waiting", handleRateLimitWaiting);

  // 处理URL参数
  await handleUrlParams();

  // 如果没有token且没有URL参数，显示导入表单
  if (!tokenStore.hasTokens && !props.token && !props.api) {
    showImportForm.value = true;
  }
});

onUnmounted(() => {
  // 移除限流等待事件监听
  $emit.off("token:refresh:waiting", handleRateLimitWaiting);
});
</script>

<style scoped>
.token-import-page {
  min-height: 100vh;
  background: var(--bg-secondary);
  color: var(--text-primary);
  padding: 32px 24px 64px;
}
.account-container {
  max-width: 1160px;
  margin: 0 auto;
}
.page-header,
.page-title,
nav,
.header-actions,
.toolbar,
.selection,
.view-tools,
.sort,
.view-switch,
.view-switch button,
.config-import-bar,
.modal-actions,
.token-import-modal h2 {
  display: flex;
  align-items: center;
  gap: 10px;
}
.page-header {
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 18px;
  margin-bottom: 24px;
}
.page-title {
  margin-right: auto;
}
.page-title img {
  border-radius: 12px;
}
h1 {
  font-size: 24px;
  font-weight: 650;
}
.count {
  display: inline-block;
  border-radius: 8px;
  padding: 2px 9px;
  color: var(--primary-color);
  background: var(--primary-color-light);
  font-size: 14px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
nav {
  gap: 2px;
}
.header-actions {
  gap: 16px;
}
.rate-limit {
  margin-bottom: 16px;
}
.account-search {
  display: flex;
  gap: 8px 18px;
  align-items: center;
  flex-wrap: wrap;
  margin-bottom: 14px;
  color: var(--text-secondary);
  font-size: 13px;
}
.account-search :deep(.n-input) {
  max-width: 380px;
  border-radius: 9px;
}
.toolbar {
  position: sticky;
  top: 0;
  z-index: 2;
  justify-content: space-between;
  flex-wrap: wrap;
  padding: 14px 20px;
  background: var(--bg-primary);
  border: 1px solid var(--border-light);
  border-radius: 12px 12px 0 0;
}
.selection {
  gap: 6px;
}
.sort,
.view-switch {
  height: 34px;
  padding: 2px;
  gap: 2px;
  border-radius: 7px;
  background: var(--bg-secondary);
}
.sort select {
  cursor: pointer;
  height: 100%;
  background: transparent;
  color: var(--text-primary);
  padding: 0 4px;
  font-size: 14px;
}
.sort option {
  background: var(--bg-primary);
}
.view-switch button {
  height: 100%;
  padding: 0 10px;
  border-radius: 6px;
  background: transparent;
  color: var(--text-secondary);
  font-size: 14px;
  gap: 5px;
}
.view-switch button[aria-pressed="true"] {
  background: var(--bg-primary);
  color: var(--primary-color);
  box-shadow: var(--shadow-light);
}
.view-switch :deep(.n-icon) {
  font-size: 17px;
}
.chevron {
  margin-inline-start: 5px;
}
.sort select:focus-visible,
.view-switch button:focus-visible {
  outline: 2px solid var(--primary-color);
  outline-offset: 2px;
}
.tokens-list {
  overflow: clip;
  border: 1px solid var(--border-light);
  border-top: 0;
  border-radius: 0 0 12px 12px;
}
.tokens-list > * + * {
  border-top: 1px solid var(--border-light);
}
.tokens-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(330px, 100%), 1fr));
  gap: 16px;
  margin-top: 16px;
  align-items: start;
}
.toolbar.rounded {
  border-radius: 12px;
}
.empty-state {
  display: grid;
  justify-items: center;
  gap: 14px;
  text-align: center;
  padding: clamp(32px, 10vw, 96px) 20px;
  border: 1px solid var(--border-light);
  border-radius: 14px;
  background: var(--bg-primary);
}
h2 {
  color: var(--text-primary);
  font-size: 20px;
}
.empty-state p,
.config-import-tip {
  color: var(--text-secondary);
  font-size: 14px;
}

:global(.token-import-modal .arco-modal) {
  --color-bg-3: var(--bg-primary);
  --color-text-1: var(--text-primary);
  --color-text-2: var(--text-secondary);
  --color-text-3: var(--text-secondary);
  --color-neutral-3: var(--border-light);
  border-radius: 14px;
  background: var(--bg-primary);
}
:global(.token-import-modal .arco-modal-body) {
  max-height: 76vh;
  overflow-y: auto;
}
.import-method-tabs {
  width: 100%;
  display: grid;
  grid-template-columns: repeat(6, auto);
  gap: 10px;
  margin-bottom: 18px;
}
.config-import-bar {
  justify-content: space-between;
  margin-bottom: 18px;
  padding: 10px 14px;
  background: var(--bg-secondary);
  border-radius: 8px;
}
.config-import-bar :deep(.n-upload) {
  width: auto;
}
.modal-actions {
  justify-content: flex-end;
}
@media (max-width: 820px) {
  .token-import-page {
    padding: 16px 12px 40px;
  }
  .page-header {
    margin-bottom: 16px;
    gap: 12px;
  }
  .page-title,
  .header-actions {
    gap: 8px;
  }
  .page-title img {
    width: 34px;
    height: 34px;
  }
  h1,
  h2 {
    font-size: 20px;
  }
  nav {
    order: 1;
    width: 100%;
    justify-content: space-between;
  }
  nav :deep(.n-button) {
    padding-inline: 6px;
  }
  .toolbar {
    padding: 12px;
  }
  .import-method-tabs {
    grid-template-columns: repeat(3, 1fr);
  }
}
@media (max-width: 706px) {
  .toolbar {
    position: static;
  }
  .view-tools,
  .selection {
    width: 100%;
  }
  .selection > :last-child {
    margin-left: auto;
  }
  .view-tools {
    justify-content: space-between;
    gap: 4px;
  }
  .view-switch span {
    display: none;
  }
  .view-switch button {
    padding-inline: 8px;
  }
  .view-tools > :deep(.n-button) {
    padding-inline: 8px;
  }
}
@media (max-width: 460px) {
  .import-method-tabs {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .config-import-bar {
    padding: 8px;
  }
  .config-import-tip {
    font-size: 12px;
  }
}
@media (max-width: 370px) {
  .page-title img,
  nav :deep(.n-button__icon),
  .chevron {
    display: none;
  }
  .page-header {
    gap: 8px;
  }
  .view-switch button {
    padding-inline: 6px;
  }
  .view-tools :deep(.n-button) {
    padding-inline: 4px;
  }
  .selection :deep(.n-button) {
    padding-inline: 6px;
  }
  .toolbar {
    padding-inline: 8px;
  }
}
@media (max-height: 480px) {
  .toolbar {
    position: static;
  }
}
</style>
