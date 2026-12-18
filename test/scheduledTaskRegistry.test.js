import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";
import {
  availableTasks,
  migrateScheduledTasks,
} from "../src/utils/batch/constants.js";

const source = await readFile(
  new URL("../src/views/BatchDailyTasks.vue", import.meta.url),
  "utf8",
);
const script = source.match(/<script setup>([\s\S]*?)<\/script>/)[1];
const ast = ts.createSourceFile(
  "BatchDailyTasks.js",
  script,
  ts.ScriptTarget.ES2022,
  true,
);
const declaration = ast.statements.find(
  (node) =>
    ts.isFunctionDeclaration(node) && node.name.text === "getScheduledTask",
);
const functions = Object.fromEntries(
  availableTasks.map(({ value }) => [value, () => value]),
);
const context = vm.createContext({ ...functions });
vm.runInContext(declaration.getText(ast), context);

test("retired treasure tasks do not block other scheduled actions", () => {
  const mixed = {
    id: 1,
    enabled: true,
    selectedTasks: ["batchbaoku13", "startBatch", "batchbaoku45", "unknown"],
  };
  const retired = { id: 2, enabled: true, selectedTasks: ["batchbaoku45"] };
  assert.deepEqual(migrateScheduledTasks([mixed, retired]), [
    { ...mixed, selectedTasks: ["startBatch", "unknown"] },
    { ...retired, enabled: false, selectedTasks: [] },
  ]);
  assert.deepEqual(migrateScheduledTasks(null), []);
});

test("every configured scheduled task resolves to its existing implementation", () => {
  for (const { value } of availableTasks) {
    assert.equal(context.getScheduledTask(value), functions[value], value);
  }
});

test("unknown task identifiers cannot evaluate source or resolve inherited properties", () => {
  for (const value of [
    "missing",
    "constructor",
    "toString",
    "__proto__",
    "globalThis.executed = true",
  ]) {
    assert.equal(context.getScheduledTask(value), undefined);
  }
  assert.equal(context.executed, undefined);
});

test("imported schedules run the combined tower task once without replaying its steps", () => {
  const combined = "batchUseAndMergeItems";
  const [mixed, single] = migrateScheduledTasks([
    {
      selectedTasks: [
        "climbWeirdTower",
        "batchUseItems",
        combined,
        "batchMergeItems",
        combined,
        "batchClaimFreeEnergy",
        "startBatch",
      ],
    },
    { selectedTasks: ["batchClaimFreeEnergy", "batchMergeItems"] },
  ]);
  assert.deepEqual(mixed.selectedTasks, [
    "climbWeirdTower",
    combined,
    "startBatch",
  ]);
  assert.deepEqual(single.selectedTasks, [
    "batchClaimFreeEnergy",
    "batchMergeItems",
  ]);
});
