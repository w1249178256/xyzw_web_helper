import { computed, ref } from "vue";

const SORT_KEY = "tokenSortConfig";

export const sortFields = [
  { value: "name", label: "名称" },
  { value: "server", label: "服务器" },
  { value: "createdAt", label: "创建时间" },
  { value: "lastUsed", label: "最后使用" },
  { value: "manual", label: "手动排序" },
];

export function parseTokenSortConfig(saved) {
  const fallback = { field: "createdAt", direction: "asc" };
  if (!saved) return fallback;
  try {
    const config = JSON.parse(saved);
    if (!sortFields.some(({ value }) => value === config?.field))
      return fallback;
    return {
      field: config.field,
      direction: config.direction === "desc" ? "desc" : "asc",
    };
  } catch {
    return fallback;
  }
}

function sortValue(token, field) {
  if (field === "createdAt" || field === "lastUsed") {
    return new Date(token[field] || 0).getTime() || 0;
  }
  return String(token[field] ?? "").toLowerCase();
}

export function sortTokens(tokens, { field, direction }) {
  if (field === "manual") return tokens;
  const order = direction === "desc" ? -1 : 1;
  return [...tokens].sort((a, b) => {
    const left = sortValue(a, field);
    const right = sortValue(b, field);
    if (left === right) return 0;
    return left < right ? -order : order;
  });
}

// 两个页面共用同一份偏好，手动排序始终沿用账号存储顺序。
export function useTokenSort(getTokens, storage = localStorage) {
  const sortConfig = ref(parseTokenSortConfig(storage.getItem(SORT_KEY)));
  const sortedTokens = computed(() =>
    sortTokens(getTokens(), sortConfig.value),
  );

  function setSort(field, direction) {
    sortConfig.value = { field, direction };
    storage.setItem(SORT_KEY, JSON.stringify(sortConfig.value));
  }

  function toggleSort(field) {
    if (field === "manual") {
      setSort(field, sortConfig.value.direction);
      return;
    }
    const descending =
      sortConfig.value.field === field && sortConfig.value.direction === "asc";
    setSort(field, descending ? "desc" : "asc");
  }

  return { sortConfig, sortedTokens, toggleSort };
}
