import assert from "node:assert/strict";
import test from "node:test";
import { selectAllTokenIds } from "../src/utils/gameSelection.js";
import {
  parseTokenSortConfig,
  sortTokens,
  useTokenSort,
} from "../src/utils/tokenSort.js";
import {
  connectionDisplay,
  filterAccounts,
  formatTokenTime,
  isPermanentToken,
  maskToken,
  moveToken,
} from "../src/views/TokenImport/tokenPresentation.js";

test("invalid account preferences fall back to the creation order without breaking the page", () => {
  for (const value of [null, "", "{", "null", "[]", '{"field":"token"}']) {
    assert.deepEqual(parseTokenSortConfig(value), {
      field: "createdAt",
      direction: "asc",
    });
  }
  assert.deepEqual(
    parseTokenSortConfig('{"field":"manual","direction":"desc"}'),
    { field: "manual", direction: "desc" },
  );
});

test("sorting handles numeric servers, missing dates and equal names without mutating the saved order", () => {
  const items = [
    { id: "a", name: "Alpha", server: 9, lastUsed: "2025-04-01" },
    { id: "b", name: "bravo", server: "8", lastUsed: "bad" },
    { id: "c", name: "ALPHA" },
  ];
  const order = (field, direction) =>
    sortTokens(items, { field, direction }).map((item) => item.id);
  assert.deepEqual(order("server", "asc"), ["c", "b", "a"]);
  assert.deepEqual(order("name", "desc"), ["b", "a", "c"]);
  assert.deepEqual(order("lastUsed", "asc"), ["b", "c", "a"]);
  assert.deepEqual(order("manual", "desc"), ["a", "b", "c"]);
});

test("both pages restore the same manual order after sorting on a numeric server", () => {
  const saved = new Map();
  const storage = {
    getItem: (key) => saved.get(key),
    setItem: (key, value) => saved.set(key, value),
  };
  const items = [
    { id: "a", name: "a", server: 1, createdAt: "2025-01-01" },
    { id: "b", name: "b", server: "3", createdAt: "2025-01-02" },
    { id: "c", name: "c", server: 2, createdAt: "2025-01-03" },
  ];
  const accountPage = useTokenSort(() => items, storage);
  accountPage.toggleSort("server");
  accountPage.toggleSort("server");
  const manual = moveToken(accountPage.sortedTokens.value, "a", "c");
  accountPage.toggleSort("manual");
  assert.deepEqual(JSON.parse(saved.get("tokenSortConfig")), {
    field: "manual",
    direction: "desc",
  });
  const batchPage = useTokenSort(() => manual, storage);
  assert.deepEqual(
    batchPage.sortedTokens.value.map(({ id }) => id),
    ["b", "a", "c"],
  );
  batchPage.toggleSort("server");
  assert.deepEqual(
    batchPage.sortedTokens.value.map(({ id }) => id),
    ["a", "c", "b"],
  );
  const reopened = useTokenSort(() => manual, storage);
  assert.deepEqual(reopened.sortConfig.value, {
    field: "server",
    direction: "asc",
  });
  reopened.toggleSort("manual");
  assert.deepEqual(
    reopened.sortedTokens.value.map(({ id }) => id),
    ["b", "a", "c"],
  );
});

test("dragging follows the current display order after a refresh and ignores stale drops", () => {
  const saved = [{ id: 1 }, { id: 2 }, { id: 3 }];
  const visible = [saved[2], saved[0], saved[1]];
  const reordered = moveToken(visible, 3, 2);
  assert.deepEqual(
    reordered.map((token) => token.id),
    [1, 2, 3],
  );
  assert.deepEqual(moveToken(reordered, 3, 1), visible);
  for (const [from, to] of [
    [3, 3],
    [null, 1],
    [4, 2],
    [3, 4],
  ]) {
    assert.equal(moveToken(visible, from, to), visible);
  }
});

test("a connected socket is presented as signed in only after authentication", () => {
  assert.equal(connectionDisplay("connected", false).label, "登录中");
  assert.equal(connectionDisplay("connected", true).label, "已连接");
  assert.notEqual(
    connectionDisplay("disconnected").tone,
    connectionDisplay("error").tone,
  );
});

test("card details mask short values, reject malformed dates and show the correct storage status", () => {
  assert.equal(maskToken("abcd1234"), "••••");
  assert.equal(maskToken("1234middle5678"), "1234***5678");
  for (const value of [null, undefined, "", "invalid"])
    assert.equal(formatTokenTime(value), "—");
  assert.equal(isPermanentToken({ importMethod: "manual" }), false);
  assert.equal(
    isPermanentToken({ importMethod: "manual", upgradedToPermanent: true }),
    true,
  );
  for (const importMethod of [
    "bin",
    "mobile",
    "url",
    "wxQrcode",
    "wxForceLogout",
  ])
    assert.equal(isPermanentToken({ importMethod }), true);
});

test("search matches visible account fields and keeps out-of-filter selections intact", () => {
  const rows = [
    { id: 1, name: "Example", server: 102 },
    { id: 2, name: "另一位", remark: "主号", token: "private" },
  ];
  assert.equal(filterAccounts(rows, " "), rows);
  assert.deepEqual(filterAccounts(rows, " EXAM "), [rows[0]]);
  assert.deepEqual(filterAccounts(rows, "102"), [rows[0]]);
  assert.deepEqual(filterAccounts(rows, "private"), []);
  const visible = filterAccounts(rows, "主号");
  const original = new Set([1]);
  const next = selectAllTokenIds(visible, original, true);
  assert.deepEqual([...next], [1, 2]);
  assert.deepEqual([...original], [1]);
  assert.deepEqual(selectAllTokenIds(visible, next, false), original);
});
