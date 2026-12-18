import assert from "node:assert/strict";
import test from "node:test";
import { effectScope, nextTick, onScopeDispose, reactive, ref } from "vue";
import { createBatchHost } from "../src/views/BatchDailyTasks/batchHost.js";

function fixture(t, { enabled = false, pending } = {}) {
  const state = new Map([
    ["batchBackgroundEnabled", String(enabled)],
    [
      "scheduledTasks",
      JSON.stringify([{ enabled: true, selectedTasks: ["a"] }]),
    ],
  ]);
  const win = new EventTarget();
  win.localStorage = {
    getItem: (key) => state.get(key) ?? null,
    setItem: (key, value) => state.set(key, value),
  };
  const counts = { loads: 0, starts: 0, ends: 0, refreshes: 0, settings: 0 };
  const factory = () => {
    counts.starts++;
    onScopeDispose(() => counts.ends++);
    return {
      batchBusy: ref(false),
      schedules: {
        refresh() {
          counts.refreshes++;
        },
      },
      loadBatchSettings() {
        counts.settings++;
      },
    };
  };
  const pageActive = ref(false);
  const ready = ref(false);
  const tokenStore = reactive({ hasTokens: true });
  const scope = effectScope();
  const host = scope.run(() =>
    createBatchHost({
      tokenStore,
      message: { error: assert.fail },
      pageActive,
      ready,
      win,
      load: async () => {
        counts.loads++;
        if (pending) await pending;
        return { createBatchRuntime: factory };
      },
    }),
  );
  t.after(() => scope.stop());
  function change(key, value) {
    state.set(key, value);
    win.dispatchEvent(Object.assign(new Event("storage"), { key }));
  }
  return {
    counts,
    scope,
    host,
    factory,
    pageActive,
    ready,
    tokenStore,
    change,
    win,
  };
}
const settle = async () => {
  await nextTick();
  await nextTick();
};

test("leaving a batch view detaches the default scheduler, opt-in keeps the same instance across navigation", async (t) => {
  const { counts, host, factory, pageActive, ready, scope } = fixture(t);
  ready.value = true;
  await settle();
  assert.equal(counts.loads, 0);
  pageActive.value = true;
  host.attach(factory);
  await settle();
  pageActive.value = false;
  await settle();
  assert.equal(counts.ends, 1);
  pageActive.value = true;
  const current = host.attach(factory);
  host.setBackground(true);
  await settle();
  pageActive.value = false;
  await settle();
  assert.equal(host.runtime.value, current);
  pageActive.value = true;
  assert.equal(host.attach(factory), current);
  assert.equal(counts.starts, 2);
  scope.stop();
  assert.equal(counts.ends, 2);
});

test("cold start waits for the router, needs a plan and an account and reacts to settings from other tabs", async (t) => {
  const { counts, tokenStore, ready, host, change, win, scope } = fixture(t, {
    enabled: true,
  });
  await settle();
  assert.equal(counts.loads, 0);
  change("scheduledTasks", "[]");
  ready.value = true;
  await settle();
  assert.equal(counts.loads, 0);
  tokenStore.hasTokens = false;
  change("scheduledTasks", '[{"enabled":true,"selectedTasks":["a"]}]');
  await settle();
  assert.equal(counts.loads, 0);
  tokenStore.hasTokens = true;
  await settle();
  assert.equal(counts.starts, 1);
  change("batchSettings", "{}");
  assert.equal(counts.settings, 1);
  win.dispatchEvent(new Event("batch-config-imported"));
  assert.equal(counts.refreshes, 1);
  assert.equal(counts.settings, 2);
  const runtime = host.runtime.value;
  runtime.batchBusy.value = true;
  change("batchBackgroundEnabled", "false");
  await settle();
  assert.equal(counts.ends, 0);
  runtime.batchBusy.value = false;
  await settle();
  assert.equal(counts.ends, 1);
  scope.stop();
  change("batchBackgroundEnabled", "true");
  await settle();
  assert.equal(counts.starts, 1);
});

test("a dynamic load that finishes after opt-out, unmount or page entry never starts a second runtime", async (t) => {
  for (const event of ["off", "disposed", "page"]) {
    const { promise, resolve } = Promise.withResolvers();
    const { counts, scope, host, factory, ready, pageActive } = fixture(t, {
      enabled: true,
      pending: promise,
    });
    ready.value = true;
    await settle();
    assert.equal(counts.loads, 1);
    if (event === "off") host.setBackground(false);
    if (event === "disposed") scope.stop();
    if (event === "page") {
      pageActive.value = true;
      host.attach(factory);
    }
    resolve();
    await settle();
    assert.equal(counts.starts, event === "page" ? 1 : 0);
  }
});
