import assert from "node:assert/strict";
import test from "node:test";
import { createRenderer, nextTick, ref } from "vue";
import {
  buildSchedule,
  createGroupSelection,
  createScheduleDraft,
  validateScheduleDraft,
} from "../src/utils/batch/scheduleDraft.js";
import {
  createScheduleQueue,
  prepareSchedule,
} from "../src/utils/batch/scheduleQueue.js";
import { useBatchSchedules } from "../src/views/BatchDailyTasks/useBatchSchedules.js";

const daily = (id) => ({
  id,
  name: id,
  enabled: true,
  runType: "daily",
  runTime: "09:00",
  selectedTokens: [id],
  selectedTasks: ["startBatch"],
});
const first = new Date(2026, 0, 4, 9);
function memory() {
  const data = new Map();
  return {
    getItem: (key) => data.get(key),
    setItem: (key, value) => data.set(key, value),
  };
}
function fixture(tasks = [daily("a")], options = {}) {
  const errors = [];
  const starts = [];
  const state = { ids: [], busy: false };
  const queue = createScheduleQueue({
    storage: memory(),
    getTasks: () => tasks,
    isBusy: () => state.busy,
    execute: (task) => starts.push(task.id),
    onChange: (ids) => {
      state.ids = ids;
    },
    onError: (task, err) => errors.push([task.id, err.message]),
    ...options,
  });
  return { queue, state, starts, errors };
}

test("deduplication persists on reload without suppressing the next month or year", async () => {
  const tasks = [
    { ...daily("a"), runType: "cron", cronExpression: "0 9 4 * *" },
  ];
  const storage = memory();
  const a = fixture(tasks, { storage });
  await a.queue.tick(first);
  await a.queue.tick(new Date(2026, 0, 4, 9, 0, 59));
  assert.deepEqual(a.starts, ["a"]);
  const b = fixture(tasks, { storage });
  await b.queue.tick(first);
  assert.deepEqual(b.starts, []);
  await b.queue.tick(new Date(2026, 1, 4, 9));
  await b.queue.tick(new Date(2027, 1, 4, 9));
  assert.deepEqual(b.starts, ["a", "a"]);
});

test("a long task owns the current selection, overlapping triggers wait and a failed step releases the queue", async () => {
  const calls = [];
  let resume;
  const gate = new Promise((resolve) => {
    resume = resolve;
  });
  const tasks = [daily("a"), daily("b"), { ...daily("c"), enabled: false }];
  const f = fixture(tasks, {
    async execute(task, manual) {
      calls.push([task.id, manual]);
      if (task.id === "a") {
        await gate;
        throw new Error("failure");
      }
    },
  });
  const pending = f.queue.tick(first);
  await f.queue.manual(tasks[0]);
  await f.queue.manual(tasks[2]);
  await f.queue.tick(first);
  assert.deepEqual(f.state.ids, ["a", "b", "c"]);
  assert.deepEqual(calls, [["a", false]]);
  resume();
  await pending;
  assert.deepEqual(f.errors, [["a", "failure"]]);
  assert.deepEqual(calls, [
    ["a", false],
    ["b", false],
    ["c", true],
  ]);
  assert.deepEqual(f.state.ids, []);
});

test("busy manual runs delay scheduled work and edits, deletion, disable, cancel and unmount drop stale entries", async () => {
  const tasks = ["a", "b", "c", "d"].map(daily);
  const f = fixture(tasks);
  f.state.busy = true;
  await f.queue.tick(first);
  assert.deepEqual(f.starts, []);
  tasks[0] = { ...tasks[0], selectedTokens: ["other"] };
  tasks[1].enabled = false;
  tasks.splice(2, 1);
  f.state.busy = false;
  await f.queue.drain();
  assert.deepEqual(f.starts, ["d"]);
  f.state.busy = true;
  const tomorrow = new Date(2026, 0, 5, 9);
  await f.queue.tick(tomorrow);
  f.queue.cancel();
  f.state.busy = false;
  await f.queue.tick(tomorrow);
  assert.deepEqual(f.starts, ["d"]);
  f.queue.dispose();
  await f.queue.tick(new Date(2026, 0, 6, 9));
  await f.queue.manual(tasks[0]);
  assert.deepEqual(f.starts, ["d"]);
});

