<template>
  <n-modal
    :show="visible"
    preset="card"
    title="十殿自动挑战配置"
    class="nightmare-modal"
    style="width: min(1120px, 94vw)"
    @update:show="visible = $event"
  >
    <n-space vertical :size="12">
      <n-alert type="info" :bordered="false">
        配置保存在当前浏览器。每队 2～5
        人，手动点击“执行本队挑战”后由当前页面逐层挑战 1～8 层；不创建定时任务。
      </n-alert>

      <n-space justify="space-between" align="center">
        <n-tabs
          v-model:value="activeTeamId"
          type="card"
          animated
          class="nightmare-tabs"
        >
          <n-tab-pane
            v-for="team in draft.teams"
            :key="team.id"
            :name="team.id"
            :tab="team.name || team.id"
          />
        </n-tabs>
        <n-button
          size="small"
          secondary
          :disabled="draft.teams.length >= 3"
          @click="addTeam"
        >
          新增队伍
        </n-button>
      </n-space>

      <n-card
        v-if="activeTeam"
        size="small"
        :title="activeTeam.name || activeTeam.id"
      >
        <n-space vertical :size="14">
          <n-space align="center">
            <n-input
              v-model:value="activeTeam.name"
              placeholder="队伍名称"
              style="max-width: 320px"
            />
            <n-space align="center" :wrap="true">
              <n-tag :type="statusInfo.type" size="small">
                {{ statusInfo.label }}
              </n-tag>
              <n-button
                size="small"
                :disabled="running"
                @click="createTeam(activeTeam)"
              >
                创建队伍
              </n-button>
              <n-button
                size="small"
                secondary
                type="error"
                :disabled="running"
                @click="disbandTeam(activeTeam)"
              >
                解散队伍
              </n-button>
              <n-button
                size="small"
                :disabled="running"
                @click="refreshStatus(activeTeam)"
              >
                刷新状态
              </n-button>
              <n-button
                size="small"
                secondary
                type="error"
                :disabled="draft.teams.length <= 1"
                @click="removeTeam(activeTeam.id)"
              >
                删除队伍
              </n-button>
            </n-space>
          </n-space>

          <n-card size="small" title="队伍成员与预设阵容">
            <n-table :bordered="false" size="small">
              <thead>
                <tr>
                  <th>账号</th>
                  <th style="width: 160px">使用阵容</th>
                  <th style="width: 90px">操作</th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="(member, memberIndex) in activeTeam.members"
                  :key="memberIndex"
                >
                  <td>
                    <n-select
                      v-model:value="member.tokenId"
                      :options="memberSelectOptions(activeTeam, memberIndex)"
                      filterable
                      placeholder="选择账号"
                      @update:value="onMemberChange(activeTeam)"
                    />
                  </td>
                  <td>
                    <n-select
                      v-model:value="member.formation"
                      :options="formationOptions"
                    />
                  </td>
                  <td>
                    <n-button
                      size="small"
                      quaternary
                      type="error"
                      :disabled="activeTeam.members.length <= 2"
                      @click="removeMember(activeTeam, memberIndex)"
                    >
                      移除
                    </n-button>
                  </td>
                </tr>
              </tbody>
            </n-table>
            <n-button
              size="small"
              dashed
              :disabled="activeTeam.members.length >= 5"
              style="margin-top: 8px"
              @click="addMember(activeTeam)"
            >
              添加成员
            </n-button>
          </n-card>

          <n-grid :cols="2" :x-gap="12">
            <n-grid-item>
              <div class="setting-field">
                <span>队长</span>
                <n-select
                  v-model:value="activeTeam.leaderTokenId"
                  :options="memberOptions(activeTeam)"
                  placeholder="从成员中选择"
                />
              </div>
            </n-grid-item>
            <n-grid-item>
              <div class="setting-field">
                <span>主力</span>
                <n-select
                  v-model:value="activeTeam.mainTokenId"
                  :options="memberOptions(activeTeam)"
                  placeholder="从成员中选择"
                />
              </div>
            </n-grid-item>
          </n-grid>

          <n-card size="small" title="1～8 层出战顺序">
            <div class="stage-grid">
              <div
                v-for="stage in activeTeam.stages"
                :key="stage.layer"
                class="stage-row"
              >
                <span>第 {{ stage.layer }} 层</span>
                <n-select
                  v-model:value="stage.order"
                  multiple
                  :options="memberOptions(activeTeam)"
                  placeholder="按选择顺序依次出战"
                />
              </div>
            </div>
          </n-card>

          <n-grid :cols="2" :x-gap="16" :y-gap="10">
            <n-grid-item>
              <div class="setting-field inline">
                <span>快速战斗</span>
                <n-switch v-model:value="activeTeam.fastMode" />
              </div>
            </n-grid-item>
            <n-grid-item>
              <div class="setting-field inline">
                <span>快速等待（秒）</span>
                <n-input-number
                  v-model:value="activeTeam.fastWaitSeconds"
                  :min="5"
                  :max="120"
                  :disabled="!activeTeam.fastMode"
                  style="width: 140px"
                />
              </div>
            </n-grid-item>
            <n-grid-item>
              <div class="setting-field inline">
                <span>失败后重试次数</span>
                <n-input-number
                  v-model:value="activeTeam.maxRetries"
                  :min="0"
                  :max="2"
                  style="width: 140px"
                />
              </div>
            </n-grid-item>
            <n-grid-item>
              <div class="setting-field inline">
                <span>允许跨周续战</span>
                <n-switch v-model:value="activeTeam.crossWeek" />
              </div>
            </n-grid-item>
          </n-grid>

          <n-alert v-if="activeTeam.crossWeek" type="warning" :bordered="false">
            如果周日临近刷新时正在第 8
            层，会保存房间和队伍进度，本轮到此暂停；周一刷新后再次点击“执行本队挑战”即可手动续战。
          </n-alert>

          <n-space justify="end">
            <n-button @click="saveDraft()">保存配置</n-button>
            <n-button
              type="primary"
              :loading="running"
              :disabled="running"
              @click="startTeam(activeTeam)"
            >
              执行本队挑战
            </n-button>
          </n-space>
        </n-space>
      </n-card>
    </n-space>
  </n-modal>
