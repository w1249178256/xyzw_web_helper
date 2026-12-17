/**
 * 营地挑战（俱乐部战争 / 玩家口中的「篝火」）每日次数上限。
 *
 * 数值来自游戏配置 `ClubWarConstantConf`（快照可重新拉 config.json 核对）：
 *   challengeNum = 10                  每日可挑战次数
 *   SuccessfulChallengeNum = 3         每日最多成功次数
 *   extraChallengeNum = 5              通行证额外次数（10 + 5 = 15）
 *   extraSuccessfulChallengeNum = 2    通行证额外成功（3 + 2 = 5）
 *   passPrivilegeItemId = 41001        通行证道具 id
 *   matchDayBattleTime = [36000, 79200] 战斗开放 10:00-22:00
 *
 * 注意：成功次数用满后服务器不再允许出刀，所以 UI 侧要直接禁用「攻打」。
 */

export const WAR_MAX_ATTACK = 10;
export const WAR_MAX_SUCCESS = 3;
export const WAR_EXTRA_ATTACK = 5;
export const WAR_EXTRA_SUCCESS = 2;
export const WAR_PASS_ITEM_ID = 41001;

/**
 * 一个据点要累计被打多少次才算攻破（真机实测 5 次）。
 * 注意：是「总承受次数」达到 5，不是打赢 1 次就破——
 * 打赢只掉一条血，服务端返回的 defeated 才是最终依据。
 */
export const WAR_ATTACKS_TO_BREAK = 5;

/**
 * 在接口响应里找「是否已开通通行证」的痕迹。
 *
 * 官方没有给出固定字段，这里只扫浅层 key（privilege / pass / card / monthcard），
 * 并兼容通行证道具（41001）出现在背包里的情况。识别不到时按未开通处理，
 * 调用方应提供手动开关兜底。
 *
 * @param {...any} sources 任意接口响应（club_getinfo / role_getroleinfo 等）
 * @returns {boolean} 是否检测到通行证
 */
export function detectWarPrivilege(...sources) {
  const KEY_RE = /privilege|passcard|monthcard|battlepass|^pass$/i;
  const seen = new Set();
  const walk = (node, depth) => {
    if (!node || typeof node !== "object" || depth < 0 || seen.has(node)) {
      return false;
    }
    seen.add(node);
    if (Array.isArray(node)) {
      return node.some((item) => {
        if (item === WAR_PASS_ITEM_ID) return true;
        if (item && typeof item === "object") {
          const id = Number(item.itemId ?? item.id ?? 0);
          const num = Number(item.num ?? item.count ?? item.quantity ?? 0);
          if (id === WAR_PASS_ITEM_ID && num > 0) return true;
        }
        return walk(item, depth - 1);
      });
    }
    for (const [key, value] of Object.entries(node)) {
      if (KEY_RE.test(key)) {
        if (value === true) return true;
        if (typeof value === "number" && value > 0) return true;
        if (value && typeof value === "object") {
          const flag =
            value.enabled ??
            value.isBuy ??
            value.buy ??
            value.active ??
            value.expire ??
            0;
          if (flag === true || Number(flag) > 0) return true;
        }
      }
      if (value && typeof value === "object" && walk(value, depth - 1)) {
        return true;
      }
    }
    return false;
  };
  return sources.some((source) => walk(source, 2));
}

/**
 * 据点玉色与得分。
 *
 * 数据源（游戏远端 config.json）：
 *   ClubWarSlotConf  —— 据点 1~30 的 SlotType（1=最高档，共 3 个；2=9 个；3=18 个）
 *   ClubWarDanConf   —— 按段位给的得分表：score[9] / scorePrivilege[9]，
 *                       下标 = (SlotType-1)*3 + 难度(0=简单,1=困难,2=炼狱)
 *                       mobScore / mobScorePrivilege = 打宠物（保底位）的分
 *
 * 说明：真机界面上看到的「蓝玉/黄玉」，就对应 SlotType 的高/低档；
 * 下面 JADE_LABEL 只是展示用文案，如果和游戏里颜色不一致，改这里即可。
 */

