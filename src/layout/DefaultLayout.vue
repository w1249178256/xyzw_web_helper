<template>
  <div class="default-layout">
    <!-- 顶部导航 -->
    <nav class="dashboard-nav">
      <div class="nav-container">
        <div class="nav-brand">
          <img src="/icons/xiaoyugan.png" alt="XYZW" class="brand-logo" />
          <div class="brand-toggle" @click="isMobileMenuOpen = true">
            <n-icon>
              <Menu />
            </n-icon>
            <span class="brand-text">XYZW 控制台</span>
          </div>
        </div>

        <div class="nav-menu">
          <router-link
            to="/admin/dashboard"
            class="nav-item"
            active-class="active"
          >
            <n-icon>
              <Home />
            </n-icon>
            <span>首页</span>
          </router-link>
          <router-link
            to="/admin/game-features"
            class="nav-item"
            active-class="active"
          >
            <n-icon>
              <Cube />
            </n-icon>
            <span>游戏功能</span>
          </router-link>
          <router-link to="/tokens" class="nav-item" active-class="active">
            <n-icon>
              <PersonCircle />
            </n-icon>
            <span>Token管理</span>
          </router-link>
          <router-link
            to="/admin/batch-daily-tasks"
            class="nav-item"
            active-class="active"
          >
            <n-icon>
              <Layers />
            </n-icon>
            <span>批量日常</span>
          </router-link>
          <router-link
            v-if="authStore.isAdmin"
            to="/admin/PushingLevels"
            class="nav-item"
            active-class="active"
          >
            <n-icon>
              <ArrowUpCircle />
            </n-icon>
            <span>主线推关</span>
          </router-link>
          <router-link
            to="/admin/Link-Games"
            class="nav-item"
            active-class="active"
          >
            <n-icon><GameController /></n-icon>
            <span>在线游戏</span>
          </router-link>
          <router-link
            to="/admin/message-test"
            class="nav-item"
            active-class="active"
          >
            <n-icon>
              <ChatbubbleEllipsesSharp />
            </n-icon>
            <span>消息测试</span>
          </router-link>
          <router-link
            to="/admin/nightmare-lab"
            class="nav-item"
            active-class="active"
          >
            <n-icon>
              <ArrowUpCircle />
            </n-icon>
            <span>十殿组队</span>
          </router-link>
          <!-- Full backup / restore entry -->
          <router-link
            to="/admin/legion-war"
            class="nav-item"
            active-class="active"
            v-if="isNowInLegionWarTime()"
          >
            <n-icon>
              <LockOpen />
            </n-icon>
            <span>实时盐场</span>
          </router-link>
          <n-dropdown
            trigger="click"
            placement="bottom-end"
            :options="moreNavOptions"
            @select="handleMoreNav"
          >
            <span class="nav-item more-nav">
              <n-icon><Menu /></n-icon>
              <span>更多</span>
            </span>
          </n-dropdown>
          <button
            v-if="!authStore.authDisabled"
            type="button"
            class="nav-item nav-logout"
            :title="`当前账号：${authStore.user?.username || ''}`"
            @click="onLogout"
          >
            <n-icon>
              <LogOut />
            </n-icon>
            <span>退出登录</span>
          </button>
        </div>

        <div class="nav-user">
          <!-- 主题切换按钮 -->
          <ThemeToggle />

          <n-dropdown :options="userMenuOptions" @select="handleUserAction">
            <div class="user-info">
              <n-avatar
                :src="selectedToken?.avatar || '/icons/xiaoyugan.png'"
                size="medium"
                fallback-src="/icons/xiaoyugan.png"
              />
              <span class="username">{{
                selectedToken?.name || "未选择Token"
              }}</span>
              <n-icon>
                <ChevronDown />
              </n-icon>
            </div>
          </n-dropdown>
        </div>
      </div>
    </nav>
    <n-drawer
      v-model:show="isMobileMenuOpen"
      placement="left"
      style="width: 260px"
    >
      <div class="drawer-menu">
        <router-link
          to="/admin/dashboard"
          class="drawer-item"
          @click="isMobileMenuOpen = false"
        >
          <n-icon>
            <Home />
          </n-icon>
          <span>首页</span>
        </router-link>
        <router-link
          to="/admin/game-features"
          class="drawer-item"
          @click="isMobileMenuOpen = false"
        >
          <n-icon>
            <Cube />
          </n-icon>
          <span>游戏功能</span>
        </router-link>
        <router-link
          to="/tokens"
          class="drawer-item"
          @click="isMobileMenuOpen = false"
        >
          <n-icon>
            <PersonCircle />
          </n-icon>
          <span>Token管理</span>
        </router-link>
        <router-link
          to="/admin/daily-tasks"
          class="drawer-item"
          @click="isMobileMenuOpen = false"
        >
          <n-icon>
            <Settings />
          </n-icon>
          <span>任务管理</span>
        </router-link>
        <router-link
          to="/admin/batch-daily-tasks"
          class="drawer-item"
          @click="isMobileMenuOpen = false"
        >
          <n-icon>
            <Layers />
          </n-icon>
          <span>批量日常</span>
        </router-link>
        <router-link
          v-if="authStore.isAdmin"
          to="/admin/PushingLevels"
          class="drawer-item"
          @click="isMobileMenuOpen = false"
        >
          <n-icon>
            <ArrowUpCircle />
          </n-icon>
          <span>主线推关</span>
        </router-link>
        <router-link
          to="/admin/Link-Games"
          class="drawer-item"
          @click="isMobileMenuOpen = false"
        >
          <n-icon><GameController /></n-icon>
          <span>在线游戏</span>
        </router-link>
        <router-link
          to="/admin/game-cocos"
          class="drawer-item"
          @click="isMobileMenuOpen = false"
        >
          <n-icon><GameController /></n-icon>
          <span>在线游戏（Cocos）</span>
        </router-link>
        <router-link
          to="/admin/game-custom"
          class="drawer-item"
          @click="isMobileMenuOpen = false"
        >
          <n-icon><GameController /></n-icon>
          <span>在线游戏（自建）</span>
        </router-link>
        <router-link
          to="/admin/game-debug"
          class="drawer-item"
          @click="isMobileMenuOpen = false"
        >
          <n-icon><GameController /></n-icon>
          <span>功能调试</span>
        </router-link>
        <router-link
          to="/admin/message-test"
          class="drawer-item"
          @click="isMobileMenuOpen = false"
        >
          <n-icon>
            <ChatbubbleEllipsesSharp />
          </n-icon>
          <span>消息测试</span>
        </router-link>
        <router-link
          to="/admin/nightmare-lab"
          class="drawer-item"
          @click="isMobileMenuOpen = false"
        >
          <n-icon>
            <ArrowUpCircle />
          </n-icon>
          <span>十殿组队</span>
        </router-link>
        <router-link
          to="/admin/backup"
          class="drawer-item"
          @click="isMobileMenuOpen = false"
        >
          <n-icon>
            <Archive />
          </n-icon>
          <span>备份恢复</span>
        </router-link>
        <router-link
          to="/admin/legion-war"
          class="nav-item"
          active-class="active"
          v-if="isNowInLegionWarTime()"
        >
          <n-icon>
            <LockOpen />
          </n-icon>
          <span>实时盐场</span>
        </router-link>
        <router-link
          v-if="!authStore.authDisabled"
          to="/admin/profile"
          class="drawer-item"
          @click="isMobileMenuOpen = false"
        >
          <n-icon>
            <Settings />
          </n-icon>
          <span>个人设置</span>
        </router-link>
        <router-link
          v-if="authStore.isAdmin"
          to="/admin/users"
          class="drawer-item"
          @click="isMobileMenuOpen = false"
        >
          <n-icon>
            <People />
          </n-icon>
          <span>用户管理</span>
        </router-link>
        <button
          v-if="!authStore.authDisabled"
          type="button"
          class="drawer-item drawer-logout"
          @click="handleMobileLogout"
        >
          <n-icon>
            <LogOut />
          </n-icon>
          <span>退出登录</span>
        </button>
      </div>
    </n-drawer>
    <div class="main">
      <router-view />
    </div>

    <ChangePasswordModal v-model:show="showChangePassword" />
  </div>
