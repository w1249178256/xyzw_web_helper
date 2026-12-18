import assert from "node:assert/strict";
import test from "node:test";
import { nextTick, shallowRef } from "vue";
import * as heroes from "../src/components/rank/rankHeroView.js";
import * as rank from "../src/components/rank/rankListView.js";
import * as image from "../src/components/rank/useRankImageExport.js";

test("player ranks stay sorted across pages even when IDs are integer keys", async () => {
  const members = shallowRef(
    Object.fromEntries(
      Array.from({ length: 101 }, (_, i) => [i + 1, { rank: 101 - i }]),
    ),
  );
  const { rows, currentPage, total } = rank.usePlayerRankPage(
    () => members.value,
  );
  assert.equal(total.value, 101);
  assert.equal(rows.value.length, 100);
  assert.deepEqual(rows.value[0], ["101", { rank: 1 }]);
  assert.equal(rows.value.at(-1)[1].rank, 100);
  currentPage.value = 2;
  assert.deepEqual(rows.value, [["1", { rank: 101 }]]);
  members.value = { 7: { rank: "2" }, 12: { rank: "1" } };
  await nextTick();
  assert.equal(currentPage.value, 1);
  assert.deepEqual(
    rows.value.map(([id]) => id),
    ["12", "7"],
  );
  members.value = null;
  assert.deepEqual(rows.value, []);
});

test("ranking values accept numeric text and missing scores while preserving units", () => {
  assert.equal(rank.formatScore("321.5"), "322");
  for (const score of [null, undefined, "", "unknown", 0])
    assert.equal(rank.formatScore(score), "0");
  assert.equal(rank.formatPower(9999), "9999");
  assert.equal(rank.formatPower("12500"), "1.25万");
  assert.equal(rank.formatPower(100000000), "1.00亿");
});

test("gold uses the loaded range and route keeps server rank and original score when details are missing", () => {
  const list = [
    { id: 8, rank: 36, score: 20, sRScore: 0 },
    { id: 9, rank: 37, score: 19 },
  ];
  const gold = rank.clubRankRows(list, 101);
  assert.deepEqual(
    gold.map((row) => [row.rank, row.score]),
    [
      [101, 20],
      [102, 19],
    ],
  );
  const route = rank.clubRankRows(list);
  assert.deepEqual(
    route.map((row) => [row.rank, row.score]),
    [
      [36, 0],
      [37, 19],
    ],
  );
  assert.equal(list[0].rank, 36);
});

test("image export expands only the cloned table and waits for rendering before reporting success", async () => {
  const events = [];
  const header = { style: { position: "sticky" } };
  const clone = {
    style: {},
    scrollTop: 100,
    scrollLeft: 50,
    querySelector: () => header,
  };
  const live = {
    style: { overflow: "auto" },
    scrollHeight: 3200,
    scrollWidth: 1100,
  };
  const message = {
    success: () => events.push("success"),
    error: () => events.push("error"),
  };
  const { table, exporting, exportImage } = image.useRankImageExport(
    message,
    async (target, options) => {
      assert.equal(target, live);
      assert.equal(options.width, 1100);
      options.onclone({}, clone);
      return "canvas";
    },
    (canvas, filename) => events.push([canvas, filename]),
  );
  table.value = live;
  const pending = exportImage("榜单.png");
  assert.equal(exporting.value, true);
  assert.deepEqual(events, []);
  await pending;
  assert.deepEqual(events, [["canvas", "榜单.png"], "success"]);
  assert.equal(clone.style.overflow, "visible");
  assert.equal(clone.scrollTop, 0);
  assert.equal(clone.scrollLeft, 0);
  assert.equal(header.style.position, "static");
  assert.deepEqual(live.style, { overflow: "auto" });
  assert.equal(exporting.value, false);
});

test("render failure restores the export button without a false success or download", async () => {
  const events = [];
  const message = {
    success: () => events.push("success"),
    error: () => events.push("error"),
  };
  const { table, exporting, exportImage } = image.useRankImageExport(
    message,
    async () => {
      throw new Error("capture failed");
    },
    () => events.push("download"),
  );
  table.value = { scrollWidth: 800, scrollHeight: 1600 };
  await exportImage("榜单.png");
  assert.deepEqual(events, ["error"]);
  assert.equal(exporting.value, false);
});

test("gold spreadsheet rows keep data when the announcement is blank and score is text", () => {
  const source = [
    { id: 10, announcement: 0, score: "8.5" },
    { id: 11, announcement: "曦盟" },
  ];
  const rows = rank.goldExportRows(source);
  assert.deepEqual(rows, [
    { id: 10, announcement: "", score: 8.5 },
    { id: 11, announcement: "曦盟", score: 0 },
  ]);
  assert.equal(source[0].announcement, 0);
  assert.equal(source[0].score, "8.5");
});

test("partial equipment does not remove other heroes or change slot totals", () => {
  const equipment = {
    weapon: { quenches: [{ colorId: "6" }, null, { colorId: 5 }] },
    armor: {},
  };
  const hero = {
    heroId: 101,
    battleTeamSlot: 2,
    equipment,
    hB: { active: true, order: 3 },
  };
  const result = heroes.getHeroInfo({
    first: hero,
    second: { heroId: 102, battleTeamSlot: 1 },
    third: { heroId: 103, equipment: { weapon: {} } },
  });
  assert.equal(result.redCount, 1);
  assert.equal(result.holeCount, 2);
  assert.deepEqual(
    result.heroList.map((item) => item.heroId),
    [102, 101, 103],
  );
  const [empty, complete] = result.heroList;
  assert.deepEqual(heroes.equipmentSlots(empty.equipment), []);
  assert.equal(complete.HBlevel, 3);
  assert.equal(complete.HolyBeast, true);
  assert.equal(complete.heroName, "司马懿");
  assert.equal(complete.equipment, equipment);
  assert.deepEqual(heroes.equipmentSlots(complete.equipment), [
    [true, false],
    [],
  ]);
  assert.equal(heroes.getHeroInfo([hero]).heroList[0].red, 1);
});
