import { createRouter, createWebHistory } from "vue-router";
import { useTokenStore } from "@/stores/tokenStore";
import { isNowInLegionWarTime } from "@/utils/legionCalendar";
import { navigationTarget, routes } from "./routes.js";
const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior(to, from, savedPosition) {
    return savedPosition ?? { top: 0 };
  },
});
router.beforeEach((to) =>
  navigationTarget(to, useTokenStore(), isNowInLegionWarTime()),
);
router.afterEach((to, from, failure) => {
  if (!failure) document.title = `${to.meta.title} - XYZW 游戏管理系统`;
});
export default router;
