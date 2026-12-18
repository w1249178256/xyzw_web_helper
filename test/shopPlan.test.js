import assert from "node:assert/strict";
import test from "node:test";
import {
  loadShopPlan,
  quoteGoods,
  saveShopPlan,
} from "../src/utils/shopPlan.js";

test("market plans are scoped to the active account and invalid thresholds are ignored", () => {
  const cache = new Map();
  const storage = {
    getItem: (k) => cache.get(k),
    setItem: (k, v) => cache.set(k, v),
  };
  saveShopPlan("a", { 1: 200, 2: -1, 3: 1.5, 4: null, 500: 1 }, storage);
  assert.deepEqual(loadShopPlan("a", storage), { 1: 200 });
  assert.deepEqual(loadShopPlan("b", storage), {});
  assert.throws(() => saveShopPlan("", { 1: 1 }, storage));
  cache.set("shop_plan_a", "{");
  assert.deepEqual(loadShopPlan("a", storage), {});
});
test("only valid unsold rows within the local target appear as matches", () => {
  const plan = { 1: 200, 2: 200, 3: 100, 4: 100, 5: 300 };
  const quotes = quoteGoods(
    {
      goodsList: {
        1: { discount: 0.5 },
        2: { discount: 0.3, buy_quantity: 1 },
        3: { discount: 0.9 },
        4: { discount: -1 },
        5: null,
        500: {},
      },
    },
    plan,
  );
  assert.deepEqual(
    quotes.filter((q) => q.matches).map((q) => q.id),
    [1],
  );
  assert.equal(quotes.find((q) => q.id === 2).price, 113);
  assert.equal(quotes.find((q) => q.id === 4).price, null);
  assert.throws(() => quoteGoods({}, plan));
});
