<template>
  <article
    class="account"
    :class="{ card, active, checked }"
    :aria-label="token.name"
  >
    <n-checkbox
      class="account-check"
      :checked="checked"
      :disabled="selectionLocked"
      :aria-label="`选择 ${token.name} 批量进入游戏`"
      @update:checked="emit('check', $event)"
      @dragstart.stop.prevent
    />
    <div class="avatar" aria-hidden="true">
      <n-avatar
        v-if="token.avatar"
        :src="token.avatar"
        :size="36"
        round
        fallback-src="/icons/xiaoyugan.png"
      />
      <template v-else>{{ Array.from(token.name || "未")[0] }}</template>
    </div>
    <div class="identity">
      <div class="headline">
        <button
          class="connect"
          type="button"
          :aria-label="`${token.name}，${state.label}，${actionLabel}`"
          :title="`${token.name} · ${actionLabel}`"
          @click="emit('connect')"
        >
          {{ token.name || "未命名账号" }}
        </button>
        <span
          v-if="token.server"
          class="server"
          :title="String(token.server)"
          >{{ token.server }}</span
        >
        <span v-if="active" class="current">当前</span>
      </div>
      <TokenRemark
        :name="token.name"
        :value="token.remark"
        @save="emit('remark', $event)"
      />
    </div>

    <span class="status" :class="state.tone">{{ state.label }}</span>
    <div class="storage">
      <span>{{ permanent ? "长期有效" : "临时存储" }}</span>
      <n-button
        v-if="!permanent"
        type="primary"
        text
        size="small"
        title="升级为长期有效"
        @click="emit('upgrade')"
      >
        升级
      </n-button>
    </div>
    <dl v-if="card" class="details">
      <dt>Token</dt>
      <dd>
        <code>{{ maskToken(token.token) }}</code>
      </dd>
      <dt>创建时间</dt>
      <dd>{{ formatTokenTime(token.createdAt) }}</dd>
      <dt>最后使用</dt>
      <dd>{{ formatTokenTime(token.lastUsed) }}</dd>
    </dl>
    <div class="account-actions">
      <n-button
        :size="card ? 'medium' : 'small'"
        class="console"
        type="primary"
        secondary
        :loading="connecting"
        @click="emit('console')"
      >
        <template #icon>
          <NIcon><HomeOutline /></NIcon>
        </template>
        {{ card ? "进入控制台" : "控制台" }}
      </n-button>
      <n-button
        :size="card ? 'medium' : 'small'"
        :loading="refreshing"
        @click="emit('action', 'refresh')"
      >
        <template #icon>
          <NIcon><Refresh /></NIcon>
        </template>
        {{ card && !token.sourceUrl ? "重新获取" : "刷新" }}
      </n-button>
      <n-dropdown
        trigger="click"
        placement="bottom-end"
        :options="actions"
        @select="handleAction"
      >
        <n-button
          :size="card ? 'medium' : 'small'"
          quaternary
          circle
          :aria-label="`${token.name} 的更多操作`"
          title="更多操作"
          aria-haspopup="menu"
        >
          <template #icon>
            <NIcon><EllipsisHorizontal /></NIcon>
          </template>
        </n-button>
      </n-dropdown>
    </div>
    <n-alert v-if="error" type="error" class="login-error">{{ error }}</n-alert>
  </article>
</template>

<script setup>
import {
  ArrowDownOutline,
  ArrowUpOutline,
  Copy,
  Create,
  DownloadOutline,
  EllipsisHorizontal,
  HomeOutline,
  Refresh,
  SyncCircle,
  TrashBin,
} from "@vicons/ionicons5";
import { NIcon } from "naive-ui";
import { computed, h } from "vue";
import {
  connectionDisplay,
  formatTokenTime,
  isPermanentToken,
  maskToken,
} from "../tokenPresentation.js";
import TokenRemark from "./TokenRemark.vue";

const props = defineProps({
  token: { type: Object, required: true },
  status: String,
  authenticated: Boolean,
  error: String,
  active: Boolean,
  card: Boolean,
  checked: Boolean,
  canMoveUp: Boolean,
  canMoveDown: Boolean,
  selectionLocked: Boolean,
  connecting: Boolean,
  refreshing: Boolean,
});
const emit = defineEmits([
  "action",
  "check",
  "connect",
  "console",
  "move",
  "remark",
  "upgrade",
]);
const permanent = computed(() => isPermanentToken(props.token));
const state = computed(() =>
  connectionDisplay(props.status, props.authenticated),
);
const actionLabel = computed(() => {
  if (props.connecting || state.value.tone === "pending") return "请稍候";
  return props.status === "connected" ? "点击断开连接" : "点击连接";
});

function handleAction(key) {
  if (key === "up" || key === "down") emit("move", key === "up" ? -1 : 1);
  else emit("action", key);
}

const icon = (component) => () =>
  h(NIcon, null, { default: () => h(component) });
