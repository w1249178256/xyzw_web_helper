import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";
import * as Vue from "vue";
import { compileScript, parse } from "vue/compiler-sfc";
import * as constants from "../src/utils/batch/constants.js";
import { presentDailyTasks } from "../src/utils/dailyTaskPresentation.js";

const source = await readFile(
  new URL("../src/components/Daily/DailyTaskStatus.vue", import.meta.url),
  "utf8",
);
const { content } = compileScript(parse(source).descriptor, { id: "offline" });
const { outputText } = ts.transpileModule(content, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
  },
});
const config = {
  tasks: [
    { id: 50, completeCondition: 13, completeValue: 2 },
    { id: 51, completeCondition: 87, completeValue: 4 },
  ],
};
const role = (dailyPoint, complete = {}) => ({
  role: { dailyTask: { dailyTime: 1, dailyPoint, complete } },
});
const flush = () => new Promise((resolve) => setImmediate(resolve));

function pending(queue, fields) {
  return new Promise((resolve, reject) =>
    queue.push({ ...fields, resolve, reject }),
  );
}

// Mount the real setup and Vue watchers without loading the store, transport or game runner.
function mount(t, saved = {}) {
  const reads = [];
  const runs = [];
  const messages = [];
  const writes = [];
  const store = Vue.reactive({
    selectedToken: null,
    wsConnections: {
      a: { status: "connected", client: {} },
      b: { status: "connected", client: {} },
    },
    getWebSocketStatus(id) {
      return this.wsConnections[id]?.status;
    },
    sendGetRoleInfo(id) {
      return pending(reads, { id });
    },
  });
  const state = { loadDailyTaskConfig: async () => config };
  const dependencies = {
    vue: Vue,
    "@vicons/ionicons5": {},
    "naive-ui": {
      useMessage: () =>
        Object.fromEntries(
          ["error", "success", "warning"].map((type) => [
            type,
            (text) => messages.push({ type, text }),
          ]),
        ),
    },
    "@/stores/tokenStore": { useTokenStore: () => store },
    "@/utils/batch/constants": constants,
    "@/utils/dailyTaskState": state,
    "@/utils/dailyTaskPresentation": { presentDailyTasks },
    "@/utils/dailyTaskRunner": {
      DailyTaskRunner: class {
        run(id, callbacks, settings) {
          return pending(runs, { id, callbacks, settings, runner: this });
        }
      },
    },
  };
  const exports = {};
  vm.runInNewContext(outputText, {
    exports,
    require: (name) => dependencies[name],
    localStorage: {
      getItem: (key) => saved[key],
      setItem(key, value) {
        writes.push(key);
        saved[key] = value;
      },
    },
  });
  let card;
  const app = Vue.createRenderer({
    createComment: () => ({}),
    insert() {},
    remove() {},
    nextSibling() {},
  }).createApp({
    setup() {
      card = Vue.proxyRefs(exports.default.setup({}, { expose() {} }));
      return () => null;
    },
  });
  app.mount({});
  let mounted = true;
  function unmount() {
    if (mounted) app.unmount();
    mounted = false;
  }
  t.after(unmount);
  return { card, store, state, reads, runs, messages, writes, unmount };
}

test("daily tasks use current conditions, live targets and distinct reward states", () => {
  const { tasks, dailyPoint } = presentDailyTasks(
    role(120, { 13: 2, 87: -1 }).role,
    config,
  );
  assert.equal(dailyPoint, 100);
  assert.equal(tasks[0].name, "竞技场战斗");
  assert.equal(tasks[0].required, 2);
  assert.equal(tasks[0].statusText, "已完成·待领奖");
  assert.equal(tasks[1].name, "任务 51");
  assert.equal(tasks[1].statusText, "已领奖");
  assert.equal(
    presentDailyTasks(role(undefined).role, config).dailyPoint,
    null,
  );
});

