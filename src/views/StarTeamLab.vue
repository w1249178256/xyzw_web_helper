<script setup>
import { NButton, NCheckbox, NEmpty, NInput, NSpace, NTag } from "naive-ui";
import { computed, onMounted, ref } from "vue";
import { gameTokens, useTokenStore } from "@/stores/tokenStore";

/**
 * 星级挑战（功德簿）组队实验台
 *
 * 协议来自 2026-12-03 实机抓包（teamCfgId = 7）：
 *   matchteam_getroleteaminfo { roleID }   → roleMTData.gDMTData[teamId]
 *   matchteam_create { teamCfgId:7, setting:{...} }  → teamInfo
 *   matchteam_join { teamId }              → joinType/teamInfo
 *   matchteam_memberprepare { teamId }     → 准备状态在 notify / getteaminfo 的 prepared 字段
 *   matchteam_getteaminfo { teamId }       → 成员列表（prepared 时间戳、星级 extParam）
 *   matchteam_leave / dismiss { teamId }
 */
const TEAM_CFG_ID = 7;
const STAR_KEY_PREFIX = "nmExtStarCnt_";

const tokenStore = useTokenStore();
const tokens = computed(() => gameTokens.value);
const selected = ref([]);
const teamName = ref("123");
const teamIdInput = ref("");
const logs = ref([]);
const busy = ref(false);
const states = ref({}); // tokenId -> { roleId, teamId, leaderId, members: [...] }
/** 已录入成员（本地占位，等抓到服务端字段后改为读取队伍数据）*/
const enteredMap = ref({}); // `${teamId}:${roleId}` -> true

const pushLog = (level, text) => {
  logs.value.unshift({
    time: new Date().toLocaleTimeString(),
    level,
    text,
  });
  if (logs.value.length > 300) logs.value.pop();
};

const levelColor = (level) =>
  ({ success: "success", warning: "warning", error: "error" })[level] ||
  "default";

const toggle = (id, checked) => {
  if (checked) {
    if (!selected.value.includes(id)) selected.value.push(id);
  } else {
    selected.value = selected.value.filter((item) => item !== id);
  }
};

const defaultTeamName = (tokenId) => {
  const token = tokens.value.find((item) => item.id === tokenId);
  return `${token?.name || "我"}的队伍`;
};

const wsStatus = (id) => tokenStore.getWebSocketStatus(id);

/** 确保主服连接就绪 */
const ensureMain = async (tokenId) => {
  const token = tokens.value.find((item) => item.id === tokenId);
  if (!token?.token) throw new Error("账号缺少 token，请先在 Token 管理刷新");
  if (tokenStore.getWebSocketStatus(tokenId) === "connected") return;

  tokenStore.createWebSocketConnection(tokenId, token.token, token.wsUrl);
  const start = Date.now();
  while (
    tokenStore.getWebSocketStatus(tokenId) !== "connected" &&
    Date.now() - start < 15000
  ) {
    await new Promise((resolve) => setTimeout(resolve, 400));
  }
  if (tokenStore.getWebSocketStatus(tokenId) !== "connected") {
    throw new Error("连接超时");
  }
};

const send = async (tokenId, cmd, params = {}, timeout = 10000) => {
  await ensureMain(tokenId);
  return await tokenStore.sendMessageWithPromise(tokenId, cmd, params, timeout);
};

/** 取角色 id：优先 token.roleId，否则发一次 role_getroleinfo */
const getRoleId = async (tokenId) => {
  const token = tokens.value.find((item) => item.id === tokenId);
  if (Number(token?.roleId) > 0) return Number(token.roleId);
  const resp = await send(tokenId, "role_getroleinfo", {});
  const roleId =
    resp?.role?.roleId || resp?.roleId || resp?.roleInfo?.role?.roleId;
  if (!Number(roleId)) throw new Error("拿不到角色 id，请先在游戏里登录一次");
  return Number(roleId);
};

/** 解析"我所在的队伍"：gDMTData 里第一个非空项 */
const parseMyTeam = (resp) => {
  const dict = resp?.roleMTData?.gDMTData || {};
  const entry = Object.values(dict).find(Boolean);
  return entry?.teamId || null;
};

const starOf = (member) => {
  const ext = member?.extParam || {};
  const key = Object.keys(ext).find((k) => k.startsWith(STAR_KEY_PREFIX));
  return key ? Number(ext[key]) || 0 : 0;
};

