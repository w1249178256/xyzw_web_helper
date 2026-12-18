<template>
  <main class="profile-page">
    <div class="settings-panel">
      <h1>个人设置</h1>
      <section>
        <h2>外观</h2>
        <p>主题偏好保存在此浏览器中。</p>
        <n-radio-group
          :value="preference"
          aria-label="主题"
          @update:value="setTheme"
        >
          <n-radio-button
            v-for="option in options"
            :key="option.value"
            :value="option.value"
            >{{ option.label }}</n-radio-button
          >
        </n-radio-group>
      </section>
      <section>
        <h2>账号与数据</h2>
        <router-link
          v-for="item in links"
          :key="item.name"
          :to="{ name: item.name }"
        >
          <span
            ><strong>{{ item.label }}</strong
            ><small>{{ item.summary }}</small></span
          ><n-icon size="18"><ChevronForward /></n-icon>
        </router-link>
      </section>
      <section>
        <details @toggle="legacyOpen = $event.target.open">
          <summary>旧版数据管理</summary>
          <p>仅用于查看和维护旧版本保存的数据。当前账号请前往账号管理。</p>
          <LegacyManager v-if="legacyOpen" />
        </details>
      </section>
    </div>
  </main>
</template>
<script setup>
import { ChevronForward } from "@vicons/ionicons5";
import { defineAsyncComponent, ref } from "vue";
import { useTheme } from "@/composables/useTheme";
const LegacyManager = defineAsyncComponent(
  () => import("@/components/TokenManager.vue"),
);
const legacyOpen = ref(false);
const { preference, setTheme } = useTheme();
const options = [
  { value: "auto", label: "跟随系统" },
  { value: "light", label: "浅色" },
  { value: "dark", label: "深色" },
];
const links = [
  { name: "TokenImport", label: "账号管理", summary: "添加、切换和整理账号" },
  {
    name: "BackupRestore",
    label: "备份恢复",
    summary: "导出账号与配置，或从备份文件恢复",
  },
  {
    name: "Changelog",
    label: "更新日志",
    summary: "查看各版本的功能和修复记录",
  },
];
</script>
<style scoped>
.profile-page {
  padding: clamp(20px, 4vw, 52px) 16px;
  min-height: calc(100dvh - 65px);
  background: var(--bg-secondary);
}
.settings-panel {
  max-width: 760px;
  margin: auto;
  display: grid;
  gap: 18px;
  grid-template-columns: minmax(0, 1fr);
}
h1 {
  font-size: 26px;
  font-weight: 700;
}
h2,
summary {
  font-size: 17px;
  font-weight: 600;
}
summary {
  cursor: pointer;
}
section {
  padding: clamp(16px, 3vw, 26px);
  border-radius: 16px;
  border: 1px solid var(--border-light);
  background: var(--bg-primary);
}
p,
small {
  display: block;
  color: var(--text-secondary);
  font-size: 14px;
  margin: 6px 0 18px;
}
small {
  margin: 4px 0 0;
}
a {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 16px 0;
  color: var(--text-primary);
}
a:hover {
  color: var(--primary-color);
}
a + a {
  border-top: 1px solid var(--border-light);
}
a:last-child {
  padding-bottom: 0;
}
</style>
