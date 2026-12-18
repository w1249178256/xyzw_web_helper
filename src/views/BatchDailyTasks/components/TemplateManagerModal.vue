<template>
  <n-modal
    v-model:show="show"
    preset="card"
    :title="title"
    style="width: 92%; max-width: 760px"
  >
    <n-alert v-if="loadError" type="error">
      无法读取本地任务模板。请检查存储权限或修复模板数据后重试，原记录已保留。
    </n-alert>

    <div v-else-if="panel === 'edit'" class="stack">
      <n-input
        v-model:value="draft.name"
        placeholder="请输入模板名称"
        aria-label="模板名称"
      />
      <div class="fields">
        <div v-for="[field, label] in selects" :key="field" class="field">
          <span>{{ label }}</span>
          <n-select
            v-model:value="draft.settings[field]"
            :aria-label="label"
            :options="
              field === 'bossTimes' ? bossTimesOptions : formationOptions
            "
          />
        </div>
      </div>
      <div v-for="[field, label] in switches" :key="field" class="row">
        <span>{{ label }}</span>
        <n-switch v-model:value="draft.settings[field]" :aria-label="label" />
      </div>
    </div>

    <div v-else-if="panel === 'apply'" class="stack">
      <n-select
        v-model:value="selectedId"
        :options="templates"
        label-field="name"
        value-field="id"
        placeholder="请选择要应用的模板"
        aria-label="选择模板"
        filterable
      />
      <div class="actions">
        <span>快速选择分组</span>
        <n-button
          v-for="group in groups"
          :key="group.id"
          size="small"
          :color="group.color"
          ghost
          @click="addGroup(getMembers(group.id))"
          >{{ group.name }}</n-button
        >
        <span v-if="!groups.length" class="hint">暂无分组</span>
      </div>
      <n-checkbox
        :checked="targets.length > 0 && targets.length === accountIds.length"
        :indeterminate="
          targets.length > 0 && targets.length < accountIds.length
        "
        :disabled="!accountIds.length"
        @update:checked="selectAll"
        >全选账号（{{ targets.length }}/{{ accountIds.length }}）</n-checkbox
      >
      <n-checkbox-group v-model:value="selectedTokens" class="list">
        <div class="fields">
          <n-checkbox
            v-for="token in tokens"
            :key="token.id"
            :value="token.id"
            >{{ token.name }}</n-checkbox
          >
        </div>
      </n-checkbox-group>
    </div>

    <div v-else-if="panel === 'references'" class="stack">
      <div class="row">
        <span>共 {{ visibleReferences.length }} 个账号</span>
        <n-select
          v-model:value="filterId"
          class="filter"
          :options="templates"
          label-field="name"
          value-field="id"
          placeholder="全部模板"
          aria-label="按模板筛选"
          clearable
          filterable
        />
      </div>
      <div class="list">
        <div v-for="item in visibleReferences" :key="item.id" class="row entry">
          <span>{{ item.name }}</span>
          <n-tag :type="item.type" size="small">{{ item.label }}</n-tag>
        </div>
        <p v-if="!visibleReferences.length" class="hint">
          {{ filterId == null ? "暂无账号数据" : "没有账号引用此模板" }}
        </p>
      </div>
    </div>

    <div v-else class="stack">
      <div class="actions">
        <n-button type="primary" @click="edit()">新增模板</n-button>
        <n-button :disabled="!templates.length" @click="openApply"
          >应用模板</n-button
        >
        <n-button @click="openReferences">查看账号模板引用</n-button>
      </div>
      <n-input
        v-model:value="query"
        placeholder="搜索模板"
        aria-label="搜索模板"
        clearable
      />
      <div class="list">
        <div v-for="item in visibleTemplates" :key="item.id" class="row entry">
          <div>
            <strong>{{ item.name }}</strong>
            <div v-if="item.createdAt || item.updatedAt" class="hint">
              <span v-if="item.createdAt"
                >创建于 {{ new Date(item.createdAt).toLocaleString() }}</span
              >
              <span v-if="item.updatedAt">
                更新于 {{ new Date(item.updatedAt).toLocaleString() }}</span
              >
            </div>
          </div>
          <div class="actions">
            <n-button size="small" @click="edit(item)">编辑</n-button>
            <n-popconfirm @positive-click="remove(item.id)">
              <template #trigger
                ><n-button size="small" type="error">删除</n-button></template
              >
              确定删除模板“{{ item.name }}”吗？已应用的账号设置会保留。
            </n-popconfirm>
          </div>
        </div>
        <p v-if="!visibleTemplates.length" class="hint">
          {{ templates.length ? "没有匹配的模板" : "暂无模板" }}
        </p>
      </div>
    </div>

    <template #footer>
      <div class="actions footer">
        <n-button v-if="panel" @click="back">{{
          panel === "references" ? "返回" : "取消"
        }}</n-button>
        <n-button v-else @click="show = false">关闭</n-button>
        <n-button v-if="loadError" @click="openManager">重新读取</n-button>
        <n-button v-else-if="panel === 'edit'" type="primary" @click="save"
          >保存模板</n-button
        >
        <n-button
          v-else-if="panel === 'apply'"
          type="primary"
          :disabled="selectedId == null || !targets.length"
          @click="apply"
          >应用模板</n-button
        >
      </div>
    </template>
  </n-modal>