test("the execution plan validates all actions first, skips missing accounts and preserves existing call signatures", () => {
  const task = {
    ...daily("a"),
    selectedTokens: ["a", "b", "a"],
    selectedTasks: ["batchFish", "batchApplyLegion", "startBatch"],
    legionApplyTargetId: 432,
  };
  const tokens = [{ id: "a" }];
  const plan = prepareSchedule(task, tokens, (name) => (...args) => [
    name,
    ...args,
  ]);
  assert.deepEqual(plan.accounts, ["a"]);
  assert.deepEqual(plan.missing, ["b"]);
  assert.deepEqual(
    plan.steps.map((step) => step.run()),
    [["batchFish", true], ["batchApplyLegion", 432], ["startBatch"]],
  );
  assert.ok(!Object.hasOwn(task, "connectedTokens"));
  assert.throws(
    () => prepareSchedule(task, tokens, () => undefined),
    /任务函数不存在/,
  );
  assert.throws(() => prepareSchedule(task, [], () => () => {}), /没有可用/);
});

test("cancelled editing, overlapping groups and select-all do not mutate saved schedules or leave stale group highlights", () => {
  const original = {
    ...daily("manual"),
    runTime: "9:00",
    extra: "keep",
    connectedTokens: ["stale"],
  };
  const draft = createScheduleDraft(original);
  const members = { a: ["manual", "a", "both"], b: ["both", "b"] };
  const selection = createGroupSelection(
    draft.selectedTokens,
    (id) => members[id],
  );
  selection.toggle("a");
  selection.toggle("b");
  const remaining = selection.toggle("a");
  assert.deepEqual(remaining, { groups: ["b"], ids: ["manual", "both", "b"] });
  assert.deepEqual(selection.select(["manual", "b"]).groups, []);
  assert.deepEqual(selection.select([], true), { groups: [], ids: [] });
  draft.selectedTokens.push("new");
  draft.selectedTasks.push("batchFish");
  assert.deepEqual(original.selectedTokens, ["manual"]);
  assert.deepEqual(original.selectedTasks, ["startBatch"]);
  assert.equal(validateScheduleDraft(draft), undefined);
  const updated = buildSchedule(draft);
  assert.equal(updated.runTime, "09:00");
  assert.equal(updated.extra, "keep");
  assert.ok(!Object.hasOwn(updated, "connectedTokens"));
  assert.equal(
    validateScheduleDraft({ ...draft, runTime: "00:00" }),
    undefined,
  );
  assert.equal(
    validateScheduleDraft({ ...draft, runTime: "99:00" }),
    "请选择运行时间",
  );
});

function mountSchedules(t, options = {}) {
  const storage = memory();
  const scheduledAccounts = ref(null);
  const shouldStop = ref(true);
  const now = ref(first.getTime());
  const notices = [];
  const message = Object.fromEntries(
    ["info", "success", "warning", "error"].map((type) => [
      type,
      (text) => notices.push([type, text]),
    ]),
  );
  storage.setItem(
    "scheduledTasks",
    JSON.stringify([daily("a"), { ...daily("b"), runTime: "09:01" }]),
  );
  let api;
  const { createApp } = createRenderer({
    createComment: () => ({}),
    insert() {},
    remove() {},
    nextSibling() {},
  });
  const app = createApp({
    setup() {
      api = useBatchSchedules({
        tokens: ref([{ id: "a" }, { id: "b" }]),
        scheduledAccounts,
        tokenStatus: ref({}),
        isRunning: ref(false),
        shouldStop,
        resolve: () => () => {},
        getClosedActivity: () => null,
        batchSettings: {},
        message,
        addLog: () => {},
        now,
        storage,
        ...options,
      });
      return () => null;
    },
  });
  app.mount({});
  t.after(() => app.unmount());
  return { api, notices, scheduledAccounts, storage, shouldStop, now };
}

test("storage failure leaves the prior list and editor intact, countdown and nearest task update after a successful save", async (t) => {
  const { api, storage, notices, now } = mountSchedules(t);
  const [a, b] = api.scheduledTasks.value;
  assert.equal(api.shortestCountdownTask.value.id, "b");
  assert.equal(api.taskCountdowns.value.b.formatted, "1分0秒");
  now.value += 1000;
  assert.equal(api.taskCountdowns.value.b.formatted, "59秒");
  const write = storage.setItem;
  storage.setItem = () => {
    throw new Error("full");
  };
  api.openTaskModal(b);
  api.saveTask({ ...b, enabled: false });
  assert.equal(api.showTaskModal.value, true);
  assert.equal(api.scheduledTasks.value[1].enabled, true);
  assert.deepEqual(
    notices.map(([type]) => type),
    ["error"],
  );
  storage.setItem = write;
  api.saveTask({ ...b, enabled: false });
  await nextTick();
  assert.equal(api.showTaskModal.value, false);
  assert.equal(api.shortestCountdownTask.value, a);
  assert.equal(api.taskCountdowns.value.b, undefined);
});

