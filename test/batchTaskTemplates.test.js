import assert from "node:assert/strict";
import test from "node:test";
import { proxyRefs, ref } from "vue";
import { useTaskTemplates } from "../src/views/BatchDailyTasks/useTaskTemplates.js";

const key = "task-templates";
const legacy = [
  {
    id: "101",
    name: "BOSS 日常",
    createdAt: "2024-01-01T00:00:00.000Z",
    extra: 1,
    settings: { bossTimes: 4, openBox: false, other: { level: 2 } },
  },
  { id: 0, name: "竞技场", settings: { arenaFormation: 2 } },
];

function fixture(raw = JSON.stringify(legacy)) {
  const tokens = ref(["a", "b", "c", "d"].map((id) => ({ id, name: id })));
  const data = new Map([[key, raw]]);
  const reads = [];
  const writes = [];
  const denied = new Set();
  const errors = [];
  const successes = [];
  const storage = {
    getItem(name) {
      reads.push(name);
      return data.get(name) ?? null;
    },
    setItem(name, value) {
      if (denied.has(name)) throw new Error("quota");
      writes.push(name);
      data.set(name, value);
    },
  };
  const manager = proxyRefs(
    useTaskTemplates({
      tokens,
      message: {
        error: (msg) => errors.push(msg),
        success: (msg) => successes.push(msg),
      },
      getStorage: () => storage,
    }),
  );
  return {
    manager,
    tokens,
    storage,
    reads,
    writes,
    denied,
    successes,
    errors,
    data,
  };
}

test("search trims and folds case independently of the clearable account filter", () => {
  const { manager, reads, data } = fixture();
  assert.deepEqual(reads, []);
  data.set("daily-settings:a", JSON.stringify({ templateId: 0 }));
  data.set("daily-settings:b", JSON.stringify({ templateId: "removed" }));
  data.set("daily-settings:c", "{broken");
  manager.openManager();
  manager.query = "  bosS  ";
  assert.deepEqual(
    manager.visibleTemplates.map((item) => item.id),
    ["101"],
  );
  manager.openReferences();
  manager.filterId = 0;
  assert.deepEqual(
    manager.visibleReferences.map((item) => item.id),
    ["a"],
  );
  manager.filterId = null;
  assert.deepEqual(
    manager.visibleReferences.map((item) => item.label),
    ["竞技场", "模板已删除", "账号设置读取失败", "未引用模板"],
  );
  manager.filterId = 0;
  manager.back();
  manager.openReferences();
  assert.equal(manager.visibleReferences.length, 4);
  manager.back();
  manager.query = null;
  assert.equal(manager.visibleTemplates.length, 2);
});

test("invalid records and inaccessible storage do not interrupt initialization or authorize replacement", () => {
  for (const raw of [
    "",
    "null",
    "{",
    "{}",
    "[null]",
    JSON.stringify([legacy[0], legacy[0]]),
    JSON.stringify([{ ...legacy[0], settings: [] }]),
  ]) {
    const { manager, writes, data } = fixture(raw);
    manager.openManager();
    assert.equal(manager.loadError, true);
    manager.edit();
    manager.draft.name = "new";
    manager.save();
    assert.deepEqual(writes, []);
    assert.equal(data.get(key), raw);
  }
  const { manager, storage } = fixture();
  const get = storage.getItem;
  storage.getItem = () => {
    throw new Error("denied");
  };
  manager.openManager();
  assert.equal(manager.loadError, true);
  storage.getItem = get;
  manager.openManager();
  assert.equal(manager.loadError, false);
  assert.equal(manager.templates.length, 2);
});

test("cancel, create and update isolate nested drafts, preserve metadata and check storage once per save", () => {
  const { manager, data, reads, writes } = fixture();
  manager.openManager();
  manager.edit(manager.templates[0]);
  manager.draft.settings.other.level = 7;
  manager.back();
  assert.deepEqual(manager.templates, legacy);
  manager.edit();
  assert.equal(manager.draft.settings.other, undefined);
  assert.equal(manager.draft.settings.bossTimes, 2);
  manager.draft.name = " ";
  manager.save();
  assert.deepEqual(writes, []);
  manager.draft.name = "  新模板  ";
  manager.save();
  const added = JSON.parse(data.get(key))[2];
  assert.equal(added.name, "新模板");
  assert.equal(typeof added.id, "string");
  assert.ok(added.createdAt);
  manager.edit(manager.templates[0]);
  const previous = manager.draft;
  previous.name = "新名称";
  manager.save();
  previous.settings.other.level = 9;
  assert.equal(manager.templates[0].settings.other.level, 2);
  assert.equal(manager.templates[0].extra, 1);
  assert.equal(manager.templates[0].createdAt, legacy[0].createdAt);
  assert.ok(manager.templates[0].updatedAt);
  assert.deepEqual(reads, [key, key, key]);
  assert.deepEqual(writes, [key, key]);
  assert.deepEqual(JSON.parse(data.get(key)), manager.templates);
});

test("a failed write keeps the draft and list and a changed record blocks stale edits, deletion and application", () => {
  const { manager, denied, writes, data, successes } = fixture();
  manager.openManager();
  denied.add(key);
  manager.edit(manager.templates[1]);
  manager.draft.name = "重试";
  manager.save();
  assert.equal(manager.draft.name, "重试");
  assert.equal(manager.panel, "edit");
  assert.deepEqual(manager.templates, legacy);
  manager.remove(0);
  assert.deepEqual(manager.templates, legacy);
  assert.deepEqual(successes, []);
  denied.clear();
  data.set(key, "{broken");
  manager.save();
  manager.remove("101");
  manager.openApply();
  manager.selectedId = "101";
  manager.selectAll(true);
  manager.apply();
  assert.deepEqual(writes, []);
  assert.equal(data.get(key), "{broken");
  assert.deepEqual(successes, []);
});

test("group selection deduplicates live accounts, skips corrupt data and retries only failed writes", () => {
  const { manager, tokens, data, writes, denied, successes, errors } =
    fixture();
  data.set(
    "daily-settings:a",
    JSON.stringify({ commandDelay: 100, bossTimes: 1 }),
  );
  data.set("daily-settings:b", "{bad");
  denied.add("daily-settings:c");
  manager.openManager();
  manager.openApply();
  manager.selectedId = "101";
  manager.addGroup(["a", "a", "b", "missing"]);
  manager.addGroup(["b", "c", "d"]);
  tokens.value.pop();
  manager.apply();
  assert.deepEqual(writes, ["daily-settings:a"]);
  assert.equal(data.get("daily-settings:b"), "{bad");
  assert.deepEqual(JSON.parse(data.get("daily-settings:a")), {
    commandDelay: 100,
    ...legacy[0].settings,
    templateId: "101",
  });
  assert.deepEqual(manager.targets, ["b", "c"]);
  assert.equal(manager.panel, "apply");
  assert.equal(successes.length, 0);
  assert.equal(errors.length, 1);
  denied.clear();
  data.delete("daily-settings:b");
  manager.apply();
  assert.deepEqual(writes, [
    "daily-settings:a",
    "daily-settings:b",
    "daily-settings:c",
  ]);
  assert.equal(manager.panel, null);
  manager.openReferences();
  manager.filterId = "101";
  assert.equal(manager.visibleReferences.length, 3);
  manager.back();
  manager.remove("101");
  assert.deepEqual(JSON.parse(data.get(key)), [legacy[1]]);
  manager.openReferences();
  assert.equal(manager.visibleReferences[0].label, "模板已删除");
  assert.equal(JSON.parse(data.get("daily-settings:a")).bossTimes, 4);
});
