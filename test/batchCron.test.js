import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateNextExecutionTime,
  calculateNextRuns,
  matchesCronExpression,
  parseCronField,
  validateCronExpression,
} from "../src/utils/batch/cronUtils.js";

const cron = (cronExpression) => ({ runType: "cron", cronExpression });

test("Sunday is 0 or 7, including ranges and the second entry of a special list", () => {
  const sunday = new Date(2026, 0, 4, 9);
  for (const field of ["0", "7", "5-7", "3#1,7#1", "7#1,3#1"]) {
    assert.equal(
      matchesCronExpression(`0 9 ? * ${field}`, sunday),
      true,
      field,
    );
  }
  assert.equal(
    matchesCronExpression("0 9 * * 2L,7L", new Date(2026, 0, 25, 9)),
    true,
  );
  assert.equal(
    matchesCronExpression("0 9 1W,15W * ?", new Date(2026, 0, 15, 9)),
    true,
  );
});

test("only complete numeric fields and supported calendar syntax pass validation", () => {
  for (const expression of [
    "5abc 9 * * *",
    "0 2.5 * * *",
    "*/5s 9 * * *",
    "1- 9 * * *",
    "0 ? * * *",
    "0 1 * 1W *",
    "1#1 9 * * *",
    "0 9 0W * *",
    "0 9 * * 8L",
    "0 9 * * 1#6",
    "0 9 * * * *",
  ]) {
    assert.equal(validateCronExpression(expression).valid, false, expression);
    assert.equal(
      matchesCronExpression(expression, new Date(2026, 0, 1, 9, 5)),
      false,
      expression,
    );
  }
});

test("preview, countdown and dispatch agree for special dates, steps and day OR weekday", () => {
  const cases = [
    ["0 9 ? * 7", new Date(2026, 0, 4, 9)],
    ["0 9 L * *", new Date(2026, 0, 31, 9)],
    ["0 9 3W * *", new Date(2026, 0, 2, 9)],
    ["0 9 17 * 1#1", new Date(2026, 0, 5, 9)],
    ["0 9 * * 7L", new Date(2026, 0, 25, 9)],
    ["0 9 29 2 *", new Date(2028, 1, 29, 9)],
    ["1-10/3,25 9 * * *", new Date(2026, 0, 1, 9, 4)],
  ];
  const after = new Date(2026, 0, 1, 9, 1, 35);
  for (const [expression, expected] of cases) {
    assert.deepEqual(
      calculateNextExecutionTime(cron(expression), after),
      expected,
      expression,
    );
    assert.equal(matchesCronExpression(expression, expected), true, expression);
    const [preview] = calculateNextRuns(...expression.split(" "), 1, after);
    assert.equal(
      preview,
      expected.toLocaleString("zh-CN", {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false,
      }),
    );
  }
});

test("malformed imported schedules cannot block countdowns or trigger a run", () => {
  for (const expression of [
    undefined,
    "*/0 * * * *",
    "1/-1 * * * *",
    "0-999999999 9 * * *",
    "0 9 31 2 *",
  ]) {
    assert.equal(calculateNextExecutionTime(cron(expression)), null);
    assert.equal(matchesCronExpression(expression), false);
  }
  assert.deepEqual(parseCronField("*/0", 0, 59), []);
  assert.equal(calculateNextExecutionTime({ runType: "daily" }), null);
  assert.equal(
    calculateNextExecutionTime({ runType: "daily", runTime: "24:15" }),
    null,
  );
  assert.deepEqual(
    calculateNextExecutionTime(
      { runType: "daily", runTime: "00:00" },
      new Date(2026, 11, 31, 23, 59),
    ),
    new Date(2027, 0, 1),
  );
});
