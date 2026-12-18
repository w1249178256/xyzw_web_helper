import { createDiscreteApi } from "naive-ui";
import { createRouter, createWebHistory } from "vue-router";
import { useTokenStore } from "@/stores/tokenStore";
import {
  loadImportRuntime,
  needsAccountRuntime,
} from "@/utils/importRuntime.js";
import { isNowInLegionWarTime } from "@/utils/legionCalendar";
import { navigationTarget, routes } from "./routes.js";
const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior(to, from, savedPosition) {
    return savedPosition ?? { top: 0 };
  },
});
router.beforeEach(async (to) => {
  const account = useTokenStore();
  const target = navigationTarget(to, account, isNowInLegionWarTime());
  if (target !== true || !needsAccountRuntime(account.gameTokens))
    return target;

  // Existing accounts may need the runtime as soon as their page mounts.
  try {
    await loadImportRuntime();
  } catch {
    await new Promise((resolve) => {
      const { dialog, unmount } = createDiscreteApi(["dialog"]);
      const prompt = dialog.error({
        title: "账号组件加载失败",
        content: "部分历史账号的功能暂时不可用，请检查网络后重试。",
        positiveText: "重试",
        negativeText: "暂时跳过",
        maskClosable: false,
        onPositiveClick: async () => {
          prompt.loading = true;
          try {
            await loadImportRuntime();
          } catch {
            prompt.content = "仍然无法加载，请稍后重试或刷新页面。";
            return false;
          } finally {
            prompt.loading = false;
          }
        },
        onAfterLeave: () => {
          unmount();
          resolve();
        },
      });
    });
  }
});
router.afterEach((to, from, failure) => {
  if (!failure) document.title = `${to.meta.title} - XYZW 游戏管理系统`;
});
export default router;
