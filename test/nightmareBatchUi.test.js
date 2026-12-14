import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { availableTasks } from "../src/utils/batch/constants.js";

const batchDaily = await readFile(
  new URL("../src/views/BatchDailyTasks.vue", import.meta.url),
  "utf8",
);
const batchIndex = await readFile(
  new URL("../src/utils/batch/index.js", import.meta.url),
  "utf8",
);
const websocket = await readFile(
  new URL("../src/utils/xyzwWebSocket.js", import.meta.url),
  "utf8",
);
const nightmareModal = await readFile(
  new URL(
    "../src/components/Nightmare/NightmareConfigModal.vue",
    import.meta.url,
  ),
  "utf8",
);
const nightmareTasks = await readFile(
  new URL("../src/utils/batch/tasksNightmare.js", import.meta.url),
  "utf8",
);

test("十殿抽奖 is a direct batch button and requires selected accounts", () => {
  assert.match(
    batchDaily,
    /@click="nightmareAutoLottery"[\s\S]{0,160}:disabled="isRunning \|\| selectedTokens\.length === 0"[\s\S]{0,80}十殿抽奖/,
  );
  assert.match(batchDaily, /createTasksNightmare\(createTaskDeps\(\)\)/);
  assert.match(
    batchDaily,
    /const \{[\s\S]{0,300}nightmareAutoLottery,[\s\S]{0,300}nightmareCharmPurchase,[\s\S]{0,300}\}\s*=\s*tasksNightmare/,
  );
  assert.match(
    batchIndex,
    /export \{ createTasksNightmare \} from "\.\/tasksNightmare\.js"/,
  );
  assert.equal(
    availableTasks.some((task) => task.value === "nightmareAutoLottery"),
    false,
  );
});

test("抢十殿符咒 is exposed as a dedicated scheduled task option", () => {
  assert.deepEqual(
    availableTasks.find((task) => task.value === "nightmareCharmPurchase"),
    { label: "抢十殿符咒", value: "nightmareCharmPurchase" },
  );
  assert.match(
    batchDaily,
    /name: "nightmare"[\s\S]{0,100}label: "十殿"[\s\S]{0,100}tasks: \["nightmareCharmPurchase"\]/,
  );
  assert.match(
    batchDaily,
    /taskForm\.selectedTasks\.includes\('nightmareCharmPurchase'\)/,
  );
  assert.match(batchDaily, /charmLayers,/);
  assert.match(batchDaily, /charmTargets,/);
  assert.match(
    batchDaily,
    /taskName === "nightmareCharmPurchase"[\s\S]{0,100}await taskFunction\(task\)/,
  );
});

test("ten-hall lottery and charm commands are registered with response mappings", () => {
  for (const command of [
    "nightmare_claimweekreward",
    "nightmare_clickturntable",
    "nightmare_claimturnrewardtimes",
    "nightmare_getcharm",
    "nightmare_buycharm",
  ]) {
    assert.match(websocket, new RegExp(`\\.register\\("${command}"\\)`));
    assert.match(websocket, new RegExp(`${command}resp: "${command}"`));
  }
  assert.match(websocket, /400340: "操作过快，请稍后重试"/);
  assert.match(websocket, /400312: "操作过快，请稍后再试"/);
});

test("retryable lottery failure waits for other accounts and retries only that account", async () => {
  const source = await readFile(
    new URL("../src/utils/batch/tasksNightmare.js", import.meta.url),
    "utf8",
  );
  assert.match(source, /LOTTERY_MAX_ROUNDS = 3/);
  assert.match(source, /LOTTERY_RETRY_DELAY_MS = 15_000/);
  assert.match(source, /pendingTokenIds = outcomes/);
  assert.match(source, /result\?\.retryable && !result\.success/);
});

test("自动十殿 only exposes browser-side manual configuration and execution", () => {
  assert.match(batchDaily, /十殿配置/);
  assert.match(batchDaily, /<NightmareConfigModal/);
  assert.match(batchDaily, /@execute="handleNightmareTeamExecute"/);
  assert.match(batchDaily, /await nightmareChallenge\(team\)/);
  assert.match(nightmareModal, /执行本队挑战/);
  assert.doesNotMatch(
    nightmareModal,
    /星级|saveNightmareSettings|startNightmareTeam/,
  );
  assert.match(nightmareTasks, /new NightmareRunner/);
  assert.match(nightmareTasks, /nightmare-manual-run:/);
  assert.match(nightmareTasks, /nightmarePaused/);
  assert.doesNotMatch(nightmareTasks, /nightmareStarChallenge/);
});

test("automatic ten-hall room and team protocols are registered", () => {
  for (const command of [
    "matchteam_create",
    "matchteam_join",
    "matchteam_memberprepare",
    "matchteam_getteaminfo",
    "matchteam_dismiss",
    "matchteam_getrandteamlist",
    "matchteam_openteam",
    "nightmare_getroominfo",
    "nightmare_setfighter",
    "nightmare_fight",
    "nightmare_leadercomplete",
    "nightmare_restore",
    "nightmare_dismiss",
  ]) {
    assert.match(websocket, new RegExp(`\\.register\\("${command}"`));
    assert.match(websocket, new RegExp(`${command}resp: "${command}"`));
  }
});
