export const NIGHTMARE_CHARM_LAYERS = Object.freeze([1, 2, 3, 4, 5, 6]);
export const DEFAULT_NIGHTMARE_CHARM_LAYERS = Object.freeze([2, 5]);
export const DEFAULT_CHARM_PRIORITY = Object.freeze([2, 5, 1, 3, 4, 6]);
export const DEFAULT_CHARM_TARGETS = Object.freeze({
  1: 1,
  2: 1,
  3: 1,
  4: 1,
  5: 1,
  6: 1,
});

export const NIGHTMARE_CHARM_COMMANDS = Object.freeze({
  getRoleInfo: "nightmare_getroleinfo",
  getCharm: "nightmare_getcharm",
  buyCharm: "nightmare_buycharm",
});

const CHARM_COSTS = Object.freeze({
  1: 10,
  2: 10,
  3: 10,
  4: 20,
  5: 30,
  6: 40,
});

const CHARM_BUY_COOLDOWN_MS = 2_000;
const defaultSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function numberValue(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function integerInRange(value, fallback, min, max) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, Math.trunc(parsed)));
}

function uniqueStrings(value) {
  if (!Array.isArray(value)) return [];
  return [
    ...new Set(
      value.map((entry) => String(entry ?? "").trim()).filter(Boolean),
    ),
  ];
}

export function normalizeNightmareCharmSettings(input = {}) {
  const requestedPriority = uniqueStrings(input.priority)
    .map(Number)
    .filter(
      (layer) =>
        Number.isInteger(layer) && NIGHTMARE_CHARM_LAYERS.includes(layer),
    );
  const priority = [
    ...new Set([
      ...requestedPriority,
      ...DEFAULT_CHARM_PRIORITY,
      ...NIGHTMARE_CHARM_LAYERS,
    ]),
  ];
  const source =
    input.targets && typeof input.targets === "object" ? input.targets : {};
  const targets = Object.fromEntries(
    NIGHTMARE_CHARM_LAYERS.map((layer) => [
      layer,
      integerInRange(
        source[layer] ?? source[String(layer)],
        DEFAULT_CHARM_TARGETS[layer],
        0,
        50,
      ),
    ]),
  );
  return { priority, targets };
}

export function normalizeSelectedCharmSettings(input = {}) {
  const settings = normalizeNightmareCharmSettings(input);
  const targetSource =
    input.targets && typeof input.targets === "object" ? input.targets : {};
  const requestedLayers = Array.isArray(input.layers)
    ? uniqueStrings(input.layers)
        .map(Number)
        .filter(
          (layer) =>
            Number.isInteger(layer) && NIGHTMARE_CHARM_LAYERS.includes(layer),
        )
    : Object.keys(targetSource)
        .map(Number)
        .filter(
          (layer) =>
            Number.isInteger(layer) && NIGHTMARE_CHARM_LAYERS.includes(layer),
        );
  const selectedLayers = new Set(requestedLayers);
  return {
    ...settings,
    targets: Object.fromEntries(
      NIGHTMARE_CHARM_LAYERS.map((layer) => [
        layer,
        selectedLayers.has(layer)
          ? integerInRange(
              targetSource[layer] ?? targetSource[String(layer)],
              1,
              1,
              50,
            )
          : 0,
      ]),
    ),
  };
}

export function normalizeTaskCharmSettings(task = {}) {
  const layers = Array.isArray(task?.charmLayers)
    ? task.charmLayers
    : DEFAULT_NIGHTMARE_CHARM_LAYERS;
  const targets =
    task?.charmTargets && typeof task.charmTargets === "object"
      ? task.charmTargets
      : DEFAULT_CHARM_TARGETS;
  return normalizeSelectedCharmSettings({ layers, targets });
}

