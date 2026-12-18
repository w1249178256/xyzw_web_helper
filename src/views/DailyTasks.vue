<template>
  <section class="daily-page" aria-labelledby="daily-title">
    <header>
      <h1 id="daily-title">日常任务</h1>
      <p>查看单个账号的每日进度，按当前设置补齐未完成的任务。</p>
    </header>

    <div class="account-panel">
      <div role="status">
        <h2>{{ account ? account.name || "当前账号" : "未选择账号" }}</h2>
        <p v-if="!account">请前往账号管理，选择要查看的账号。</p>
        <p v-else-if="!connected">
          当前账号未连接。可以先调整任务设置，再到游戏功能页连接账号。
        </p>
        <p v-else>已连接。请先核对任务设置，点击“一键补差”后才会执行任务。</p>
      </div>
      <nav aria-label="日常任务相关页面">
        <router-link to="/tokens">账号管理</router-link>
        <router-link to="/admin/game-features">游戏功能</router-link>
        <router-link to="/admin/batch-daily-tasks">批量日常</router-link>
      </nav>
    </div>

    <DailyTaskStatus v-if="account" />
  </section>
</template>

<script setup>
import { computed } from "vue";
import DailyTaskStatus from "@/components/Daily/DailyTaskStatus.vue";
import { useTokenStore } from "@/stores/tokenStore";

const tokenStore = useTokenStore();
const account = computed(() => tokenStore.selectedToken);
const connected = computed(
  () =>
    account.value &&
    tokenStore.getWebSocketStatus(account.value.id) === "connected",
);
</script>

<style scoped>
.daily-page {
  display: grid;
  gap: var(--spacing-lg);
  max-width: 840px;
  margin: 0 auto;
  padding: var(--spacing-lg);
  color: var(--text-primary);
  overflow-wrap: anywhere;
}

h1,
h2,
p {
  margin: 0;
}

h1 {
  font-size: var(--font-size-2xl);
}

h2 {
  font-size: var(--font-size-lg);
}

p {
  margin-top: var(--spacing-xs);
  color: var(--text-secondary);
  line-height: var(--line-height-relaxed);
}

.account-panel {
  display: grid;
  gap: var(--spacing-md);
  padding: var(--spacing-lg);
  background: var(--bg-primary);
  border: 1px solid var(--border-light);
  border-radius: var(--border-radius-large);
}

nav {
  display: flex;
  flex-wrap: wrap;
  gap: var(--spacing-sm);
}

a {
  padding: var(--spacing-sm) var(--spacing-md);
  color: var(--primary-color);
  background: var(--primary-color-light);
  border-radius: var(--border-radius-medium);
  font-size: var(--font-size-sm);
  text-decoration: none;
}

a:hover,
a:focus-visible {
  text-decoration: underline;
}

@media (max-width: 640px) {
  .daily-page {
    padding: var(--spacing-sm);
    gap: var(--spacing-md);
  }

  .account-panel {
    padding: var(--spacing-md);
  }

  a {
    flex: 1 0 auto;
    padding-inline: var(--spacing-sm);
    text-align: center;
  }
}
</style>