</template>

<script setup>
import {
  Archive,
  ArrowUpCircle,
  ChatbubbleEllipsesSharp,
  ChevronDown,
  Cube,
  GameController,
  Home,
  Layers,
  LockOpen,
  LogOut,
  Menu,
  People,
  PersonCircle,
  Settings,
} from "@vicons/ionicons5";
import { useMessage } from "naive-ui";
import { computed, ref } from "vue";

import { useRouter } from "vue-router";
import ThemeToggle from "@/components/Common/ThemeToggle.vue";
import ChangePasswordModal from "@/components/User/ChangePasswordModal.vue";
import { useAuthStore } from "@/stores/auth";
import { selectedToken, useTokenStore } from "@/stores/tokenStore";
import { isNowInLegionWarTime } from "@/utils/clubBattleUtils";

const tokenStore = useTokenStore();
const authStore = useAuthStore();
const router = useRouter();
/** 顶部「更多」下拉：收纳低频入口，保持主菜单精简 */
const moreNavOptions = computed(() => [
  { label: "在线游戏（Cocos）", key: "/admin/game-cocos" },
  { label: "在线游戏（自建）", key: "/admin/game-custom" },
  { label: "功能调试", key: "/admin/game-debug" },
  { label: "蟠桃战场测试", key: "/admin/payload-test" },
  { label: "备份恢复", key: "/admin/backup" },
  ...(authStore.isAdmin ? [{ label: "用户管理", key: "/admin/users" }] : []),
]);