const actions = computed(() => [
  { label: "编辑", key: "edit", icon: icon(Create) },
  { label: "复制 Token", key: "copy", icon: icon(Copy) },
  { label: "下载 BIN", key: "download-bin", icon: icon(DownloadOutline) },
  props.token.importMethod === "url" && props.token.sourceUrl
    ? {
        label: "从 URL 刷新",
        key: "refresh-url",
        icon: icon(SyncCircle),
        disabled: props.refreshing,
      }
    : {
        label: "重新获取",
        key: "refresh",
        icon: icon(Refresh),
        disabled: props.refreshing,
      },
  { type: "divider" },
  {
    label: "上移",
    key: "up",
    icon: icon(ArrowUpOutline),
    disabled: !props.canMoveUp,
  },
  {
    label: "下移",
    key: "down",
    icon: icon(ArrowDownOutline),
    disabled: !props.canMoveDown,
  },
  { type: "divider" },
  {
    label: "删除",
    key: "delete",
    icon: icon(TrashBin),
    props: { style: { color: "var(--error-color)" } },
  },
]);
</script>
<style scoped>
.account {
  --online: #107346;
  --pending: #945300;
  --failed: #bf2641;
  display: grid;
  position: relative;
  isolation: isolate;
  align-items: center;
  column-gap: 14px;
  grid-template-columns: auto auto minmax(0, 1fr) 94px 112px auto;
  grid-template-areas: "check avatar identity status storage actions";
  padding: 12px 20px;
  background: var(--bg-primary);
  color: var(--text-primary);
  font-size: 14px;
  transition: background-color 150ms;
  scroll-margin-top: 90px;
}

:global([data-theme="dark"] .token-import-page .account) {
  --online: #73daaf;
  --pending: #ffcd84;
  --failed: #ffa0b1;
}

.account:hover,
.account.checked {
  background: color-mix(in srgb, var(--primary-color) 5%, var(--bg-primary));
}

.account.active {
  box-shadow: inset 3px 0 var(--primary-color);
}

.account-check {
  grid-area: check;
}
.avatar {
  display: grid;
  place-items: center;
  grid-area: avatar;
  border-radius: 50%;
  width: 36px;
  height: 36px;
  overflow: hidden;
  font-weight: 600;
  font-size: 16px;
  color: var(--primary-color);
  background: var(--primary-color-light);
}
.identity {
  grid-area: identity;
  min-width: 0;
}
.headline {
  display: flex;
  gap: 7px;
  align-items: center;
}
.connect,
.server {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  min-width: 0;
  text-align: left;
}
.connect {
  color: var(--text-primary);
  font-size: 16px;
  font-weight: 600;
  line-height: 1.55;
}

/* 整行的点击区域只属于连接按钮。其他操作是独立的控件。 */
.connect::after {
  content: "";
  position: absolute;
  inset: 0;
}
.connect:focus-visible::after {
  outline: 2px solid var(--primary-color);
  outline-offset: -3px;
  border-radius: 6px;
}
.account-check,
.remark,
.account-actions,
.storage :deep(button),
.login-error {
  position: relative;
  z-index: 1;
}
.server {
  flex-shrink: 0;
  max-width: 38%;
  padding: 1px 6px;
  border-radius: 4px;
  background: var(--bg-secondary);
  color: var(--text-secondary);
  font-size: 12px;
}
.current {
  flex-shrink: 0;
  color: var(--primary-color);
  font-size: 12px;
}
.status,
.storage,
.account-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--text-secondary);
  font-size: 13px;
}
.status {
  grid-area: status;
}
.status::before {
  content: "";
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: currentColor;
}
.status.offline::before {
  opacity: 0.65;
}
.status.online {
  color: var(--online);
}
.status.pending {
  color: var(--pending);
}
.status.error {
  color: var(--failed);
}
.storage {
  grid-area: storage;
}
.account-actions {
  grid-area: actions;
  flex-wrap: wrap;
}
.login-error {
  grid-column: 1 / -1;
  margin-top: 10px;
  overflow-wrap: anywhere;
}
.card {
  grid-template-columns: auto auto minmax(0, 1fr) auto;
  grid-template-areas:
    "check avatar identity identity"
    "status status status storage"
    "details details details details"
    "actions actions actions actions";
  padding: 18px;
  gap: 14px 10px;
  border: 1px solid var(--border-light);
  border-radius: 12px;
}
.card.active {
  border-color: var(--primary-color);
  box-shadow: none;
}
.details {
  grid-area: details;
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: 6px;
  padding-block: 12px;
  border-block: 1px solid var(--border-light);
  font-size: 13px;
  font-variant-numeric: tabular-nums;
}
.details dt {
  color: var(--text-secondary);
}
.details dd {
  text-align: right;
  overflow-wrap: anywhere;
}
.card .console {
  flex: 1;
}
.card .login-error {
  margin: 0;
}

@media (max-width: 820px) {
  .account:not(.card) {
    grid-template-columns: auto auto minmax(0, 1fr) auto;
    grid-template-areas:
      "check avatar identity identity"
      "check status status storage"
      "check actions actions actions";
    gap: 8px 10px;
    padding: 14px;
  }
  .account:not(.card) .console {
    flex: 1;
  }
  .account-check {
    align-self: start;
    margin-top: 14px;
  }
  .account-actions :deep(button) {
    min-height: 34px;
  }
  .account-actions :deep(.n-button--circle) {
    min-width: 34px;
  }
}
@media (max-width: 380px) {
  .account,
  .account.card {
    padding: 12px;
  }
  .account:not(.card) {
    grid-template-areas:
      "check avatar identity identity"
      "status status status storage"
      "actions actions actions actions";
  }
  .account-actions {
    gap: 5px;
  }
}
</style>
