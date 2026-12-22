// 功法残卷赠送上限（取自游戏配置 LegacyGiftConf / LegacyGiftTaskConf / LegacyConstant）
// 索引 = VIP 等级 0~18；VIP 低于 5 的档位 giftDustMax 为 0，即不可赠送
export const GIFT_DUST_MAX_BY_VIP = [
    0, 0, 0, 0, 0, 500, 600, 700, 800, 900, 1000, 1000, 1000, 1000, 1000, 1000,
    1000, 1000, 1000,
];

// 赠送任务（十殿试炼 / 盐场击杀）领取后给的每日上限加成，按 VIP 取档
export const GIFT_TASK_BONUS = {
    1: [
        50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 1000, 1000, 1000, 1000,
        1000, 1000, 1000, 1000, 1000,
    ],
    2: [
        100, 200, 400, 600, 800, 1000, 1200, 1400, 1600, 1800, 2000, 2000, 2000,
        2000, 2000, 2000, 2000, 2000, 2000,
    ],
    3: [
        120, 240, 480, 720, 960, 1200, 1440, 1680, 1920, 2160, 2400, 2400, 2400,
        2400, 2400, 2400, 2400, 2400, 2400,
    ],
    4: [
        30, 60, 120, 180, 240, 300, 360, 420, 480, 540, 600, 600, 600, 600, 600,
        600, 600, 600, 600,
    ],
    5: [
        150, 300, 600, 900, 1200, 1500, 1800, 2100, 2400, 2700, 3000, 3000, 3000,
        3000, 3000, 3000, 3000, 3000, 3000,
    ],
};

// 单次赠送最多 9999 张（LegacyConstant.giftDustMaxAmountOnce）
export const GIFT_MAX_ONCE = 9999;

// 特权解封后的"无限"标记（服务端 legacyGiftLimit 返回 999999999）
export const GIFT_UNLIMITED = 999999999;

// 凝神香特权（LegacyChargeReward）：按当季累计充值（单位：分）解锁
// giftUnlimited=1 时功法残卷的赠送/接收数量无限制；collectTimeAdd 为探索挂机上限增加秒数
export const LEGACY_PRIVILEGE_TIERS = [
    { id: 1, spendCents: 0, giftUnlimited: false, collectTimeAdd: 0, name: "未激活" },
    {
        id: 2,
        spendCents: 3000,
        giftUnlimited: true,
        collectTimeAdd: 43200,
        name: "凝神香·一",
    },
    {
        id: 3,
        spendCents: 8800,
        giftUnlimited: true,
        collectTimeAdd: 43200,
        name: "凝神香·二",
    },
    {
        id: 4,
        spendCents: 15800,
        giftUnlimited: true,
        collectTimeAdd: 64800,
        name: "凝神香·三",
    },
];

// role.statisticsTime 里按当季记录充值时间，跨季残留超过 28 天即视为失效
export const PRIVILEGE_SEASON_WINDOW = 28 * 24 * 3600;

const vipIndex = (vip) => {
    const v = Number(vip);
    if (!Number.isFinite(v) || v < 0) return 0;
    return Math.min(18, Math.floor(v));
};

/** 取角色当前生效的凝神香特权档位（无特权返回 id 1） */
export function legacyPrivilegeTier(role, nowSec) {
    const base = LEGACY_PRIVILEGE_TIERS[0];
    if (!role || typeof role !== "object") return base;
    const stats = role.statistics || {};
    const times = role.statisticsTime || {};
    const cents = Math.max(0, Math.floor(Number(stats["legacy:charge"]) || 0));
    if (cents <= 0) return base;
    const lastAt = Number(times["legacy:charge"]) || 0;
    const now = Number(nowSec) || Math.floor(Date.now() / 1000);
    if (lastAt > 0 && now - lastAt > PRIVILEGE_SEASON_WINDOW) return base;
    let best = base;
    for (const tier of LEGACY_PRIVILEGE_TIERS) {
        if (cents >= tier.spendCents) best = tier;
    }
    return best;
}

/** 特权给探索挂机上限增加的秒数（凝神香一/二 +12h，三 +18h） */
export function legacyPrivilegeCollectTimeAdd(role) {
    return legacyPrivilegeTier(role).collectTimeAdd;
}

/** 每日赠送上限 = VIP 档基础上限 + 已领取的赠送任务加成（特权解封则无限） */
export function legacyGiftDailyLimit(vip, claimedTaskIds = [], role = null) {
    const privilege = legacyPrivilegeTier(role);
    if (privilege.giftUnlimited) return GIFT_UNLIMITED;
    const i = vipIndex(vip);
    let total = GIFT_DUST_MAX_BY_VIP[i] || 0;
    for (const id of claimedTaskIds) {
        const row = GIFT_TASK_BONUS[Number(id)];
        if (row) total += Number(row[i]) || 0;
    }
    return total;
}

/** 今日已送出的残卷数：优先 sendItemCnt（按张计），其次 sendGiftCnt */
export function legacyGiftUsed(roleLegacy) {
    if (!roleLegacy || typeof roleLegacy !== "object") return 0;
    const pick = (key) => {
        const v = Number(roleLegacy[key]);
        return Number.isFinite(v) && v > 0 ? v : 0;
    };
    return pick("sendItemCnt") || pick("sendGiftCnt") || 0;
}

/**
 * 本次可赠送的功法残卷数量 = min(持有量, 今日剩余可赠送量)
 * @param {object} tokenStore - 用于发送 legacy_getinfo 的 tokenStore
 * @param {string} tokenId - 角色 token id
 * @param {object} role - roleInfo.role，用于取 VIP 和凝神香特权
 * @param {number} maxCount - 当前持有的残卷数量
 * @returns {Promise<number>} 本次可赠送数量
 */
export async function legacyGiftSendCount(
    tokenStore,
    tokenId,
    role,
    maxCount = GIFT_MAX_ONCE,
) {
    const legacyInfo = await tokenStore.sendMessageWithPromise(
        tokenId,
        "legacy_getinfo",
        {},
        5000,
    );
    const roleLegacy = legacyInfo?.roleLegacy;
    const availableCount = Math.max(
        0,
        legacyGiftDailyLimit(
            role?.vip,
            legacyGiftClaimedTasks(roleLegacy),
            role,
        ) - legacyGiftUsed(roleLegacy),
    );
    return Math.min(Math.max(0, Number(maxCount) || 0), availableCount);
}

/** 从 legacy_getinfo 响应里取出 giftTaskClaim 的已领任务 id 列表 */
export function legacyGiftClaimedTasks(roleLegacy) {
    if (!roleLegacy || typeof roleLegacy !== "object") return [];
    const claim = roleLegacy.giftTaskClaim;
    if (!claim) return [];
    if (Array.isArray(claim)) {
        return claim.map((v) => Number(v)).filter((v) => Number.isFinite(v));
    }
    if (typeof claim === "object") {
        return Object.keys(claim)
            .map((k) => Number(k))
            .filter((v) => Number.isFinite(v));
    }
    return [];
}