const isLeader = (tokenId) =>
  Number(states.value[tokenId]?.leaderId) ===
  Number(states.value[tokenId]?.roleId);

/** 拉取并渲染某个账号所在队伍的详情 */
const refreshTeam = async (tokenId, quiet = false) => {
  const roleId = await getRoleId(tokenId);
  const myResp = await send(tokenId, "matchteam_getroleteaminfo", {
    roleID: roleId,
  });
  const teamId = parseMyTeam(myResp);
  if (!teamId) {
    states.value[tokenId] = { roleId, teamId: null, members: [] };
    if (!quiet) pushLog("info", `${tokenId}：当前不在任何队伍`);
    return null;
  }
  const info = await send(tokenId, "matchteam_getteaminfo", { teamId });
  const team = info?.teamInfo || {};
  const members = (team.fightRoleBase || []).map((member) => ({
    roleId: member.roleId,
    name: member.name,
    prepared: Number(member.prepared) > 0,
    isLeader: Number(member.roleId) === Number(team.leaderId),
    lockedTime: Number(member.lockedTime) || 0,
    star: starOf(member),
    power: member.power,
  }));
  states.value[tokenId] = {
    roleId,
    teamId,
    leaderId: team.leaderId,
    state: team.state,
    members,
  };
  if (!quiet) {
    const ready = members.filter((m) => m.prepared).length;
    pushLog(
      "success",
      `${tokenId}：队伍 ${teamId}｜队长 ${team.leaderId}｜成员 ${members.length}（已准备 ${ready}）`,
    );
  }
  return teamId;
};

/** 刷新所有勾选账号 */
const refreshAll = async () => {
  for (const tokenId of selected.value) {
    try {
      await refreshTeam(tokenId);
    } catch (error) {
      pushLog("error", `${tokenId}：刷新失败 ${error.message}`);
    }
  }
};

/** 建队：第一个勾选账号当队长 */
const createTeam = async () => {
  const tokenId = selected.value[0];
  if (!tokenId) {
    pushLog("warning", "先勾选一个账号当队长");
    return;
  }
  try {
    const existing = await refreshTeam(tokenId, true);
    if (existing) {
      pushLog("warning", `${tokenId} 已在队伍 ${existing}，不重复建队`);
      return;
    }
    const name = teamName.value.trim() || defaultTeamName(tokenId);
    const resp = await send(tokenId, "matchteam_create", {
      teamCfgId: TEAM_CFG_ID,
      setting: {
        name,
        notice: "",
        secret: 1,
        apply: 0,
        applyList: [],
        star: 0,
      },
      param: 0,
      custom: {},
      extParam: 0,
    });
    const newTeamId = resp?.teamInfo?.teamId || parseMyTeam(resp);
    teamIdInput.value = newTeamId || "";
    pushLog("success", `建队成功：${newTeamId}（${name}）`);
    await refreshTeam(tokenId, true);
  } catch (error) {
    pushLog("error", `建队失败：${error.message}`);
  }
};

/**
 * 加入队伍
 *
 * 两种模式：
 *  1) 手动填了 teamId → 所有勾选账号都加入该队伍（不需要选队长，单个账号也能加）
 *  2) 没填 teamId → 用第一个勾选账号（队长）刚建的队伍，其余账号加入
 */
const joinTeam = async () => {
  const manualTeamId = teamIdInput.value.trim();
  const leaderToken = selected.value[0];
  const targetTeamId =
    manualTeamId ||
    (leaderToken ? states.value[leaderToken]?.teamId : "") ||
    "";

  if (!targetTeamId) {
    pushLog("warning", "没有可加入的 teamId：先建队，或在上面手动填入队伍号");
    return;
  }
  if (!selected.value.length) {
    pushLog("warning", "先勾选要加入的账号");
    return;
  }

  const joiners = manualTeamId ? selected.value : selected.value.slice(1);
  if (!joiners.length) {
    pushLog(
      "warning",
      "没填 teamId 时，至少要勾选两个账号（第一个建队，其余加入）",
    );
    return;
  }

  for (const tokenId of joiners) {
    try {
      if (states.value[tokenId]?.teamId === targetTeamId) {
        pushLog("info", `${tokenId}：已在该队伍，跳过`);
        continue;
      }
      const resp = await send(tokenId, "matchteam_join", {
        teamId: targetTeamId,
      });
      pushLog(
        resp?.joinType === 1 ? "success" : "warning",
        `${tokenId}：加入 ${targetTeamId}｜joinType=${resp?.joinType ?? "-"}`,
      );
      await refreshTeam(tokenId, true);
    } catch (error) {
      pushLog("error", `${tokenId}：加入失败 ${error.message}`);
    }
  }
};

