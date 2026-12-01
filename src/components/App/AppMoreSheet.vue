<template>
  <div class="app-sheet-root">
    <transition name="fade">
      <div
        v-if="show"
        class="app-sheet__backdrop"
        @click="close"
        aria-hidden="true"
      />
    </transition>
    <transition name="sheet">
      <div v-if="show" class="app-sheet" role="dialog" aria-modal="true">
        <div class="app-sheet__handle" />

        <!-- 账号切换 -->
        <section class="app-sheet__section">
          <div class="app-sheet__section-head">
            <span>账号</span>
            <router-link to="/tokens" class="app-sheet__link" @click="close">
              管理账号
              <n-icon><ChevronForward /></n-icon>
            </router-link>
          </div>
          <div class="account-strip">
            <button
              v-for="token in tokens"
              :key="token.id"
              type="button"
              class="account-chip"
              :class="{ on: token.id === currentId }"
              @click="switchAccount(token.id)"
            >
              <img :src="token.avatar || '/icons/xiaoyugan.png'" alt="" />
              <span>{{ token.name }}</span>
            </button>
            <router-link to="/tokens" class="account-chip add" @click="close">
              <n-icon><Add /></n-icon>
              <span>添加</span>
            </router-link>
          </div>
        </section>

        <!-- 功能入口 -->
        <section class="app-sheet__section">
          <div class="app-sheet__section-head"><span>功能</span></div>
          <div class="feature-grid">
            <button
              v-for="item in features"
              :key="item.to"
              type="button"
              class="feature-grid__item"
              @click="go(item.to)"
            >
              <span class="feature-grid__icon" :style="{ background: item.bg }">
                <n-icon size="20"><component :is="item.icon" /></n-icon>
              </span>
              <span class="feature-grid__label">{{ item.label }}</span>
            </button>
          </div>
        </section>

        <button type="button" class="app-sheet__danger" @click="logout">
          <n-icon size="18"><LogOut /></n-icon>
          清除所有 Token 并退出
        </button>

        <button type="button" class="app-sheet__cancel" @click="close">
          取消
        </button>
        <div class="app-sheet__safearea" />
      </div>
    </transition>
  </div>
</template>

<script setup>
import {
  Add,
  Archive,
  ChatbubbleEllipsesSharp,
  ChevronForward,
  DocumentText,
  Home,
  Layers,
  LockOpen,
  LogOut,
  Settings,
} from "@vicons/ionicons5";
import { useMessage } from "naive-ui";
import { computed } from "vue";
import { useRouter } from "vue-router";
import {
  gameTokens,
  selectedTokenId,
  useTokenStore,
} from "@/stores/tokenStore";
import { isNowInLegionWarTime } from "@/utils/clubBattleUtils";

const props = defineProps({ show: { type: Boolean, default: false } });
void props;
const emit = defineEmits(["update:show"]);

const router = useRouter();
const message = useMessage();
const tokenStore = useTokenStore();

const tokens = computed(() => gameTokens.value || []);
const currentId = computed(() => selectedTokenId.value);

const allFeatures = computed(() => [
  {
    to: "/admin/batch-daily-tasks",
    label: "批量日常",
    icon: Layers,
    bg: "rgba(91,110,245,.14)",
  },
  {
    to: "/admin/daily-tasks",
    label: "日常任务",
    icon: Settings,
    bg: "rgba(52,199,89,.14)",
  },
  {
    to: "/admin/backup",
    label: "备份恢复",
    icon: Archive,
    bg: "rgba(255,159,10,.16)",
  },
  {
    to: "/admin/message-test",
    label: "消息测试",
    icon: ChatbubbleEllipsesSharp,
    bg: "rgba(120,90,220,.14)",
  },
  ...(isNowInLegionWarTime()
    ? [
        {
          to: "/admin/legion-war",
          label: "实时盐场",
          icon: LockOpen,
          bg: "rgba(255,69,58,.14)",
        },
      ]
    : []),
  {
    to: "/admin/profile",
    label: "个人设置",
    icon: Settings,
    bg: "rgba(10,132,255,.14)",
  },
  {
    to: "/changelog",
    label: "更新日志",
    icon: DocumentText,
    bg: "rgba(142,142,147,.16)",
  },
  { to: "/", label: "官网首页", icon: Home, bg: "rgba(90,200,250,.16)" },
]);
const features = computed(() => allFeatures.value);