const handleMoreNav = (key) => {
  if (key) router.push(key);
};
const message = useMessage();

const isMobileMenuOpen = ref(false);
/** 修改密码弹窗（普通用户也可用） */
const showChangePassword = ref(false);

// 没有后端（静态部署）时不显示登录相关入口：改密/退出都没有意义
const userMenuOptions = computed(() => {
  if (authStore.authDisabled) {
    return [{ label: "清除所有Token", key: "logout" }];
  }
  return [
    {
      label: "修改密码",
      key: "changePassword",
    },
    {
      label: "清除所有Token并退出",
      key: "logout",
    },
  ];
});

/** 移动端抽屉里的登出：先收起抽屉，再走同一套登出逻辑 */
const handleMobileLogout = async () => {
  isMobileMenuOpen.value = false;
  await onLogout();
};

/** 退出登录：清登录态并回登录页 */
const onLogout = async () => {
  await authStore.logout();
  message.success("已退出登录");
  router.replace("/login");
};

// 方法
const handleUserAction = async (key) => {
  switch (key) {
    case "changePassword":
      showChangePassword.value = true;
      break;
    case "logout":
      await tokenStore.clearAllTokens();
      message.success("已清除所有Token");
      router.push("/tokens");
      break;
  }
};
</script>

<style scoped lang="scss">
// 导航栏
.dashboard-nav {
  background: var(--bg-primary);
  border-bottom: 1px solid var(--border-light);
  padding: 0 var(--spacing-lg);
  position: sticky;
  top: 0;
  z-index: var(--z-sticky);
}

.nav-container {
  display: flex;
  align-items: center;
  height: 64px;
  max-width: 1680px;
  margin: 0 auto;
  padding: 0 16px;
}

.nav-brand {
  display: flex;
  align-items: center;
  gap: var(--spacing-xs);
  margin-right: 12px;
}

.brand-logo {
  width: 40px;
  height: 40px;
  border-radius: var(--border-radius-small);
}

.brand-text {
  font-size: var(--font-size-lg);
  font-weight: var(--font-weight-semibold);
  color: var(--text-primary);
}

.brand-toggle {
  display: none;
  align-items: center;
  gap: var(--spacing-xs);
  cursor: pointer;
  font-size: var(--font-size-lg);
}