/** 据点序号 → SlotType（1 最高档 → 3 最低档） */
export const CLUB_WAR_SLOT_TYPE = {
  1: 3, 2: 2, 3: 1, 4: 2, 5: 3, 6: 3, 7: 3, 8: 2, 9: 3, 10: 3,
  11: 3, 12: 2, 13: 1, 14: 2, 15: 3, 16: 3, 17: 3, 18: 2, 19: 3, 20: 3,
  21: 3, 22: 2, 23: 1, 24: 2, 25: 3, 26: 3, 27: 3, 28: 2, 29: 3, 30: 3,
};

/** 段位 → 得分表（dan 超过表里最大值时按最后一档） */
export const CLUB_WAR_DAN_SCORE = {
  1: { s: [2, 3, 4, 1, 2, 3, 1, 2, 3], p: [3, 4, 5, 2, 3, 4, 2, 3, 4], m: 1, mp: 2 },
  2: { s: [2, 3, 4, 1, 2, 3, 1, 2, 3], p: [3, 4, 5, 2, 3, 4, 2, 3, 4], m: 1, mp: 2 },
  3: { s: [3, 4, 5, 2, 3, 4, 1, 2, 3], p: [4, 5, 6, 3, 4, 5, 2, 3, 4], m: 1, mp: 2 },
  4: { s: [4, 5, 6, 3, 4, 5, 2, 3, 4], p: [5, 6, 7, 4, 5, 6, 3, 4, 5], m: 1, mp: 2 },
  5: { s: [6, 7, 8, 5, 6, 7, 4, 5, 6], p: [7, 8, 9, 6, 7, 8, 5, 6, 7], m: 2, mp: 3 },
  6: { s: [9, 10, 10, 8, 9, 10, 8, 9, 10], p: [10, 11, 11, 9, 10, 11, 9, 10, 11], m: 3, mp: 4 },
  7: { s: [9, 10, 10, 8, 9, 10, 8, 9, 10], p: [10, 11, 11, 9, 10, 11, 9, 10, 11], m: 3, mp: 4 },
};

/**
 * 玉色文案：真机按「黄玉N」显示档位，蓝玉是更高一档（高段位才出现）。
 *
 * 2026-12-01 用真机对齐过一次（30 据点一排 5 个）：
 *   SlotType 3 → 黄玉1、SlotType 2 → 黄玉1、SlotType 1 → 黄玉2
 * 也就是 SlotType 1（#3/#13/#23）才是高一档，其余都是黄玉1。
 * 蓝玉还没在真机上见到，等出现再补映射（改下面两张表即可）。
 */
export const JADE_LABEL = { 1: "黄玉2", 2: "黄玉1", 3: "黄玉1" };

/** 玉色标签配色（蓝玉留位，等真机确认后启用） */
export const JADE_COLOR = { 1: "#f0a020", 2: "#e8a33d", 3: "#d9a441", blue: "#2f6bff" };

/**
 * 取某据点的玉色档位。
 * @param {number|string} slot 据点序号（1~30）
 * @returns {number} 1|2|3，取不到返回 3
 */
export function warSlotType(slot) {
  const n = Number(slot);
  return CLUB_WAR_SLOT_TYPE[n] || 3;
}

/**
 * 某据点在当前段位下的得分（三档难度）。
 * @param {{dan?: number, slot?: number|string, privilege?: boolean}} params
 * @returns {{simple: number, hard: number, hell: number, max: number, jade: string, slotType: number}}
 *   分数数组顺序为 简单/困难/炼狱
 */
export function warSlotScore({ dan, slot, privilege } = {}) {
  const slotType = warSlotType(slot);
  const dans = Object.values(CLUB_WAR_DAN_SCORE);
  const table =
    CLUB_WAR_DAN_SCORE[Number(dan)] || dans[dans.length - 1] || {
      s: [1, 1, 1, 1, 1, 1, 1, 1, 1],
      p: [1, 1, 1, 1, 1, 1, 1, 1, 1],
    };
  const arr = privilege ? table.p : table.s;
  const base = (slotType - 1) * 3;
  const simple = Number(arr[base] || 0);
  const hard = Number(arr[base + 1] || 0);
  const hell = Number(arr[base + 2] || 0);
  return {
    simple,
    hard,
    hell,
    max: Math.max(simple, hard, hell),
    jade: JADE_LABEL[slotType] || "黄玉1",
    slotType,
  };
}