const close = () => emit("update:show", false);

const go = (to) => {
  close();
  router.push(to);
};

const switchAccount = (id) => {
  tokenStore.selectToken(id);
  message.success("已切换账号");
  close();
};

const logout = async () => {
  close();
  await tokenStore.clearAllTokens();
  message.success("已清除所有 Token");
  router.push("/tokens");
};
</script>

<style scoped lang="scss">
.app-sheet-root {
  position: fixed;
  inset: 0;
  z-index: calc(var(--z-modal) + 5);
  pointer-events: none;
}

.app-sheet__backdrop {
  position: absolute;
  inset: 0;
  background: rgba(0, 0, 0, 0.42);
  pointer-events: auto;
}

.app-sheet {
  position: absolute;
  left: 50%;
  bottom: 0;
  transform: translateX(-50%);
  width: 100%;
  max-width: 560px;
  background: var(--app-surface-2);
  border-radius: 22px 22px 0 0;
  padding: 6px 14px 0;
  pointer-events: auto;
  box-shadow: 0 -12px 40px rgba(0, 0, 0, 0.18);
  max-height: 86vh;
  overflow-y: auto;
}

.app-sheet__handle {
  width: 36px;
  height: 4px;
  border-radius: 2px;
  background: var(--app-text-3);
  opacity: 0.5;
  margin: 6px auto 10px;
}

.app-sheet__section {
  background: var(--app-surface);
  border-radius: 16px;
  padding: 12px;
  margin-bottom: 10px;
}

.app-sheet__section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 13px;
  color: var(--app-text-2);
  margin-bottom: 10px;
  padding: 0 2px;
}

.app-sheet__link {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  font-size: 13px;
  color: var(--app-accent-solid);
  text-decoration: none;
}

.account-strip {
  display: flex;
  gap: 10px;
  overflow-x: auto;
  padding-bottom: 2px;
  scrollbar-width: none;

  &::-webkit-scrollbar {
    display: none;
  }
}

.account-chip {
  flex: 0 0 auto;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  width: 62px;
  padding: 6px 0;
  border-radius: 14px;
  background: var(--app-surface-2);
  border: 1.5px solid transparent;
  font-size: 11px;
  color: var(--app-text-2);

  img {
    width: 38px;
    height: 38px;
    border-radius: 12px;
    object-fit: cover;
  }

  span {
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &.on {
    border-color: var(--app-accent-solid);
    background: var(--app-accent-soft);
    color: var(--app-accent-solid);
    font-weight: 600;
  }

  &.add {
    justify-content: center;
    border-style: dashed;
    border-color: var(--app-separator-strong);
    color: var(--app-text-3);
    font-size: 18px;

    span {
      font-size: 11px;
    }
  }
}

.feature-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 14px 6px;
}

.feature-grid__item {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 7px;
  background: transparent;
  font-size: 12px;
  color: var(--app-text);
  transition: transform 0.12s ease;

  &:active {
    transform: scale(0.94);
  }
}

.feature-grid__icon {
  width: 48px;
  height: 48px;
  border-radius: 15px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--app-text);
}

.feature-grid__label {
  white-space: nowrap;
}

.app-sheet__danger {
  width: 100%;
  height: 50px;
  border-radius: 16px;
  background: var(--app-surface);
  color: #ff453a;
  font-size: 15px;
  font-weight: 500;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  margin-bottom: 8px;
}

.app-sheet__cancel {
  width: 100%;
  height: 50px;
  border-radius: 16px;
  background: var(--app-surface);
  font-size: 16px;
  font-weight: 600;
  color: var(--app-text);
  margin-bottom: 4px;
}

.app-sheet__safearea {
  height: calc(8px + env(safe-area-inset-bottom, 0px));
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.22s ease;
}
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}

.sheet-enter-active,
.sheet-leave-active {
  transition: transform 0.28s cubic-bezier(0.32, 0.72, 0, 1);
}
.sheet-enter-from,
.sheet-leave-to {
  transform: translate(-50%, 100%);
}
</style>