/** 勾选账号全部点准备 */
const prepareAll = async () => {
  for (const tokenId of selected.value) {
    try {
      let teamId = states.value[tokenId]?.teamId;
      if (!teamId) teamId = await refreshTeam(tokenId, true);
      if (!teamId) {
        pushLog("warning", `${tokenId}：不在队伍里，跳过准备`);
        continue;
      }
      const me = states.value[tokenId]?.members?.find(
        (m) => Number(m.roleId) === Number(states.value[tokenId]?.roleId),
      );
      if (me?.prepared) {
        pushLog("info", `${tokenId}：已是准备状态`);
        continue;
      }
      await send(tokenId, "matchteam_memberprepare", { teamId });
      pushLog("success", `${tokenId}：已发送准备`);
      await refreshTeam(tokenId, true);
    } catch (error) {
      pushLog("error", `${tokenId}：准备失败 ${error.message}`);
    }
  }
};

/** 退出当前队伍（只退自己） */
const leaveTeam = async () => {
  for (const tokenId of selected.value) {
    const state = states.value[tokenId];
    const teamId = state?.teamId;
    if (!teamId) continue;
    // 队长 / 已录入成员不允许退出
    if (!canLeave(tokenId)) {
      const isLeader = Number(state.leaderId) === Number(state.roleId);
      pushLog(
        "warning",
        `${tokenId}：${isLeader ? "队长" : "已录入成员"}不能退出队伍`,
      );
      continue;
    }
    if (!teamId) continue;
    try {
      await send(tokenId, "matchteam_leave", { teamId });
      pushLog("info", `${tokenId}：已退出 ${teamId}`);
      await refreshTeam(tokenId, true);
    } catch (error) {
      pushLog("error", `${tokenId}：退出失败 ${error.message}`);
    }
  }
};

/** 解散队伍（只有队长能操作） */
const dismissTeam = async () => {
  for (const tokenId of selected.value) {
    const teamId = states.value[tokenId]?.teamId;
    if (!teamId) continue;
    if (!isLeader(tokenId)) {
      pushLog("warning", `${tokenId}：不是队长，跳过解散`);
      continue;
    }
    try {
      await send(tokenId, "matchteam_dismiss", { teamId });
      pushLog("info", `${tokenId}：已解散 ${teamId}`);
      states.value[tokenId] = {
        ...states.value[tokenId],
        teamId: null,
        members: [],
      };
    } catch (error) {
      pushLog("error", `${tokenId}：解散失败 ${error.message}`);
    }
  }
};

/** 一键：连接 → 建队 → 加入 → 准备 */
const runAll = async () => {
  if (selected.value.length < 1) {
    pushLog("warning", "先勾选账号（第一个当队长）");
    return;
  }
  busy.value = true;
  try {
    // 手动填了 teamId 说明是加入别人的现成队伍，不建队
    if (!teamIdInput.value.trim()) await createTeam();
    await joinTeam();
    await prepareAll();
    await refreshAll();
    pushLog("success", "一键流程结束");
  } finally {
    busy.value = false;
  }
};

/** 同一队伍只展示一张卡片：按 teamId 聚合，不同队伍分开 */
const teamGroups = computed(() => {
  const groups = new Map();
  for (const [tokenId, state] of Object.entries(states.value)) {
    if (!state?.teamId) continue;
    if (!groups.has(state.teamId)) {
      groups.set(state.teamId, {
        teamId: state.teamId,
        leaderId: state.leaderId,
        members: state.members || [],
        tokens: [],
      });
    }
    groups.get(state.teamId).tokens.push(tokenId);
  }
  return [...groups.values()];
});

/** 该队伍里是否有"已连接且本人是队长"的账号，有才允许录入/踢人 */
const groupEditor = (group) =>
  group.tokens.find((tokenId) => canEditTeam(tokenId)) || null;

/** 已录入 = 服务端 lockedTime > 0（本地 enteredMap 只在回执未刷新时兜底） */
const isEntered = (group, member) =>
  Number(member?.lockedTime) > 0 ||
  !!enteredMap.value[`${group.teamId}:${member.roleId}`];