test("manual failure never announces success and always releases the scheduled account override", async (t) => {
  const { api, notices, scheduledAccounts, shouldStop } = mountSchedules(t, {
    resolve: () => () => {
      assert.deepEqual([...scheduledAccounts.value], ["a"]);
      assert.equal(shouldStop.value, false);
      throw new Error("offline");
    },
  });
  await api.manualExecuteTask(api.scheduledTasks.value[0]);
  assert.equal(scheduledAccounts.value, null);
  assert.deepEqual(
    notices.map(([type]) => type),
    ["info", "error"],
  );
  assert.match(notices.at(-1)[1], /offline/);
});

test("per-account failure, excluded activities and a requested stop do not report success", async (t) => {
  const tokenStatus = ref({});
  const calls = [];
  const { api, notices, shouldStop } = mountSchedules(t, {
    tokenStatus,
    resolve: (name) => () => {
      calls.push(name);
      if (name === "startBatch") tokenStatus.value.a = "failed";
      if (name === "batchStudy") shouldStop.value = true;
    },
    getClosedActivity: (name) => (name === "batchmengjing" ? "梦境" : null),
  });
  const task = api.scheduledTasks.value[0];
  await api.manualExecuteTask(task);
  assert.match(notices.at(-1)[1], /未完成/);
  task.selectedTasks = ["batchmengjing"];
  await api.manualExecuteTask(task);
  assert.match(notices.at(-1)[1], /没有可执行/);
  task.selectedTasks = ["batchStudy", "startBatch"];
  await api.manualExecuteTask(task);
  assert.match(notices.at(-1)[1], /停止/);
  assert.deepEqual(calls, ["startBatch", "batchStudy"]);
  assert.ok(notices.every(([type]) => type !== "success"));
});

test("malformed or partially unreadable schedules are never silently overwritten", (t) => {
  for (const raw of ["{", "{}", JSON.stringify([daily("a"), null])]) {
    const storage = memory();
    storage.setItem("scheduledTasks", raw);
    const { api, notices } = mountSchedules(t, { storage });
    api.openTaskModal();
    api.saveTask(daily("new"));
    assert.equal(storage.getItem("scheduledTasks"), raw);
    assert.equal(api.showTaskModal.value, true);
    assert.equal(notices.at(-1)[0], "error");
  }
});

test("saving an older draft preserves newer edits from a different tab", (t) => {
  const { api, storage, notices } = mountSchedules(t);
  const original = api.scheduledTasks.value[0];
  api.openTaskModal(original);
  const raw = JSON.stringify([daily("newer")]);
  storage.setItem("scheduledTasks", raw);
  api.saveTask({ ...original, name: "old" });
  assert.equal(storage.getItem("scheduledTasks"), raw);
  assert.equal(api.showTaskModal.value, true);
  assert.equal(notices.at(-1)[0], "error");
});

test("a different tab can refresh the list without invalidating an unrelated queued task or overwriting a draft", async (t) => {
  const running = ref(true);
  const calls = [];
  const { api, storage, notices } = mountSchedules(t, {
    isRunning: running,
    resolve: (name) => () => calls.push(name),
  });
  const [a, b] = api.scheduledTasks.value;
  api.openTaskModal(b);
  await api.manualExecuteTask(a);
  const raw = JSON.stringify([daily("a"), { ...b, name: "updated" }]);
  storage.setItem("scheduledTasks", raw);
  api.refresh();
  assert.equal(api.scheduledTasks.value[1].name, "updated");
  assert.equal(api.editingTask.value, b);
  api.saveTask({ ...b, name: "old" });
  assert.equal(storage.getItem("scheduledTasks"), raw);
  assert.equal(api.showTaskModal.value, true);
  assert.equal(notices.at(-1)[0], "error");
  running.value = false;
  await nextTick();
  assert.deepEqual(calls, ["startBatch"]);
});