.brand-toggle .n-icon {
  font-size: inherit;
}

.nav-menu {
  display: flex;
  align-items: center;
  /* 入口多时靠 padding 撑开，gap 过大会挤到换行 */
  gap: 2px;
  flex: 1;
  min-width: 0;
  justify-content: center;
  overflow-x: auto;
  scrollbar-width: none;

  &::-webkit-scrollbar {
    display: none;
  }
}

.nav-item.nav-logout {
  border: none;
  background: transparent;
  cursor: pointer;
  font-family: inherit;
  color: var(--text-secondary);

  &:hover {
    color: #e5484d;
    background: rgb(229 72 77 / 8%);
  }
}

.nav-item {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 8px 12px;
  white-space: nowrap;
  flex-shrink: 0;
  font-size: 15px;
  border-radius: var(--border-radius-medium);
  color: var(--text-secondary);
  text-decoration: none;
  white-space: nowrap;
  flex-shrink: 0;
  transition: all var(--transition-fast);

  &:hover {
    background: var(--bg-tertiary);
    color: var(--text-primary);
  }

  &.active {
    background: var(--primary-color-light);
    color: var(--primary-color);
  }
}

.nav-user {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: var(--spacing-md);
}

.user-info {
  display: flex;
  align-items: center;
  gap: var(--spacing-sm);
  padding: var(--spacing-sm);
  border-radius: var(--border-radius-medium);
  cursor: pointer;
  transition: background var(--transition-fast);

  &:hover {
    background: var(--bg-tertiary);
  }
}

.username {
  font-weight: var(--font-weight-medium);
  color: var(--text-primary);
  /* 账号名过长时省略，别把顶栏挤开 */
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

@media (max-width: 768px) {
  .nav-item span {
    display: none;
  }

  .nav-menu {
    display: none;
  }

  .nav-item {
    padding: var(--spacing-sm);
    flex: 0 0 auto;
  }

  .nav-container {
    height: 56px;
  }

  .brand-logo {
    display: none;
  }

  .brand-toggle {
    display: inline-flex;
    /* 「XYZW 控制台」在窄屏会被压成两行 */
    white-space: nowrap;
    flex-shrink: 0;
  }

  .nav-user {
    gap: var(--spacing-sm);
    min-width: 0;
  }

  .user-info {
    min-width: 0;
    max-width: 42vw;
  }
}

@media (max-width: 520px) {
  .nav-container {
    padding: 0 8px;
  }

  .brand-toggle {
    gap: 2px;
    font-size: var(--font-size-base);
  }

  .brand-text {
    font-size: 13px;
  }

  .nav-user {
    gap: 6px;
  }

  .user-info {
    padding: 4px 6px;
    gap: 4px;
    max-width: 46vw;
  }
}

.drawer-menu {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-sm);
  padding: var(--spacing-md);
}

.drawer-item {
  display: flex;
  align-items: center;
  gap: var(--spacing-sm);
  padding: var(--spacing-sm) var(--spacing-md);
  border-radius: var(--border-radius-medium);
  color: var(--text-secondary);
  text-decoration: none;
}

.drawer-item.router-link-active {
  background: var(--primary-color-light);
  color: var(--primary-color);
}

/* 抽屉里的退出登录用 button，需要抹掉浏览器默认样式 */
.drawer-logout {
  width: 100%;
  border: none;
  background: transparent;
  font-family: inherit;
  font-size: inherit;
  text-align: left;
  cursor: pointer;

  &:hover {
    background: var(--bg-tertiary);
    color: #e5484d;
  }
}

/* 禁用样式：灰化、鼠标禁止、无hover效果 */
.more-nav {
  cursor: pointer;
}

.more-nav:hover {
  color: inherit;
}

.nav-item.disabled {
  background: #cccccc;
  color: #999999;
  cursor: not-allowed; /* 鼠标样式：禁止 */
  pointer-events: none; /* 可选：直接禁用所有鼠标事件（比阻止click更彻底） */
}
</style>