test("only edits persist, with isolated defaults and template fields across accounts", async (t) => {
  const saved = {
    "daily-settings:a": JSON.stringify({
      bossTimes: 4,
      templateId: "one",
      payRecruit: false,
    }),
    "daily-settings:b": JSON.stringify({ commandDelay: 200 }),
  };
  const { card, store, reads, runs, writes } = mount(t, saved);
  await card.runDailyFix();
  store.wsConnections.a.status = "disconnected";
  store.wsConnections.b.status = "disconnected";
  store.selectedToken = { id: "a" };
  const old = card.settings;
  card.showSettings = true;
  store.selectedToken = { id: "b" };
  assert.equal(card.showSettings, false);
  assert.equal(card.settings.bossTimes, 2);
  assert.equal(card.settings.commandDelay, 200);
  assert.equal(card.settings.templateId, undefined);
  old.bossTimes = 1;
  assert.deepEqual(writes, []);
  card.settings.bossTimes = 3;
  store.selectedToken = { id: "a" };
  assert.equal(card.settings.bossTimes, 4);
  assert.equal(card.settings.payRecruit, false);
  card.settings.taskDelay = 800;
  assert.equal(JSON.parse(saved["daily-settings:a"]).templateId, "one");
  assert.equal(JSON.parse(saved["daily-settings:b"]).bossTimes, 3);
  assert.deepEqual(writes, ["daily-settings:b", "daily-settings:a"]);
  await card.runDailyFix();
  assert.equal(runs.length, 0);
  assert.equal(reads.length, 0);
});

test("late role and config results cannot replace a fresh session of the same account", async (t) => {
  const { store, state, card, reads, runs, messages } = mount(t);
  store.selectedToken = { id: "a" };
  store.selectedToken = { id: "a", name: "renamed" };
  store.selectedToken = { id: "b" };
  const configs = [];
  state.loadDailyTaskConfig = () => pending(configs);
  reads[1].resolve(role(25));
  await flush();
  store.selectedToken = { id: "a" };
  assert.deepEqual(
    reads.map((r) => r.id),
    ["a", "b", "a"],
  );
  state.loadDailyTaskConfig = async () => config;
  reads[2].resolve(role(70));
  await flush();
  store.selectedTokenRoleInfo = role(99);
  reads[0].resolve(role(99));
  configs[0].resolve(config);
  await flush();
  assert.equal(card.snapshot.dailyPoint, 70);
  assert.equal(runs.length, 0);
  const manual = card.refreshStatus(true);
  store.wsConnections.a.client = {};
  reads[3].reject(new Error("expired"));
  await manual;
  assert.equal(card.refreshing, true);
  assert.equal(card.snapshot, null);
  reads[4].resolve(role(100));
  await flush();
  assert.equal(card.isFull, true);
  store.wsConnections.a.status = "disconnected";
  assert.equal(card.snapshot, null);
  assert.equal(card.isFull, false);
  assert.match(card.statusText, /未连接/);
  store.wsConnections.a.status = "connected";
  assert.equal(card.refreshing, true);
  assert.deepEqual(messages, []);
});

test("failed manual configuration reads show no success and allow a fresh retry", async (t) => {
  const { store, state, card, reads, messages } = mount(t);
  store.selectedToken = { id: "a" };
  reads[0].resolve(role(100));
  await flush();
  state.loadDailyTaskConfig = async () => {
    throw new Error("offline");
  };
  const failed = card.refreshStatus(true);
  reads[1].resolve(role(100));
  await failed;
  assert.equal(card.snapshot, null);
  state.loadDailyTaskConfig = async () => config;
  const retry = card.refreshStatus(true);
  reads[2].resolve(role(0));
  await retry;
  assert.equal(card.snapshot.dailyPoint, 0);
  assert.deepEqual(
    messages.map(({ type }) => type),
    ["error", "success"],
  );
});

test("run callbacks, settings and busy flags belong to the starting session", async (t) => {
  const { card, store, runs, reads, messages, unmount } = mount(t);
  store.selectedToken = { id: "a" };
  reads[0].resolve(role(20));
  await flush();
  const oldRun = card.runDailyFix();
  card.settings.bossTimes = 4;
  assert.equal(runs[0].settings.bossTimes, 2);
  store.selectedToken = { id: "b" };
  assert.equal(runs[0].callbacks.shouldStop(), true);
  assert.equal(card.logList.length, 0);
  assert.equal(card.showLog, false);
  reads[1].resolve(role(40));
  await flush();
  const newRun = card.runDailyFix();
  runs[0].callbacks.onLog({ message: "stale" });
  runs[0].callbacks.onProgress(70);
  runs[0].reject(new Error("old run"));
  await oldRun;
  assert.equal(card.busy, true);
  assert.equal(card.logList.length, 1);
  assert.deepEqual(messages, []);
  runs[1].runner.roleData = role(95).role;
  runs[1].runner.taskConfig = config;
  runs[1].resolve({ incomplete: 1 });
  await newRun;
  assert.equal(card.snapshot.dailyPoint, 95);
  assert.equal(messages[0].type, "warning");
  const last = card.runDailyFix();
  unmount();
  assert.equal(runs[2].callbacks.shouldStop(), true);
  runs[2].resolve({ incomplete: 0 });
  await last;
  assert.equal(messages.length, 1);
});