export function resolveTokenRoleId(token) {
  const explicit = Number(token?.expectedRoleId ?? token?.expected_role_id);
  if (Number.isInteger(explicit) && explicit > 0) return explicit;
  const match = String(token?.name || "").match(/-(\d{5,})\s*$/);
  if (match) return Number(match[1]);
  const direct = Number(token?.roleId);
  if (Number.isInteger(direct) && direct > 0) return direct;
  return 0;
}

export function normalizeNumberMap(value) {
  if (value instanceof Map) {
    return Object.fromEntries(
      [...value.entries()].map(([key, entry]) => [
        String(key),
        numberValue(entry),
      ]),
    );
  }
  if (Array.isArray(value)) {
    return Object.fromEntries(
      value.map((entry, index) => [
        String(entry?.id ?? entry?.layer ?? index + 1),
        numberValue(entry?.count ?? entry?.num ?? entry?.value),
      ]),
    );
  }
  if (!value || typeof value !== "object") return {};
  return Object.fromEntries(
    Object.entries(value).map(([key, entry]) => [
      String(key),
      numberValue(entry?.count ?? entry?.num ?? entry?.value ?? entry),
    ]),
  );
}

export function extractNightmareRoleInfo(response) {
  return response?.nightMareData || response?.nightMare || response || null;
}

function startOfShanghaiWeek(date = new Date()) {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const parts = Object.fromEntries(
    formatter
      .formatToParts(date)
      .filter((entry) => entry.type !== "literal")
      .map((entry) => [entry.type, entry.value]),
  );
  const midnight = Date.parse(
    `${parts.year}-${parts.month}-${parts.day}T00:00:00+08:00`,
  );
  const weekday = new Date(
    `${parts.year}-${parts.month}-${parts.day}T12:00:00Z`,
  ).getUTCDay();
  const daysFromMonday = weekday === 0 ? 6 : weekday - 1;
  return midnight - daysFromMonday * 24 * 60 * 60 * 1000;
}

export function getCharmCounts(roleInfo) {
  const nightmare = extractNightmareRoleInfo(roleInfo) || {};
  return normalizeNumberMap(nightmare.charmData);
}

export function areCharmCountsCurrent(roleInfo, now = new Date()) {
  const nightmare = extractNightmareRoleInfo(roleInfo) || {};
  const resetAt = numberValue(nightmare.charmResetTime);
  if (!resetAt) return true;
  return (
    startOfShanghaiWeek(new Date(resetAt * 1000)) === startOfShanghaiWeek(now)
  );
}

export function getCharmInventoryNeeds(
  counts,
  targets = DEFAULT_CHARM_TARGETS,
  priority = DEFAULT_CHARM_PRIORITY,
) {
  const normalizedCounts = normalizeNumberMap(counts);
  const normalizedTargets = normalizeNumberMap(targets);
  const order = [...new Set([...priority, ...NIGHTMARE_CHARM_LAYERS])];
  return order
    .map(Number)
    .filter((layer) => NIGHTMARE_CHARM_LAYERS.includes(layer))
    .map((layer) => ({
      layer,
      current: numberValue(normalizedCounts[layer]),
      target: numberValue(
        normalizedTargets[layer],
        DEFAULT_CHARM_TARGETS[layer] || 1,
      ),
    }))
    .filter((entry) => entry.current < entry.target);
}

function charmLeftMap(response) {
  return normalizeNumberMap(
    response?.charmLeftNumMap ||
      response?.getData?.()?.charmLeftNumMap ||
      response,
  );
}

function roleServerId(response) {
  const role = response?.role || response?.roleInfo || response || {};
  return (
    role.serverID ??
    role.serverId ??
    response?.serverID ??
    response?.serverId ??
    ""
  );
}

function charmCost(layer) {
  return CHARM_COSTS[layer] || 10;
}