/** 队长/已录入成员不允许退出 */
const canLeave = (tokenId) => {
  const state = states.value[tokenId];
  if (!state?.teamId) return false;
  if (Number(state.leaderId) === Number(state.roleId)) return false;
  const me = (state.members || []).find(
    (member) => Number(member.roleId) === Number(state.roleId),
  );
  if (me && isEntered({ teamId: state.teamId }, me)) return false;
  return true;
};

/** 踢人：matchteam_kick { teamId, kickRoleId }，只能踢未录入成员 */
const kickMember = async (group, member) => {
  const editor = groupEditor(group);
  if (!editor) {
    pushLog("warning", "只有队长本人（已连接）可以踢人");
    return;
  }
  if (isEntered(group, member)) {
    pushLog("warning", `${member.name} 已录入，不能踢出`);
    return;
  }
  try {
    const resp = await send(editor, "matchteam_kick", {
      teamId: group.teamId,
      kickRoleId: Number(member.roleId),
    });
    pushLog("success", `已踢出 ${member.name}（${member.roleId}）`);
    const team = resp?.teamInfo;
    if (team) {
      // 回执自带最新队伍，直接更新，省一次 getteaminfo
      for (const tokenId of group.tokens) {
        const state = states.value[tokenId];
        if (state?.teamId === group.teamId) {
          states.value[tokenId] = {
            ...state,
            leaderId: team.leaderId,
            members: (team.fightRoleBase || []).map((item) => ({
              roleId: item.roleId,
              name: item.name,
              prepared: Number(item.prepared) > 0,
              isLeader: Number(item.roleId) === Number(team.leaderId),
              lockedTime: Number(item.lockedTime) || 0,
              star: starOf(item),
              power: item.power,
            })),
          };
        }
      }
    }
  } catch (error) {
    pushLog("error", `踢出失败：${error.message}`);
  }
};

/** 刷新同一队伍下所有已连接账号的状态 */
const refreshGroup = async (teamId) => {
  const ids = Object.entries(states.value)
    .filter(([, state]) => state?.teamId === teamId)
    .map(([tokenId]) => tokenId);
  for (const tokenId of ids) {
    try {
      await refreshTeam(tokenId, true);
    } catch {
      /* 单个账号刷新失败不影响其他 */
    }
  }
};

/** 队伍内总星级 */
const totalStar = (state) =>
  (state?.members || []).reduce((sum, member) => sum + (member.star || 0), 0);

/**
 * 当前账号是否有"录入"权限：
 * 必须是已连接账号，且它在队伍里就是队长。
 */
const canEditTeam = (tokenId) => {
  const state = states.value[tokenId];
  if (!state?.teamId) return false;
  if (wsStatus(tokenId) !== "connected") return false;
  return Number(state.leaderId) === Number(state.roleId);
};

/**
 * 录入成员：matchteam_lock { teamId, lockIds: [roleId] }
 * 只有队长本人（已连接）能调用；成功后该成员 lockedTime 有值，之后不能退出、也不能被踢。
 */
const startEntry = async (tokenId, member) => {
  if (!canEditTeam(tokenId)) {
    pushLog("warning", "只有队长本人（已连接）可以录入");
    return;
  }
  const state = states.value[tokenId];
  if (!state?.teamId) return;
  try {
    const resp = await send(tokenId, "matchteam_lock", {
      teamId: state.teamId,
      lockIds: [Number(member.roleId)],
    });
    pushLog(
      "success",
      `已录入 ${member.name}（回执 teamId ${resp?.teamId || state.teamId}）`,
    );
    enteredMap.value = {
      ...enteredMap.value,
      [`${state.teamId}:${member.roleId}`]: true,
    };
    await refreshGroup(state.teamId);
  } catch (error) {
    pushLog("error", `录入失败：${error.message}`);
  }
};

onMounted(() => {
  if (gameTokens.value.length && !selected.value.length) {
    selected.value = [gameTokens.value[0].id];
  }
});
</script>

