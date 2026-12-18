import assert from "node:assert/strict";
import test from "node:test";
import {
  availableTasks,
  migrateScheduledTasks,
} from "../src/utils/batch/constants.js";

import { createScheduledTaskResolver } from "../src/utils/batch/scheduleQueue.js";

const functions = Object.fromEntries(
  availableTasks.map(({ value }) => [value, () => value]),
);
const getScheduledTask = createScheduledTaskResolver({
  ...functions,
  queryLegionById: () => {},
  batchApexGuess: () => {},
});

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

test("every configured scheduled task resolves to its supplied function", () => {
  for (const { value } of availableTasks) {
    assert.equal(getScheduledTask(value), functions[value], value);
  }
});

test("unknown task identifiers cannot evaluate source or resolve inherited properties", () => {
  for (const value of [
    "missing",
    "queryLegionById",
    "batchApexGuess",
    "constructor",
    "toString",
    "__proto__",
    "globalThis.executed = true",
  ]) {
    assert.equal(getScheduledTask(value), undefined);
  }
  assert.equal(
    createScheduledTaskResolver(Object.create(functions))("startBatch"),
    undefined,
  );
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