/**
 * Buy only the selected charm layers, never polling an empty shop.
 * @param {Function} send Game command transport.
 * @param {object} options Account, target settings and test hooks.
 * @param {number} options.roleId Live role ID for ten-hall requests.
 * @param {number|null} [options.expectedRoleId] Expected role ID for identity checks.
 * @param {object} options.charmSettings Selected charm layers and target counts.
 * @param {Function} [options.log] Progress logger.
 * @param {Function} [options.sleep] Delay implementation.
 * @param {Function} [options.now] Clock implementation.
 * @param {number} [options.buyCooldownMs] Delay between purchases.
 * @returns {Promise<object>} Purchase result for batch logs and status UI.
 */
export async function runNightmareCharmPurchase(
  send,
  {
    roleId,
    expectedRoleId = null,
    charmSettings,
    log = () => {},
    sleep = defaultSleep,
    now = () => Date.now(),
    buyCooldownMs = CHARM_BUY_COOLDOWN_MS,
  } = {},
) {
  const settings = normalizeNightmareCharmSettings(charmSettings);
  const targetLayers = NIGHTMARE_CHARM_LAYERS.filter(
    (layer) => numberValue(settings.targets[layer]) > 0,
  );
  if (targetLayers.length === 0) {
    return {
      success: true,
      status: "warning",
      message: "该任务没有选择任何符咒层，本次未查询库存或购买",
      purchased: [],
      skipped: [],
      alreadyOwned: [],
      missing: [],
      counts: {},
    };
  }

  const roleResponse = await send("role_getroleinfo", {}, 15_000);
  const serverId = roleServerId(roleResponse);
  let roleInfo = await send(
    NIGHTMARE_CHARM_COMMANDS.getRoleInfo,
    { roleId: numberValue(roleId) },
    10_000,
  );
  let nightmareInfo = extractNightmareRoleInfo(roleInfo) || {};
  if (
    expectedRoleId != null &&
    nightmareInfo.roleId != null &&
    String(nightmareInfo.roleId) !== String(expectedRoleId)
  ) {
    throw new Error(
      `抢符咒角色不匹配：预期 ${expectedRoleId}，实际 ${nightmareInfo.roleId}`,
    );
  }

  let counts = areCharmCountsCurrent(roleInfo, new Date(now()))
    ? getCharmCounts(roleInfo)
    : {};
  const purchased = [];
  const skipped = [];
  const alreadyOwned = targetLayers.filter(
    (layer) =>
      numberValue(counts[layer]) >= numberValue(settings.targets[layer]),
  );
  for (const layer of alreadyOwned) {
    log(
      `第 ${layer} 层符咒已拥有 ${numberValue(counts[layer])} 张，无需购买`,
      "info",
    );
  }

  let needs = getCharmInventoryNeeds(
    counts,
    settings.targets,
    settings.priority,
  );
  if (needs.length === 0) {
    return {
      success: true,
      status: "info",
      message: `所选第 ${targetLayers.join("、")} 层符咒均已满足目标数量；已拥有跳过 ${alreadyOwned.join("、") || "无"}`,
      purchased,
      skipped,
      alreadyOwned,
      missing: [],
      counts,
    };
  }

  let lastLeft = {};
  try {
    const leftResponse = await send(
      NIGHTMARE_CHARM_COMMANDS.getCharm,
      { serverId },
      10_000,
    );
    lastLeft = charmLeftMap(leftResponse);
  } catch (error) {
    log(`查询符咒库存失败，本次不抢：${error.message}`, "warning");
    return {
      success: true,
      status: "warning",
      message: `查询符咒库存失败，本次未购买：${error.message}`,
      purchased,
      skipped,
      alreadyOwned,
      missing: needs.map((need) => ({ ...need, reason: "库存查询失败" })),
      counts,
    };
  }

  for (const need of needs) {
    let current = need.current;
    let stopReason = "";
    while (current < need.target) {
      const love = numberValue(nightmareInfo.love);
      if (love < charmCost(need.layer)) {
        stopReason = "爱心不足";
        log(
          `第 ${need.layer} 层符咒未抢到：爱心不足（需要 ${charmCost(need.layer)}，当前 ${love}）`,
          "warning",
        );
        break;
      }
      if (numberValue(lastLeft[need.layer]) <= 0) {
        stopReason = "商店库存不足";
        log(
          `第 ${need.layer} 层符咒未抢到：商店库存不足，不轮询等待`,
          "warning",
        );
        break;
      }
      try {
        const previous = current;
        const bought = await send(
          NIGHTMARE_CHARM_COMMANDS.buyCharm,
          { charmId: need.layer, buyNum: 1 },
          10_000,
        );
        const result = bought?.getData?.() || bought || {};
        if (result.success === false) {
          stopReason = "购买未成功";
          log(`第 ${need.layer} 层符咒购买未成功`, "warning");
          break;
        }
        current = Number.isFinite(Number(result.num))
          ? Number(result.num)
          : current + 1;
        if (current <= previous) {
          current = previous;
          stopReason = "购买后数量未更新";
          log(`第 ${need.layer} 层符咒购买后数量未更新，停止该层`, "warning");
          break;
        }
        if (Number.isFinite(Number(result.love))) {
          nightmareInfo.love = Number(result.love);
        } else {
          nightmareInfo.love = Math.max(0, love - charmCost(need.layer));
        }
        if (
          result.charmLeftNumMap &&
          typeof result.charmLeftNumMap === "object"
        ) {
          lastLeft = normalizeNumberMap(result.charmLeftNumMap);
        } else {
          lastLeft[need.layer] = Math.max(
            0,
            numberValue(lastLeft[need.layer]) - 1,
          );
        }
        purchased.push({
          layer: need.layer,
          count: current,
          love: numberValue(result.love, nightmareInfo.love),
        });
        log(
          `已抢到第 ${need.layer} 层符咒 ${current}/${need.target}，当前持有 ${current} 张`,
          "success",
        );
      } catch (error) {
        stopReason = `购买失败: ${error.message}`;
        log(`第 ${need.layer} 层符咒购买失败：${error.message}`, "warning");
        break;
      }
      if (current < need.target && buyCooldownMs > 0) {
        await sleep(buyCooldownMs);
      }
    }
    if (current < need.target) {
      skipped.push({
        ...need,
        current,
        reason: stopReason || "未完成",
      });
    }
  }

  roleInfo = await send(
    NIGHTMARE_CHARM_COMMANDS.getRoleInfo,
    { roleId: numberValue(roleId) },
    10_000,
  );
  nightmareInfo = extractNightmareRoleInfo(roleInfo) || {};
  counts = areCharmCountsCurrent(roleInfo, new Date(now()))
    ? getCharmCounts(roleInfo)
    : {};
  needs = getCharmInventoryNeeds(counts, settings.targets, settings.priority);
  const missing = needs.map((need) => {
    const known = skipped.find((entry) => entry.layer === need.layer);
    return {
      ...need,
      reason:
        known?.reason ||
        (numberValue(lastLeft[need.layer]) <= 0 ? "商店库存不足" : "未完成"),
    };
  });
  if (needs.length === 0) {
    return {
      success: true,
      status: skipped.length ? "warning" : "success",
      message: `所选层符咒目标已完成；已拥有 ${alreadyOwned.join("、") || "无"}；本次抢到 ${purchased.map((entry) => entry.layer).join("、") || "无"}`,
      purchased,
      skipped,
      alreadyOwned,
      missing: [],
      counts,
    };
  }

  const missingText = missing
    .map((entry) => `第${entry.layer}层（${entry.reason}）`)
    .join("、");
  const summary = `所选层符咒未补齐：${missingText}；本次抢到 ${purchased.map((entry) => entry.layer).join("、") || "无"}；已拥有跳过 ${alreadyOwned.join("、") || "无"}`;
  log(summary, "warning");
  return {
    success: true,
    status: "warning",
    message: summary,
    purchased,
    skipped,
    alreadyOwned,
    missing,
    counts,
  };
}