</template>

<script setup>
import { useMessage } from "naive-ui";
import { computed, ref, watch } from "vue";
import { formationOptions } from "@/utils/batch/constants";
import {
  createDefaultNightmareSettings,
  createEmptyNightmareTeam,
  normalizeNightmareSettings,
  validateNightmareSettings,
  validateNightmareTeam,
} from "@/utils/nightmareSettings";

const props = defineProps({
  show: { type: Boolean, default: false },
  settings: { type: Object, default: createDefaultNightmareSettings },
  accounts: { type: Array, default: () => [] },
  running: { type: Boolean, default: false },
  statuses: { type: Object, default: () => ({}) },
});
const emit = defineEmits([
  "update:show",
  "saved",
  "execute",
  "create",
  "disband",
  "refresh",
]);
const message = useMessage();

const draft = ref(normalizeNightmareSettings(props.settings));
const activeTeamId = ref(draft.value.teams[0]?.id || "");
const visible = computed({
  get: () => props.show,
  set: (value) => emit("update:show", value),
});
const activeTeam = computed(() =>
  draft.value.teams.find((team) => team.id === activeTeamId.value),
);
const activeStatus = computed(
  () => props.statuses[String(activeTeam.value?.id || "")] || {},
);
const statusInfo = computed(() => {
  const status = activeStatus.value;
  if (status.loading) return { label: "查询中", type: "info" };
  if (status.error) return { label: "查询失败", type: "error" };
  if (status.status === "team") {
    return {
      label: `已组队 ${status.preparedCount || 0}/${status.memberCount || 0} 准备`,
      type: "info",
    };
  }
  if (status.status === "challenge") {
    return { label: "已进入挑战", type: "warning" };
  }
  if (status.status === "none") return { label: "未组队", type: "default" };
  return { label: "未查询", type: "default" };
});

const accountOptions = computed(() =>
  props.accounts.map((account) => ({
    label: `${account.name || account.id} (${account.id})`,
    value: String(account.id),
  })),
);

function memberOptions(team) {
  const selected = new Set(
    (team.members || [])
      .map((member) => String(member.tokenId || ""))
      .filter(Boolean),
  );
  return accountOptions.value.filter((option) => selected.has(option.value));
}