<template>
  <div class="lab">
    <header class="lab-head">
      <h2>星级挑战 · 组队实验台</h2>
      <span class="hint">
        协议：matchteam_*（teamCfgId={{ TEAM_CFG_ID }}，功德簿），来自
        2026-12-03 实机抓包
      </span>
    </header>

    <section class="block">
      <div class="block-title">
        账号（勾选，<strong>第一个当队长</strong>，其余作为加入者）
      </div>
      <div class="token-list">
        <label
          v-for="token in tokens"
          :key="token.id"
          class="token-item"
          :class="{ active: selected.includes(token.id) }"
        >
          <NCheckbox
            :checked="selected.includes(token.id)"
            @update:checked="(value) => toggle(token.id, value)"
          />
          <span class="token-name">{{ token.name || token.id }}</span>
          <span v-if="selected[0] === token.id" class="badge">队长</span>
          <span class="ws-status">{{ wsStatus(token.id) }}</span>
        </label>
        <div v-if="!tokens.length" class="empty">还没有导入账号</div>
      </div>
    </section>

    <section class="block">
      <div class="row">
        <span class="label">队伍名称</span>
        <NInput
          v-model:value="teamName"
          size="small"
          placeholder="留空则用「账号名+的队伍」"
          style="width: 220px"
        />
        <span class="label">teamId</span>
        <NInput
          v-model:value="teamIdInput"
          size="small"
          placeholder="填别人的队伍号可直接加入（N 开头）"
          style="width: 220px"
        />
      </div>
      <NSpace style="margin-top: 10px">
        <NButton type="primary" :loading="busy" @click="runAll">
          一键：建队 → 加入 → 准备
        </NButton>
        <NButton :disabled="busy" @click="createTeam">只建队</NButton>
        <NButton :disabled="busy" @click="joinTeam">只加入</NButton>
        <NButton :disabled="busy" @click="prepareAll">只准备</NButton>
        <NButton :disabled="busy" @click="refreshAll">刷新状态</NButton>
        <NButton :disabled="busy" @click="leaveTeam">退出队伍</NButton>
        <NButton :disabled="busy" @click="dismissTeam">解散队伍</NButton>
      </NSpace>
    </section>

    <section class="block">
      <div class="block-title">队伍状态</div>
      <NEmpty
        v-if="!Object.keys(states).length"
        description="点「刷新状态」拉取"
      />
      <div v-for="group in teamGroups" :key="group.teamId" class="team-card">
        <div class="team-head">
          <NTag size="small" type="info">{{ group.teamId }}</NTag>
          <NTag size="small" type="warning">
            队伍总星级 {{ totalStar(group) }}
          </NTag>
          <NTag
            size="tiny"
            :type="groupEditor(group) ? 'success' : 'default'"
            :bordered="false"
          >
            {{ groupEditor(group) ? "队长在线 · 可操作" : "只读" }}
          </NTag>
          <span class="muted">
            已连接账号：{{
              group.tokens
                .map(
                  (tokenId) =>
                    tokens.find((t) => t.id === tokenId)?.name || tokenId,
                )
                .join("、")
            }}
          </span>
        </div>

        <div v-if="group.members?.length" class="member-table">
          <div class="member-row member-row--head">
            <span>角色</span>
            <span>身份</span>
            <span>准备状态</span>
            <span>星级</span>
            <span>操作</span>
          </div>
          <div
            v-for="member in group.members"
            :key="member.roleId"
            class="member-row"
            :class="{ 'is-leader': member.isLeader }"
          >
            <span class="name">
              {{ member.name }}
              <span class="rid">{{ member.roleId }}</span>
            </span>

            <span>
              <NTag
                v-if="member.isLeader"
                size="tiny"
                type="error"
                :bordered="false"
              >
                队长
              </NTag>
              <NTag v-else size="tiny" :bordered="false">队员</NTag>
            </span>

            <span>
              <NTag
                v-if="member.isLeader"
                size="tiny"
                type="info"
                :bordered="false"
              >
                无需准备
              </NTag>
              <NTag
                v-else
                size="tiny"
                :type="member.prepared ? 'success' : 'default'"
                :bordered="false"
              >
                {{ member.prepared ? "已准备" : "未准备" }}
              </NTag>
            </span>

            <span class="star">{{ member.star }}</span>

            <span class="ops">
              <NTag
                v-if="isEntered(group, member)"
                size="tiny"
                type="success"
                :bordered="false"
              >
                已录入
              </NTag>

              <!-- 队长自己不需要录入 -->
              <span v-if="member.isLeader" class="muted">—</span>
              <template v-else>
                <NButton
                  v-if="!isEntered(group, member)"
                  size="tiny"
                  secondary
                  :disabled="!groupEditor(group)"
                  :title="
                    groupEditor(group)
                      ? '录入该成员（matchteam_lock）'
                      : '只有队长本人（已连接）可以录入'
                  "
                  @click="startEntry(groupEditor(group) || '', member)"
                >
                  录入
                </NButton>
                <NButton
                  v-if="!isEntered(group, member)"
                  size="tiny"
                  quaternary
                  :disabled="!groupEditor(group)"
                  title="踢出该队员（matchteam_kick，只能踢未录入）"
                  @click="kickMember(group, member)"
                >
                  踢出
                </NButton>
              </template>
            </span>
          </div>
        </div>
        <div v-else class="empty">队伍里还没有成员</div>
      </div>
    </section>

    <section class="block">
      <div class="block-title">日志</div>
      <div class="logs">
        <NEmpty v-if="!logs.length" description="还没有日志" />
        <div v-for="(item, index) in logs" :key="index" class="log-row">
          <span class="time">{{ item.time }}</span>
          <NTag size="tiny" :type="levelColor(item.level)">
            {{ item.level }}
          </NTag>
          <span class="text">{{ item.text }}</span>
        </div>
      </div>
    </section>
  </div>
