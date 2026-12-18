import assert from "node:assert/strict";
import test from "node:test";
import { IDBFactory } from "fake-indexeddb";
import { claimScheduleMinute } from "../src/utils/batch/scheduleClaim.js";
import { createScheduleQueue } from "../src/utils/batch/scheduleQueue.js";

const due = new Date(2026, 8, 1, 9, 9);
const next = new Date(2026, 8, 1, 9, 10);
const key = "lastTaskExecution_a";

function memory() {
  const data = new Map();
  return {
    writes: [],
    getItem: (name) => data.get(name) ?? null,
    setItem(name, value) {
      this.writes.push([name, value]);
      data.set(name, value);
    },
  };
}

function deferred() {
  let resolve;
  const promise = new Promise((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

function webLocks() {
  const locks = new Map();
  const names = [];
  const platform = {
    window: {},
    navigator: {
      locks: {
        request(name, { signal }, callback) {
          names.push(name);
          const turn = (locks.get(name) ?? Promise.resolve()).then(() => {
            signal.throwIfAborted();
            return callback();
          });
          locks.set(
            name,
            turn.catch(() => {}),
          );
          return turn;
        },
      },
    },
    get indexedDB() {
      throw new Error("unexpected IndexedDB fallback");
    },
  };
  return { names, platform };
}

function tab(platform, storage, options = {}) {
  const tasks = [
    {
      id: "a",
      enabled: true,
      runType: "cron",
      cronExpression: "* * * * *",
      selectedTokens: ["one"],
    },
  ];
  const starts = [];
  const errors = [];
  const queue = createScheduleQueue({
    storage,
    getTasks: () => tasks,
    claimMinute: (entry) => claimScheduleMinute(entry, platform),
    isBusy: () => false,
    onChange() {},
    onError: (_, error) => errors.push(error.message),
    execute: (task, manual) => starts.push([task.id, manual]),
    ...options,
  });
  return { queue, tasks, starts, errors };
}

test("the Web Lock ends before execution and two tabs share one automatic claim", async () => {
  const { platform, names } = webLocks();
  const storage = memory();
  const running = deferred();
  const started = deferred();
  const a = tab(platform, storage, {
    execute() {
      started.resolve();
      return running.promise;
    },
  });
  const b = tab(platform, storage);
  const first = a.queue.tick(due);
  await started.promise;
  await b.queue.tick(due);
  assert.deepEqual(b.starts, []);
  assert.deepEqual(names, [key, key]);
  assert.deepEqual(storage.writes, [[key, "2026_9_1_9_9"]]);
  await b.queue.manual(b.tasks[0]);
  assert.deepEqual(b.starts, [["a", true]]);
  assert.equal(names.length, 2);
  running.resolve();
  await first;
});

test("IndexedDB serializes independent tabs and never admits a stale local storage read twice", async () => {
  const platform = { window: {}, indexedDB: new IDBFactory() };
  const storage = memory();
  const tabs = Array.from({ length: 6 }, () => tab(platform, storage));
  await Promise.all(tabs.map(({ queue }) => queue.tick(due)));
  assert.deepEqual(
    tabs.flatMap((item) => item.errors),
    [],
  );
  assert.deepEqual(
    tabs.flatMap((item) => item.starts),
    [["a", false]],
  );
  assert.deepEqual(storage.writes, [[key, "2026_9_1_9_9"]]);
  const stale = tab(platform, memory());
  await stale.queue.tick(due);
  assert.deepEqual(stale.starts, []);
  await Promise.all(tabs.map(({ queue }) => queue.tick(next)));
  assert.equal(tabs.flatMap((item) => item.starts).length, 2);
  assert.equal(storage.getItem(key), "2026_9_1_9_10");
});

test("a delayed previous minute cannot overwrite a newer claim or reopen the newer minute", async () => {
  for (const platform of [
    webLocks().platform,
    { window: {}, indexedDB: new IDBFactory() },
  ]) {
    const storage = memory();
    const newer = tab(platform, storage);
    const older = tab(platform, storage, { isBusy: () => busy });
    let busy = true;
    await older.queue.tick(due);
    await newer.queue.tick(next);
    busy = false;
    await older.queue.drain();
    await older.queue.tick(next);
    assert.deepEqual(storage.writes, [[key, "2026_9_1_9_10"]]);
    assert.deepEqual(older.starts, []);
    assert.deepEqual(newer.starts, [["a", false]]);
  }
});

test("stop, unmount, edits, disable, deletion and external changes invalidate a waiting claim", async () => {
  for (const change of [
    (t) => t.queue.cancel(),
    (t) => t.queue.dispose(),
    (t) => {
      t.tasks[0] = { ...t.tasks[0] };
    },
    (t) => {
      t.tasks[0].selectedTokens.push("two");
    },
    (t) => {
      t.tasks[0].enabled = false;
    },
    (t) => {
      t.tasks.length = 0;
    },
    (t) => {
      t.current = false;
    },
  ]) {
    const storage = memory();
    const { platform } = webLocks();
    const f = tab(platform, storage, {
      isCurrent: (task) => f.current && task === f.tasks[0],
    });
    f.current = true;
    const waiting = f.queue.tick(due);
    change(f);
    await waiting;
    assert.deepEqual(f.starts, []);
    assert.deepEqual(storage.writes, []);
    assert.deepEqual(f.errors, []);
  }
});

test("the queue checks the task again after claim completion and waits if other work started", async () => {
  for (const change of ["stop", "edited", "busy", "newer"]) {
    const storage = memory();
    const { platform } = webLocks();
    const gate = deferred();
    const claimed = deferred();
    let busy = false;
    let current = true;
    const f = tab(platform, storage, {
      async claimMinute(entry) {
        const result = await claimScheduleMinute(entry, platform);
        claimed.resolve();
        await gate.promise;
        return result;
      },
      isCurrent: () => current,
      isBusy: () => busy,
    });
    const running = f.queue.tick(due);
    await claimed.promise;
    if (change === "stop") f.queue.cancel();
    if (change === "edited") current = false;
    if (change === "busy") busy = true;
    if (change === "newer") storage.setItem(key, "2026_9_1_9_10");
    gate.resolve();
    await running;
    assert.deepEqual(f.starts, []);
    busy = false;
    await f.queue.drain();
    assert.equal(f.starts.length, change === "busy" ? 1 : 0);
  }
});

test("unavailable browser locks, storage failures and failed IDB transactions never run unchecked", async () => {
  for (const platform of [
    { window: {} },
    webLocks().platform,
    { window: {}, indexedDB: new IDBFactory() },
  ]) {
    const storage = memory();
    storage.setItem = () => {
      throw new Error("blocked");
    };
    const f = tab(platform, storage);
    await f.queue.tick(due);
    assert.deepEqual(f.starts, []);
    assert.equal(f.errors.length, 1);
    await f.queue.manual(f.tasks[0]);
    assert.deepEqual(f.starts, [["a", true]]);
  }
});

test("cancelling queued work preserves failures from an execution already in progress", async () => {
  const { platform } = webLocks();
  const started = deferred();
  const finish = deferred();
  const f = tab(platform, memory(), {
    async execute() {
      started.resolve();
      await finish.promise;
      throw new Error("execution failed");
    },
  });
  const pending = f.queue.tick(due);
  await started.promise;
  f.queue.cancel();
  finish.resolve();
  await pending;
  assert.deepEqual(f.errors, ["execution failed"]);
});