function memberSelectOptions(team, memberIndex) {
  const occupied = new Set(
    team.members
      .filter((_, index) => index !== memberIndex)
      .map((member) => String(member.tokenId || ""))
      .filter(Boolean),
  );
  return accountOptions.value.filter(
    (option) =>
      !occupied.has(option.value) ||
      option.value === String(team.members[memberIndex]?.tokenId || ""),
  );
}

function onMemberChange(team) {
  const available = new Set(
    team.members.map((member) => String(member.tokenId || "")).filter(Boolean),
  );
  if (!available.has(String(team.leaderTokenId || ""))) {
    team.leaderTokenId = "";
  }
  if (!available.has(String(team.mainTokenId || ""))) {
    team.mainTokenId = "";
  }
  for (const stage of team.stages) {
    stage.order = (stage.order || []).filter((tokenId) =>
      available.has(String(tokenId)),
    );
  }
}

function addMember(team) {
  if (team.members.length >= 5) return;
  team.members.push({ tokenId: "", formation: 1 });
}

function removeMember(team, memberIndex) {
  if (team.members.length <= 2) return;
  team.members.splice(memberIndex, 1);
  onMemberChange(team);
}

function addTeam() {
  if (draft.value.teams.length >= 3) return;
  const team = createEmptyNightmareTeam(draft.value.teams.length);
  draft.value.teams.push(team);
  activeTeamId.value = team.id;
}

function removeTeam(teamId) {
  if (draft.value.teams.length <= 1) return;
  draft.value.teams = draft.value.teams.filter((team) => team.id !== teamId);
  if (activeTeamId.value === teamId) {
    activeTeamId.value = draft.value.teams[0]?.id || "";
  }
}

function persistSettings({ validateAll = true } = {}) {
  const normalized = normalizeNightmareSettings(draft.value);
  const validation = validateNightmareSettings(normalized);
  if (validateAll && !validation.valid) {
    message.error(validation.errors.slice(0, 3).join("；"));
    return null;
  }
  draft.value = normalized;
  emit("saved", normalized);
  return normalized;
}

function saveDraft() {
  const saved = persistSettings();
  if (!saved) return;
  message.success("十殿配置已保存到当前浏览器");
  visible.value = false;
}

function startTeam(team) {
  emitTeamAction("execute", team);
}

function createTeam(team) {
  emitTeamAction("create", team);
}

function disbandTeam(team) {
  emitTeamAction("disband", team);
}

function emitTeamAction(event, team) {
  if (props.running) return;
  const normalized = normalizeNightmareSettings(draft.value);
  const target = normalized.teams.find((entry) => entry.id === team.id);
  const validation = validateNightmareTeam(target);
  if (!validation.valid) {
    message.error(validation.errors.slice(0, 3).join("；"));
    return;
  }
  draft.value = normalized;
  emit("saved", normalized);
  emit(event, validation.team);
}

function refreshStatus(team, { silent = false } = {}) {
  if (props.running) return;
  const normalized = normalizeNightmareSettings(draft.value);
  const target = normalized.teams.find((entry) => entry.id === team.id);
  const validation = validateNightmareTeam(target);
  if (!validation.valid) {
    if (!silent) message.error(validation.errors.slice(0, 3).join("；"));
    return;
  }
  emit("refresh", validation.team);
}

watch(
  () => props.show,
  (show) => {
    if (!show) return;
    draft.value = normalizeNightmareSettings(props.settings);
    if (!draft.value.teams.some((team) => team.id === activeTeamId.value)) {
      activeTeamId.value = draft.value.teams[0]?.id || "";
    }
    refreshStatus(activeTeam.value, { silent: true });
  },
);

watch(activeTeamId, () => {
  if (props.show && activeTeam.value) {
    refreshStatus(activeTeam.value, { silent: true });
  }
});
</script>

<style scoped>
.nightmare-modal {
  min-width: min(760px, 94vw);
}

.nightmare-tabs {
  min-width: 320px;
}

.setting-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  color: #555;
  font-size: 13px;
}

.setting-field.inline {
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
}

.stage-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px 16px;
}

.stage-row {
  display: grid;
  grid-template-columns: 70px minmax(0, 1fr);
  align-items: center;
  gap: 8px;
  color: #555;
  font-size: 13px;
}
</style>