</template>

<style scoped>
.lab {
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.lab-head {
  display: flex;
  align-items: baseline;
  gap: 12px;
}
.lab-head h2 {
  margin: 0;
  font-size: 18px;
}
.hint {
  font-size: 12px;
  color: #888;
}
.block {
  background: #fff;
  border-radius: 8px;
  padding: 12px 16px;
  box-shadow: 0 1px 6px rgb(0 0 0 / 6%);
}
.block-title {
  font-size: 13px;
  font-weight: 600;
  margin-bottom: 8px;
}
.token-list {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.token-item {
  display: flex;
  align-items: center;
  gap: 6px;
  border: 1px solid rgb(0 0 0 / 8%);
  border-radius: 6px;
  padding: 4px 8px;
  cursor: pointer;
}
.token-item.active {
  border-color: #18a058;
  background: rgb(24 160 88 / 6%);
}
.token-name {
  font-size: 13px;
}
.badge {
  font-size: 11px;
  color: #d03050;
  border: 1px solid #d03050;
  border-radius: 4px;
  padding: 0 4px;
}
.ws-status {
  font-size: 11px;
  color: #999;
}
.row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.label {
  font-size: 13px;
  color: #666;
}
.member-table {
  display: inline-block;
  max-width: 100%;
  margin-top: 8px;
  border: 1px solid rgb(0 0 0 / 6%);
  border-radius: 6px;
  overflow: hidden;
}

.member-row {
  display: grid;
  grid-template-columns: max-content 48px 68px 40px 56px;
  align-items: center;
  gap: 8px;
  padding: 6px 10px;
  font-size: 12px;
  border-top: 1px solid rgb(0 0 0 / 4%);
}

.member-row--head {
  background: rgb(0 0 0 / 3%);
  font-weight: 600;
  border-top: none;
}

.member-row .ops {
  display: flex;
  align-items: center;
  gap: 6px;
}

.member-row.is-leader {
  background: rgb(208 48 80 / 4%);
}

.member-row .rid {
  color: #aaa;
  margin-left: 6px;
}

.member-row--head {
  background: rgb(0 0 0 / 3%);
  font-weight: 600;
  border-top: none;
}

.member-row.is-leader {
  background: rgb(208 48 80 / 4%);
}

.member-row .rid {
  color: #aaa;
  margin-left: 6px;
}

.team-card {
  border: 1px solid rgb(0 0 0 / 6%);
  border-radius: 6px;
  padding: 8px 10px;
  margin-bottom: 8px;
}
.team-head {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
}
.muted {
  color: #999;
  font-size: 12px;
}
.members {
  margin-top: 6px;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.member {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  background: rgb(0 0 0 / 3%);
  border-radius: 4px;
  padding: 2px 8px;
}
.star {
  color: #f0a020;
}
.logs {
  max-height: 320px;
  overflow: auto;
}
.log-row {
  display: flex;
  gap: 8px;
  align-items: flex-start;
  font-size: 12px;
  line-height: 1.6;
}
.time {
  color: #999;
  flex: 0 0 64px;
}
.text {
  word-break: break-all;
}
</style>
