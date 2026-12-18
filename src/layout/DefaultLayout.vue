<template>
  <header class="app-header">
    <div class="bar">
      <button
        class="open-menu"
        type="button"
        aria-label="打开导航"
        :aria-expanded="drawerOpen"
        @click="drawerOpen = true"
      >
        <n-icon size="24"><MenuOutline /></n-icon>
      </button>
      <router-link class="brand" to="/admin/dashboard"
        ><img
          src="/icons/xiaoyugan.png"
          alt=""
          width="34"
          height="34"
        />XYZW</router-link
      >
      <nav class="desktop" aria-label="主导航">
        <router-link
          v-for="item in primary"
          :key="item.name"
          :to="{ name: item.name }"
          class="nav-link"
          >{{ item.meta.title }}</router-link
        >
        <n-dropdown trigger="click" :options="moreOptions" @select="navigate"
          ><button
            type="button"
            class="nav-link"
            :class="{ 'router-link-active': inMore }"
          >
            {{ inMore ? route.meta.title : "更多"
            }}<n-icon><ChevronDown /></n-icon></button
        ></n-dropdown>
      </nav>
      <div class="actions">
        <ThemeToggle />
        <n-dropdown trigger="click" :options="userOptions" @select="navigate">
          <button type="button" class="account" aria-label="账号菜单">
            <img
              :src="account?.avatar || '/icons/xiaoyugan.png'"
              alt=""
              width="28"
              height="28"
            /><span>{{ account?.name || "未选择账号" }}</span
            ><n-icon><ChevronDown /></n-icon>
          </button>
        </n-dropdown>
      </div>
    </div>
  </header>
  <n-drawer v-model:show="drawerOpen" placement="left" width="min(288px, 88vw)">
    <n-drawer-content title="XYZW" closable>
      <nav aria-label="移动导航" class="mobile">
        <router-link
          v-for="item in pages"
          :key="item.name"
          :to="{ name: item.name }"
          class="nav-link"
          @click="drawerOpen = false"
          ><n-icon size="19"><component :is="icons[item.name]" /></n-icon
          >{{ item.meta.title }}</router-link
        >
      </nav>
    </n-drawer-content>
  </n-drawer>
  <router-view />
</template>
<script setup>
import {
  ArchiveOutline,
  ChatboxOutline,
  CheckmarkCircleOutline,
  ChevronDown,
  CubeOutline,
  GridOutline,
  LayersOutline,
  MenuOutline,
  PeopleOutline,
  RocketOutline,
  SettingsOutline,
  TrophyOutline,
} from "@vicons/ionicons5";
import { useNow } from "@vueuse/core";
import { useDialog, useMessage } from "naive-ui";
import { computed, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import { adminPages, routes } from "@/router/routes";
import { useTokenStore } from "@/stores/tokenStore";
import { isNowInLegionWarTime } from "@/utils/legionCalendar";
const store = useTokenStore();
const account = computed(() => store.selectedToken);
const route = useRoute();
const router = useRouter();
const dialog = useDialog();
const message = useMessage();
const drawerOpen = ref(false);
const icons = {
  Dashboard: GridOutline,
  GameFeatures: CubeOutline,
  TokenImport: PeopleOutline,
  DailyTasks: CheckmarkCircleOutline,
  BatchDailyTasks: LayersOutline,
  PushingLevels: RocketOutline,
  LegionWar: TrophyOutline,
  BackupRestore: ArchiveOutline,
  MessageTest: ChatboxOutline,
  Profile: SettingsOutline,
};
const accountPage = routes.find((item) => item.name === "TokenImport");
const allPages = [...adminPages, accountPage];
const primaryNames = [
  "Dashboard",
  "GameFeatures",
  "TokenImport",
  "DailyTasks",
  "BatchDailyTasks",
  "PushingLevels",
];
const primary = primaryNames.map((name) =>
  allPages.find((item) => item.name === name),
);
const now = useNow({ interval: 10000 });
const warOpen = computed(() => isNowInLegionWarTime(now.value));
const more = computed(() =>
  allPages.filter(
    (item) =>
      !primaryNames.includes(item.name) &&
      (item.name !== "LegionWar" || warOpen.value),
  ),
);
const pages = computed(() => [...primary, ...more.value]);
const inMore = computed(() =>
  more.value.some((item) => item.name === route.name),
);
const moreOptions = computed(() =>
  more.value.map(({ name, meta }) => ({ key: name, label: meta.title })),
);
const userOptions = [
  { key: "Profile", label: "个人设置" },
  { key: "TokenImport", label: "账号管理" },
  { type: "divider" },
  { key: "clear", label: "清空本机账号" },
];
function navigate(key) {
  if (key !== "clear") return router.push({ name: key });
  dialog.warning({
    title: "清空本机账号？",
    content: `将断开连接并移除当前浏览器中保存的 ${store.gameTokens.length} 个账号及其登录数据。请先确认已备份。`,
    positiveText: "确认清空",
    negativeText: "取消",
    onPositiveClick: async () => {
      try {
        await store.clearAllTokens();
        message.success("已清空本机账号");
        await router.replace({ name: "TokenImport" });
      } catch {
        message.error("清空失败，请重新检查本机账号。");
        return false;
      }
    },
  });
}
</script>
<style scoped>
.app-header {
  position: sticky;
  top: 0;
  z-index: var(--z-sticky);
  background: var(--bg-primary);
  border-bottom: 1px solid var(--border-light);
}
.bar,
.brand,
.desktop,
.nav-link,
.actions,
.account,
.open-menu {
  display: flex;
  align-items: center;
}
.bar {
  max-width: 1440px;
  margin: auto;
  padding: 0 28px;
  gap: 32px;
  height: 64px;
}
.brand {
  font-size: 20px;
  letter-spacing: 0.03em;
  font-weight: 800;
  color: var(--text-primary);
  gap: 9px;
}
.desktop {
  gap: 4px;
}
.nav-link,
.account,
.open-menu {
  color: var(--text-secondary);
  gap: 6px;
  white-space: nowrap;
  border-radius: 9px;
  font-size: 14px;
  font-weight: 500;
  padding: 10px 12px;
}
.nav-link.router-link-active,
.nav-link:hover,
.account:hover,
.open-menu:hover {
  color: var(--primary-color);
  background: var(--primary-color-light);
}
.actions {
  margin-left: auto;
  gap: 8px;
  min-width: 0;
}
.account {
  padding: 6px;
  min-width: 0;
  gap: 8px;
}
.account img {
  border-radius: 50%;
  object-fit: cover;
}
.account span {
  max-width: 126px;
  overflow: hidden;
  text-overflow: ellipsis;
}
.mobile {
  display: grid;
  gap: 6px;
}
.mobile .nav-link {
  gap: 12px;
  padding: 12px;
  font-size: 16px;
}
.open-menu {
  display: none;
}
@media (max-width: 1080px) {
  .desktop {
    display: none;
  }
  .open-menu {
    display: flex;
    padding: 6px;
  }
  .bar {
    gap: 10px;
    height: 58px;
    padding: 0 16px;
  }
  .brand {
    font-size: 17px;
  }
}
@media (max-width: 520px) {
  .account span,
  .brand img {
    display: none;
  }
  .bar {
    padding: 0 12px;
  }
}
</style>