/**
 * 从 presetteam_getinfo 里取「当前生效」的出战阵容。
 *
 * 关键点：优先 `presetTeamInfo.useTeamId`（游戏里正在用的那套），其次才用调用方
 * 指定的备用阵容（比如日常设置里的 arenaFormation），最后 1~5 兜底。
 * 之前营地挑战固定用 arenaFormation，跟当前上阵阵容不一致时会出现
 * 「游戏里手动能打赢、助手打输」——本质是打的时候换了套弱阵容。
 *
 * **但预设阵容可能过期**（实测 VIP0 账号 presetTeamInfo 里只剩 2 个英雄，且
 * 与游戏当前出战 5 人完全不符）→ 所以优先读 `role_getroleinfo.role.heroes`
 * 里 `battleTeamSlot >= 0` 的英雄（站位 0~4，`-1` 未上阵），拿不到才回退预设。
 *
 * @param {any} presetRes presetteam_getinfo 的响应
 * @param {number|string} [preferredFormation] 备用阵容序号
 * @param {any} [roleRes] role_getroleinfo 的响应（可选；传了优先用真实出战）
 * @returns {{battleTeam: Record<string, number>, usedFormation: number}}
 *   battleTeam 为 站位→武将 id（空对象表示没取到）
 */
export function buildWarBattleTeam(presetRes, preferredFormation, roleRes) {
  const presetRoot = presetRes?.presetTeamInfo || {};
  const root = presetRoot?.presetTeamInfo || presetRoot;

  const candidates = [];
  const useTeamId = Number(presetRoot?.useTeamId ?? root?.useTeamId ?? 0);
  const preferred = Number(preferredFormation);
  const fallbackFormation =
    useTeamId > 0 ? useTeamId : preferred > 0 ? preferred : 1;

  // 1) 真实出战阵容（role.heroes 里 battleTeamSlot 0~4；-1 未上阵）
  const role = roleRes?.role || roleRes;
  const roleHeroes = role?.heroes;
  if (roleHeroes && typeof roleHeroes === "object") {
    const battleTeam = {};
    for (const [key, hero] of Object.entries(roleHeroes)) {
      const slot = Number(hero?.battleTeamSlot);
      if (!Number.isFinite(slot) || slot < 0) continue;
      const hid = hero?.heroId ?? hero?.id ?? key;
      if (hid) battleTeam[slot] = Number(hid);
    }
    if (Object.keys(battleTeam).length) {
      return { battleTeam, usedFormation: fallbackFormation };
    }
  }

  // 2) 回退：预设阵容（useTeamId → preferredFormation → 1~5）
  if (useTeamId > 0) candidates.push(useTeamId);
  if (preferred > 0 && !candidates.includes(preferred)) candidates.push(preferred);
  for (const id of [1, 2, 3, 4, 5]) {
    if (!candidates.includes(id)) candidates.push(id);
  }

  for (const formationId of candidates) {
    const teamInfoData = root?.[String(formationId)]?.teamInfo || {};
    const battleTeam = {};
    for (const [pos, hero] of Object.entries(teamInfoData)) {
      const hid = hero?.heroId ?? hero?.id;
      if (hid) battleTeam[pos] = Number(hid);
    }
    if (Object.keys(battleTeam).length) {
      return { battleTeam, usedFormation: formationId };
    }
  }
  return { battleTeam: {}, usedFormation: 0 };
}

/**
 * 解析当日上限。
 * @param {{clubInfo?: any, roleInfo?: any, privilegeOverride?: "on"|"off"|null}} [options]
 *   privilegeOverride 用于人工兜底：on 强制按已开通（15/5），off 强制按未开通（10/3）
 * @returns {{hasPrivilege: boolean, maxAttack: number, maxSuccess: number}} 上限
 */
export function resolveWarLimits({
  clubInfo,
  roleInfo,
  privilegeOverride,
} = {}) {
  let hasPrivilege;
  if (privilegeOverride === "on") hasPrivilege = true;
  else if (privilegeOverride === "off") hasPrivilege = false;
  else hasPrivilege = detectWarPrivilege(clubInfo, roleInfo);

  return {
    hasPrivilege,
    maxAttack: WAR_MAX_ATTACK + (hasPrivilege ? WAR_EXTRA_ATTACK : 0),
    maxSuccess: WAR_MAX_SUCCESS + (hasPrivilege ? WAR_EXTRA_SUCCESS : 0),
  };
}
