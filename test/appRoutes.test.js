import assert from "node:assert/strict";
import test from "node:test";
import { createMemoryHistory, createRouter } from "vue-router";
import { navigationTarget, routes } from "../src/router/routes.js";
import { isNowInLegionWarTime } from "../src/utils/legionCalendar.js";

function makeRouter(account = {}, open = false) {
  const withoutViews = (records) =>
    records.map(({ component, children, ...record }) => ({
      ...record,
      ...(component ? { component: { render: () => null } } : {}),
      ...(children ? { children: withoutViews(children) } : {}),
    }));
  const router = createRouter({
    history: createMemoryHistory(),
    routes: withoutViews(routes),
  });
  router.beforeEach((to) => navigationTarget(to, account, open));
  return router;
}

test("legacy URLs and canonical routes follow the same account checks", async () => {
  const router = makeRouter();
  for (const path of [
    "/Profile",
    "/GameFeatures",
    "/GamePlayer",
    "/GameMultiPlayer",
    "/DailyTasks",
    "/Dashboard",
    "/admin/",
    "/admin/backup",
    "/BatchDailyTasks",
    "/PushingLevels",
    "/websocket-test",
    "/LegionWar",
  ]) {
    await router.push(path);
    assert.equal(router.currentRoute.value.name, "TokenImport", path);
  }
});

test("bookmarks keep query and fragment and open the full admin layout", async () => {
  const router = makeRouter({ hasTokens: true, selectedToken: { id: "a" } });
  for (const [path, expected] of [
    ["/", "/admin/dashboard"],
    ["/admin", "/admin/dashboard"],
    ["/GameFeatures", "/admin/game-features"],
    ["/admin/GameFeatures", "/admin/game-features"],
    ["/BackupRestore", "/admin/backup"],
    ["/LegionWar", "/admin/dashboard"],
  ]) {
    await router.push(path);
    assert.equal(router.currentRoute.value.path, expected);
    assert.equal(router.currentRoute.value.matched[0].name, "DefaultLayout");
  }
  await router.push("/BatchDailyTasks?tab=history#tasks");
  assert.equal(
    router.currentRoute.value.fullPath,
    "/admin/batch-daily-tasks?tab=history#tasks",
  );
  await router.push("/not-a-view");
  assert.equal(router.currentRoute.value.name, "NotFound");
});

test("import bookmarks choose the matching form without turning query strings into methods", async () => {
  const router = makeRouter();
  for (const method of [
    "manual",
    "url",
    "wxQrcode",
    "mobile",
    "singlebin",
    "bin",
  ]) {
    await router.push(`/TokenImport/${method.toLowerCase()}?method=unknown`);
    const route = router.currentRoute.value;
    assert.equal(route.matched.at(-1).props.default.initialMethod, method);
  }
  await router.push("/TokenImport?name=Example&auto=true");
  const route = router.currentRoute.value;
  assert.equal(route.name, "TokenImport");
  assert.equal(route.matched.at(-1).props.default(route).auto, true);
});

test("home, admin, legacy redirects and public pages have a defined destination", async () => {
  const router = makeRouter();
  for (const [path, name] of [
    ["/", "Home"],
    ["/login", "TokenImport"],
    ["/register", "TokenImport"],
    ["/game-roles", "TokenImport"],
    ["/changelog", "Changelog"],
  ]) {
    await router.push(path);
    assert.equal(router.currentRoute.value.name, name);
  }
  const noSelection = makeRouter({ hasTokens: true });
  await noSelection.push("/");
  assert.equal(noSelection.currentRoute.value.name, "TokenImport");
});

test("live war entry uses the inclusive Saturday and fourth Sunday windows", async () => {
  const at = (day, h, m) => isNowInLegionWarTime(new Date(2026, 7, day, h, m));
  assert.equal(at(1, 19, 54), false);
  assert.equal(at(1, 19, 55), true);
  assert.equal(at(29, 21, 0), true);
  assert.equal(at(29, 21, 1), false);
  assert.equal(at(16, 20, 0), false);
  assert.equal(at(23, 21, 30), true);
  assert.equal(at(23, 21, 31), false);
  assert.equal(at(30, 20, 0), false);
  const router = makeRouter({ hasTokens: true }, true);
  await router.push("/LegionWar");
  assert.equal(router.currentRoute.value.name, "LegionWar");
});
