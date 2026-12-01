<template>
  <header class="app-header" :class="{ 'app-header--root': isRootPage }">
    <div class="app-header__inner">
      <router-link to="/admin/dashboard" class="app-header__brand">
        <img src="/icons/xiaoxin-head.webp" alt="洋洋之王" />
        <span>洋洋之王</span>
      </router-link>

      <div class="app-header__title">
        <span class="app-header__page">{{ pageTitle }}</span>
        <span v-if="accountName" class="app-header__account">
          <i class="dot" :class="online ? 'on' : ''" />
          {{ accountName }}
        </span>
      </div>

      <div class="app-header__actions">
        <button
          class="app-header__icon"
          type="button"
          aria-label="切换主题"
          @click="toggleTheme"
        >
          <n-icon><Sunny v-if="isDark" /><Moon v-else /></n-icon>
        </button>
        <button
          class="app-header__icon"
          type="button"
          aria-label="更多"
          @click="$emit('more')"
        >
          <n-icon><EllipsisHorizontal /></n-icon>
        </button>
      </div>
    </div>
  </header>
</template>

<script setup>
import { EllipsisHorizontal, Moon, Sunny } from "@vicons/ionicons5";
import { computed } from "vue";
import { useRoute } from "vue-router";
import { useTheme } from "@/composables/useTheme";
import { selectedToken, useTokenStore } from "@/stores/tokenStore";

defineEmits(["more"]);

const route = useRoute();
const { isDark, toggleTheme } = useTheme();
const tokenStore = useTokenStore();

const ROOT_PATHS = [
  "/admin/dashboard",
  "/admin/game-features",
  "/admin/PushingLevels",
];
const isRootPage = computed(() => ROOT_PATHS.includes(route.path));
const pageTitle = computed(() => route.meta?.title || "洋洋之王");
const accountName = computed(() => selectedToken.value?.name || "");
const online = computed(() => {
  const id = selectedToken.value?.id;
  if (!id) return false;
  return tokenStore.wsConnections?.[id]?.status === "connected";
});
</script>

<style scoped lang="scss">
.app-header {
  position: sticky;
  top: 0;
  z-index: calc(var(--z-sticky) + 5);
  padding-top: env(safe-area-inset-top, 0px);
  background: color-mix(in srgb, var(--app-surface) 82%, transparent);
  backdrop-filter: saturate(180%) blur(18px);
  -webkit-backdrop-filter: saturate(180%) blur(18px);
  border-bottom: 0.5px solid var(--app-separator);
  transition: background 0.25s ease;
}

.app-header__inner {
  height: 52px;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 0 12px 0 14px;
}

.app-header__brand {
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--app-text);
  font-size: 15px;
  font-weight: 600;
  letter-spacing: 0.4px;
  text-decoration: none;
  flex-shrink: 0;

  img {
    width: 26px;
    height: 26px;
    border-radius: 8px;
    object-fit: cover;
  }
}

.app-header__title {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  line-height: 1.15;

  .app-header__page {
    font-size: 16px;
    font-weight: 600;
    color: var(--app-text);
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .app-header__account {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    margin-top: 1px;
    font-size: 11px;
    color: var(--app-text-2);
    max-width: 150px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
}

.dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: #c9ced6;
  flex-shrink: 0;

  &.on {
    background: #34c759;
    box-shadow: 0 0 0 2px rgba(52, 199, 89, 0.18);
  }
}

.app-header__actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.app-header__icon {
  width: 34px;
  height: 34px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 11px;
  background: var(--app-surface-2);
  color: var(--app-text-2);
  font-size: 17px;
  transition:
    transform 0.12s ease,
    background 0.15s ease;

  &:active {
    transform: scale(0.93);
    background: var(--app-surface-3);
  }
}
</style>
