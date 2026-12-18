import { computed, ref, watch } from "vue";

export const formatPower = (power) => {
  if (!power) return "0";
  if (power >= 100000000) {
    return `${(power / 100000000).toFixed(2)}亿`;
  }
  if (power >= 10000) {
    return `${(power / 10000).toFixed(2)}万`;
  }
  return power.toString();
};

export function formatScore(score) {
  const value = Number(score);
  return Number.isFinite(value) ? value.toFixed(0) : "0";
}

export function usePlayerRankPage(getMembers) {
  const pageSize = 100;
  const currentPage = ref(1);
  watch(getMembers, () => {
    currentPage.value = 1;
  });
  // 数字键转回对象后会按键重新排序，保留 [ID, 成员] 数组直到渲染。
  const sorted = computed(() =>
    Object.entries(getMembers() ?? {}).sort((a, b) => a[1].rank - b[1].rank),
  );
  const total = computed(() => sorted.value.length);
  const rows = computed(() => {
    const start = (currentPage.value - 1) * pageSize;
    return sorted.value.slice(start, start + pageSize);
  });
  return { rows, currentPage, total, pageSize };
}

// 黄金榜按查询区间编号，伟大航路使用榜单下发的名次和积分。
export function clubRankRows(members, goldStartRank) {
  return members.map((member, index) => ({
    ...member,
    rank: goldStartRank == null ? member.rank : goldStartRank + index,
    score:
      goldStartRank == null ? (member.sRScore ?? member.score) : member.score,
  }));
}

// 表格工具按数值排序，且会对公告执行字符串匹配。只修改导出副本。
export function goldExportRows(members) {
  return members.map((member) => ({
    ...member,
    announcement: String(member.announcement || ""),
    score: Number.isFinite(Number(member.score)) ? Number(member.score) : 0,
  }));
}
