import { computed, ref, shallowRef } from "vue";
import { defaultSettings } from "../../utils/batch/constants.js";

const templateKey = "task-templates";
const isRecord = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const isId = (id) =>
  (typeof id === "string" && id.trim() !== "") || Number.isFinite(id);

function readTemplates(raw) {
  if (raw === null) return [];
  const list = JSON.parse(raw);
  if (
    !Array.isArray(list) ||
    list.some(
      (item) =>
        !isId(item?.id) ||
        typeof item.name !== "string" ||
        !item.name.trim() ||
        !isRecord(item.settings),
    ) ||
    new Set(list.map((item) => item.id)).size !== list.length
  )
    throw new Error("模板数据格式错误");
  return list;
}

function readAccount(storage, id) {
  const raw = storage.getItem(`daily-settings:${id}`);
  if (raw === null) return {};
  const settings = JSON.parse(raw);
  if (!isRecord(settings)) throw new Error("账号设置格式错误");
  return settings;
}

export function useTaskTemplates({
  tokens,
  message,
  getStorage = () => localStorage,
}) {
  const templates = shallowRef([]);
  const loadError = ref(false);
  const query = ref("");
  const panel = ref(null);
  const draft = ref(null);
  const selectedId = ref(null);
  const selectedTokens = ref([]);
  const references = shallowRef([]);
  const filterId = ref(null);
  let revision;

  const visibleTemplates = computed(() => {
    const search = (query.value ?? "").trim().toLowerCase();
    return templates.value.filter((item) =>
      item.name.toLowerCase().includes(search),
    );
  });
  const visibleReferences = computed(() =>
    filterId.value == null
      ? references.value
      : references.value.filter((item) => item.templateId === filterId.value),
  );

  function back() {
    panel.value = null;
    draft.value = null;
  }

  function openManager() {
    back();
    query.value = "";
    try {
      const raw = getStorage().getItem(templateKey);
      templates.value = readTemplates(raw);
      revision = raw;
      loadError.value = false;
    } catch {
      templates.value = [];
      revision = undefined;
      loadError.value = true;
    }
  }

  // 保存前只对比一次原始记录，避免覆盖打开弹窗后其他页面的修改或损坏数据。
  function currentStorage() {
    try {
      const storage = getStorage();
      if (revision !== undefined && storage.getItem(templateKey) === revision)
        return storage;
      message.error("模板数据已变化，请重新打开模板管理");
    } catch {
      message.error("无法读取本地模板，请检查浏览器存储权限");
    }
    return null;
  }

  function commit(next) {
    const storage = currentStorage();
    if (!storage) return false;
    try {
      const raw = JSON.stringify(next);
      storage.setItem(templateKey, raw);
      revision = raw;
      templates.value = next;
      return true;
    } catch {
      message.error("模板保存失败，请检查浏览器存储空间或权限");
      return false;
    }
  }

  function edit(item = null) {
    draft.value = {
      id: item?.id ?? null,
      name: item?.name ?? "",
      settings: {
        ...defaultSettings,
        ...JSON.parse(JSON.stringify(item?.settings ?? {})),
      },
    };
    panel.value = "edit";
  }

  function save() {
    const { id, name, settings } = draft.value;
    if (!name?.trim()) return message.error("请输入模板名称");
    const next = [...templates.value];
    const fields = {
      name: name.trim(),
      settings: JSON.parse(JSON.stringify(settings)),
    };
    const now = new Date();
    if (id == null) {
      let stamp = now.getTime();
      while (next.some((item) => String(item.id) === String(stamp))) stamp++;
      next.push({ id: String(stamp), ...fields, createdAt: now.toISOString() });
    } else {
      const index = next.findIndex((item) => item.id === id);
      if (index === -1) return message.error("模板不存在");
      next[index] = { ...next[index], ...fields, updatedAt: now.toISOString() };
    }
    if (!commit(next)) return;
    message.success(`已保存模板“${fields.name}”`);
    back();
  }

  function remove(id) {
    const next = templates.value.filter((item) => item.id !== id);
    if (next.length !== templates.value.length && commit(next))
      message.success("模板已删除");
  }

  function openReferences() {
    const storage = currentStorage();
    if (!storage) return;
    filterId.value = null;
    const names = new Map(templates.value.map((item) => [item.id, item.name]));
    references.value = tokens.value.map(({ id, name }) => {
      try {
        const { templateId } = readAccount(storage, id);
        if (templateId == null || templateId === "")
          return { id, name, label: "未引用模板", type: "default" };
        return {
          id,
          name,
          templateId,
          label: names.get(templateId) ?? "模板已删除",
          type: names.has(templateId) ? "success" : "warning",
        };
      } catch {
        return { id, name, label: "账号设置读取失败", type: "error" };
      }
    });
    panel.value = "references";
  }

  const accountIds = computed(() => [
    ...new Set(tokens.value.map((item) => item.id)),
  ]);
  const targets = computed(() => {
    const selected = new Set(selectedTokens.value);
    return accountIds.value.filter((id) => selected.has(id));
  });
  function openApply() {
    selectedId.value = null;
    selectedTokens.value = [];
    panel.value = "apply";
  }
  function selectAll(checked) {
    selectedTokens.value = checked ? [...accountIds.value] : [];
  }
  function addGroup(members) {
    const ids = new Set([...targets.value, ...members]);
    selectedTokens.value = accountIds.value.filter((id) => ids.has(id));
  }
  function apply() {
    const item = templates.value.find((entry) => entry.id === selectedId.value);
    const ids = targets.value;
    if (!item || !ids.length) return message.error("请选择模板和要应用的账号");
    const storage = currentStorage();
    if (!storage) return;
    const failed = [];
    for (const id of ids) {
      try {
        const account = readAccount(storage, id);
        const settings = { ...account, ...item.settings, templateId: item.id };
        storage.setItem(`daily-settings:${id}`, JSON.stringify(settings));
      } catch {
        failed.push(id);
      }
    }
    if (failed.length) {
      selectedTokens.value = failed;
      return message.error(
        `已应用 ${ids.length - failed.length} 个账号，${failed.length} 个账号读写失败，已保留勾选`,
      );
    }
    message.success(`已成功应用模板到 ${ids.length} 个账号`);
    panel.value = null;
  }

  return {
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
  };
}