</template>

<script setup>
import { useMessage } from "naive-ui";
import { computed, toRef, watch } from "vue";
import { bossTimesOptions, formationOptions } from "@/utils/batch/constants";
import { useTaskTemplates } from "../useTaskTemplates.js";

const props = defineProps({
  tokens: Array,
  groups: Array,
  getMembers: Function,
});
const show = defineModel("show", { type: Boolean });
const {
  templates,
  loadError,
  query,
  visibleTemplates,
  openManager,
  panel,
  draft,
  edit,
  save,
  remove,
  back,
  filterId,
  visibleReferences,
  openReferences,
  selectedId,
  selectedTokens,
  targets,
  accountIds,
  openApply,
  selectAll,
  addGroup,
  apply,
} = useTaskTemplates({ tokens: toRef(props, "tokens"), message: useMessage() });

watch(
  show,
  (visible) => {
    if (visible) openManager();
  },
  { immediate: true },
);

const title = computed(() => {
  if (panel.value === "edit")
    return draft.value.id == null ? "新增任务模板" : "编辑任务模板";
  if (panel.value === "apply") return "应用任务模板";
  if (panel.value === "references") return "账号模板引用";
  return "任务模板管理";
});
const selects = [
  ["arenaFormation", "竞技场阵容"],
  ["towerFormation", "爬塔阵容"],
  ["bossFormation", "BOSS阵容"],
  ["bossTimes", "BOSS次数"],
];
const switches = [
  ["claimBottle", "领罐子"],
  ["claimHangUp", "领挂机"],
  ["arenaEnable", "竞技场"],
  ["openBox", "开宝箱"],
  ["claimEmail", "领取邮件奖励"],
  ["blackMarketPurchase", "黑市购买物品"],
  ["payRecruit", "付费招募"],
];
</script>

<style scoped>
.stack,
.field,
.fields {
  display: grid;
  gap: var(--spacing-md);
  grid-template-columns: minmax(0, 1fr);
  overflow-wrap: anywhere;
}
.field {
  gap: var(--spacing-xs);
}
.fields {
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 220px), 1fr));
}
.row,
.actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--spacing-sm);
  align-items: center;
}
.row {
  justify-content: space-between;
}
.entry {
  border-bottom: 1px solid var(--border-light);
  padding: var(--spacing-sm) 0;
}
.filter {
  width: min(100%, 220px);
}
.list {
  max-height: min(400px, 50vh);
  overflow: auto;
}
.hint {
  font-size: var(--font-size-sm);
  color: var(--text-secondary);
}
.footer {
  justify-content: flex-end;
}
</style>
