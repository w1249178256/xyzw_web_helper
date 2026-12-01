<template>
  <div class="app-shell">
    <AppHeader @more="moreOpen = true" />

    <main class="app-content">
      <router-view v-slot="{ Component }">
        <transition name="page" mode="out-in">
          <component :is="Component" />
        </transition>
      </router-view>
    </main>

    <AppTabBar :more-open="moreOpen" @more="moreOpen = true" />
    <AppMoreSheet v-model:show="moreOpen" />
  </div>
</template>

<script setup>
import { ref } from "vue";
import AppHeader from "@/components/App/AppHeader.vue";
import AppMoreSheet from "@/components/App/AppMoreSheet.vue";
import AppTabBar from "@/components/App/AppTabBar.vue";

const moreOpen = ref(false);
</script>

<style scoped lang="scss">
.app-shell {
  min-height: 100dvh;
  display: flex;
  flex-direction: column;
  background: var(--app-bg);
}

.app-content {
  flex: 1;
  width: 100%;
  max-width: 720px;
  margin: 0 auto;
  padding-bottom: calc(76px + env(safe-area-inset-bottom, 0px));
}

@media (min-width: 768px) {
  .app-content {
    padding-bottom: calc(110px + env(safe-area-inset-bottom, 0px));
  }
}

/* 页面切换动画 */
.page-enter-active,
.page-leave-active {
  transition:
    opacity 0.18s ease,
    transform 0.22s cubic-bezier(0.32, 0.72, 0, 1);
}

.page-enter-from {
  opacity: 0;
  transform: translateY(8px) scale(0.995);
}

.page-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}
</style>
