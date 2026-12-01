<template>
  <nav class="app-tabbar" role="tablist">
    <router-link
      v-for="tab in tabs"
      :key="tab.to"
      :to="tab.to"
      class="app-tabbar__item"
      :class="{ active: isActive(tab) }"
      role="tab"
    >
      <span class="app-tabbar__icon">
        <n-icon size="22"><component :is="tab.icon" /></n-icon>
      </span>
      <span class="app-tabbar__label">{{ tab.label }}</span>
    </router-link>

    <button
      type="button"
      class="app-tabbar__item"
      :class="{ active: moreOpen }"
      role="tab"
      @click="$emit('more')"
    >
      <span class="app-tabbar__icon">
        <n-icon size="22"><EllipsisHorizontal /></n-icon>
      </span>
      <span class="app-tabbar__label">更多</span>
    </button>
  </nav>
</template>

<script setup>
import {
  ArrowUpCircle,
  Cube,
  EllipsisHorizontal,
  Home,
  PersonCircle,
} from "@vicons/ionicons5";
import { useRoute } from "vue-router";

defineProps({ moreOpen: { type: Boolean, default: false } });
defineEmits(["more"]);

const route = useRoute();

const tabs = [
  { to: "/admin/dashboard", label: "首页", icon: Home, match: ["/admin/dashboard"] },
  { to: "/admin/game-features", label: "游戏", icon: Cube, match: ["/admin/game-features"] },
  { to: "/tokens", label: "账号", icon: PersonCircle, match: ["/tokens"] },
  {
    to: "/admin/PushingLevels",
    label: "推关",
    icon: ArrowUpCircle,
    match: ["/admin/PushingLevels"],
  },
];

const isActive = (tab) => tab.match.includes(route.path);
</script>

<style scoped lang="scss">
.app-tabbar {
  position: fixed;
  left: 50%;
  bottom: 0;
  transform: translateX(-50%);
  width: 100%;
  max-width: 720px;
  display: flex;
  align-items: stretch;
  padding: 6px 8px calc(6px + env(safe-area-inset-bottom, 0px));
  background: color-mix(in srgb, var(--app-surface) 88%, transparent);
  backdrop-filter: saturate(180%) blur(20px);
  -webkit-backdrop-filter: saturate(180%) blur(20px);
  border-top: 0.5px solid var(--app-separator);
  z-index: calc(var(--z-fixed) + 10);
}

.app-tabbar__item {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 3px;
  padding: 4px 0 2px;
  border-radius: 14px;
  color: var(--app-text-2);
  text-decoration: none;
  font-size: 11px;
  line-height: 1;
  background: transparent;
  transition:
    color 0.16s ease,
    transform 0.12s ease;

  &:active {
    transform: scale(0.9);
  }

  &.active {
    color: var(--app-accent-solid);
    font-weight: 600;
  }
}

.app-tabbar__item.active .app-tabbar__icon {
  background: var(--app-accent-soft);
}

.app-tabbar__icon {
  width: 38px;
  height: 30px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 10px;
  transition: background 0.18s ease;
}

.app-tabbar__label {
  white-space: nowrap;
}

@media (min-width: 768px) {
  .app-tabbar {
    width: auto;
    min-width: 460px;
    bottom: 18px;
    border-radius: 26px;
    border: 0.5px solid var(--app-separator);
    box-shadow: var(--app-shadow-float);
    padding: 6px 10px;
  }
}
</style>
