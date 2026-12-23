import { BLACK_MARKET_GOODS, getGoodsFinalPrice } from "./shopGoodsPrice.js";

function validTargets(items) {
  return Object.fromEntries(
    Object.entries(items ?? {}).filter(
      ([key, value]) =>
        Object.hasOwn(BLACK_MARKET_GOODS, key) &&
        Number.isSafeInteger(value) &&
        value > 0,
    ),
  );
}

export function loadShopPlan(id, storage) {
  if (!id) return {};
  try {
    const raw = (storage ?? localStorage).getItem(`shop_plan_${id}`);
    return validTargets(JSON.parse(raw)?.items);
  } catch {
    return {};
  }
}

export function saveShopPlan(id, targets, storage = localStorage) {
  if (!id) throw new Error("请先选择账号");
  const items = validTargets(targets);
  storage.setItem(`shop_plan_${id}`, JSON.stringify({ items }));
  return items;
}

// Estimated prices support comparisons only. The server controls the checkout price.
export function quoteGoods(response, targets) {
  const goods = response?.goodsList;
  if (!goods || typeof goods !== "object") throw new Error("未获取到商品列表");
  const byId = Array.isArray(goods)
    ? Object.fromEntries(
        goods.filter((row) => row?.goodsId).map((row) => [row.goodsId, row]),
      )
    : goods;
  return Object.entries(BLACK_MARKET_GOODS).map(([key, item]) => {
    const row = byId[key];
    const rate = Number(row?.discount ?? 0);
    const price =
      row &&
      typeof row === "object" &&
      Number.isFinite(rate) &&
      rate >= 0 &&
      rate <= 1
        ? getGoodsFinalPrice(key, rate)
        : null;
    const sold = Number(row?.buy_quantity ?? 0) > 0;
    return {
      id: Number(key),
      name: item.name,
      price,
      sold,
      matches: !sold && price !== null && price <= targets[key],
    };
  });
}
