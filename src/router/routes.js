// The same records drive the admin menu and all legacy redirects.
export const adminPages = [
  {
    path: "dashboard",
    name: "Dashboard",
    component: () => import("@/views/Dashboard.vue"),
    meta: {
      title: "控制台",
    },
  },
  {
    path: "game-features",
    name: "GameFeatures",
    component: () => import("@/views/GameFeatures.vue"),
    meta: {
      title: "游戏功能",
    },
  },
  {
    path: "message-test",
    name: "MessageTest",
    component: () => import("@/components/Test/MessageTester.vue"),
    meta: {
      title: "消息测试",
    },
  },
  {
    path: "legion-war",
    name: "LegionWar",
    component: () => import("@/views/LegionWar.vue"),
    meta: {
      title: "实时盐场",
    },
  },
  {
    path: "profile",
    name: "Profile",
    component: () => import("@/views/Profile.vue"),
    meta: {
      title: "个人设置",
    },
  },
  {
    path: "backup",
    name: "BackupRestore",
    component: () => import("@/views/BackupRestore.vue"),
    meta: {
      title: "备份恢复",
    },
  },
  {
    path: "daily-tasks",
    name: "DailyTasks",
    component: () => import("@/views/DailyTasks.vue"),
    meta: {
      title: "日常任务",
    },
  },
  {
    path: "batch-daily-tasks",
    name: "BatchDailyTasks",
    component: () => import("@/views/BatchDailyTasks.vue"),
    meta: {
      title: "批量日常",
    },
  },
  {
    path: "PushingLevels",
    name: "PushingLevels",
    component: () => import("@/views/PushingLevels.vue"),
    meta: {
      title: "主线推关",
    },
  },
];
const accountPage = () => import("@/views/TokenImport/TokenImport.vue");
const importMethods = [
  "manual",
  "url",
  "wxQrcode",
  "mobile",
  "singlebin",
  "bin",
];
export const routes = [
  {
    path: "/",
    name: "Home",
    component: () => import("@/views/Home.vue"),
    meta: {
      title: "首页",
      requiresToken: false,
    },
  },
  {
    path: "/tokens",
    name: "TokenImport",
    component: accountPage,
    meta: {
      title: "账号管理",
      requiresToken: false,
    },
    props: (route) => ({
      token: route.query.token,
      name: route.query.name,
      server: route.query.server,
      wsUrl: route.query.wsUrl,
      api: route.query.api,
      auto: route.query.auto === "true",
    }),
  },
  {
    path: "/game",
    name: "GamePlayer",
    component: () => import("@/views/GamePlayer.vue"),
    meta: {
      title: "游戏",
      requiresToken: true,
    },
    props: (route) => ({
      bin_id: route.query.bin_id,
    }),
  },
  {
    path: "/multi-game",
    name: "GameMultiPlayer",
    component: () => import("@/views/GameMultiPlayer.vue"),
    meta: {
      title: "批量游戏",
      requiresToken: true,
    },
  },

  {
    path: "/admin",
    name: "DefaultLayout",
    component: () => import("@/layout/DefaultLayout.vue"),
    meta: { requiresToken: true },
    redirect: { name: "Dashboard" },
    children: adminPages,
  },
  {
    path: "/websocket-test",
    name: "WebSocketTest",
    component: () => import("@/components/Test/WebSocketTester.vue"),
    meta: { title: "WebSocket 测试", requiresToken: true },
  },
  {
    path: "/changelog",
    name: "Changelog",
    component: () => import("@/views/Changelog.vue"),
    meta: { title: "更新日志" },
  },
  { path: "/Home", redirect: "/" },
  ...["login", "register", "game-roles", "GameRoles", "TokenImport"].map(
    (path) => ({ path: `/${path}`, redirect: "/tokens" }),
  ),
  ...importMethods.map((initialMethod) => ({
    path: `/TokenImport/${initialMethod.toLowerCase()}`,
    component: accountPage,
    props: { initialMethod },
    meta: { title: "账号管理" },
  })),
  ...[
    "GamePlayer",
    "GameMultiPlayer",
    ...adminPages.map((page) => page.name),
  ].map((name) => ({ path: `/${name}`, redirect: { name } })),
  ...adminPages
    .filter((page) => page.path.toLowerCase() !== page.name.toLowerCase())
    .map(({ name }) => ({ path: `/admin/${name}`, redirect: { name } })),
  {
    path: "/:pathMatch(.*)*",
    name: "NotFound",
    component: () => import("@/views/NotFound.vue"),
    meta: { title: "页面不存在" },
  },
];
export function navigationTarget(to, account, warOpen) {
  if (to.meta.requiresToken && !account.hasTokens)
    return { name: "TokenImport" };
  if (to.name === "Home" && account.hasTokens)
    return { name: account.selectedToken ? "Dashboard" : "TokenImport" };
  if (to.name === "LegionWar" && !warOpen) return { name: "Dashboard" };
  return true;
}
