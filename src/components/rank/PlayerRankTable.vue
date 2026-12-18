<template>
  <div class="club-warrank-card">
    <!-- 头部信息区 -->
    <div class="header-section">
      <div class="header-left">
        <img
          src="/icons/Ob7pyorzmHiJcbab2c25af264d0758b527bc1b61cc3b.png"
          alt="队伍图标"
          class="header-icon"
        />
        <div class="header-title">
          <h2>{{ title }}</h2>
        </div>
      </div>

      <!-- 数据统计区 -->
      <div class="stats-section" v-if="members">
        <div class="stat-item">
          <span class="stat-label">查询日期:</span>
          <NTag type="info">{{ queryDate }}</NTag>
        </div>
      </div>
    </div>

    <!-- 功能操作区 -->
    <div class="function-section">
      <div class="function-left"></div>
      <div class="function-right">
        <NButton
          size="small"
          :disabled="loading"
          @click="$emit('refresh')"
          class="action-btn refresh-btn"
        >
          <template #icon>
            <NIcon><Refresh /></NIcon>
          </template>
          查询
        </NButton>
        <NButton
          type="primary"
          size="small"
          :disabled="!total || loading"
          :loading="exporting"
          @click="exportToImage"
          class="action-btn export-btn"
        >
          <template #icon>
            <NIcon><Copy /></NIcon>
          </template>
          导出图片
        </NButton>
      </div>
    </div>

    <!-- 表格内容区 -->
    <div class="table-content">
      <!-- 加载状态 -->
      <div v-if="loading" class="loading-state">
        <NSpin size="large">
          <template #description> 正在加载{{ title }}数据... </template>
        </NSpin>
      </div>

      <div
        v-else-if="total"
        ref="table"
        :key="currentPage"
        class="table-container"
      >
        <!-- 表格标题行 -->
        <div class="table-header">
          <div class="table-cell rank">排名</div>
          <div class="table-cell server">服务器</div>
          <div class="table-cell avatar">头像</div>
          <div class="table-cell role-id">玩家ID</div>
          <div class="table-cell name">玩家名称</div>
          <div class="table-cell power">战力</div>
          <div class="table-cell score">{{ scoreLabel }}</div>
        </div>

        <!-- 表格数据行 -->
        <div
          v-for="[memberId, memberData] in rows"
          :key="memberId"
          class="table-row"
        >
          <div class="table-cell rank">
            <RankPosition :rank="memberData.rank" />
          </div>
          <div class="table-cell server">{{ memberData.serverId }}</div>
          <div class="table-cell avatar">
            <RankAvatar :src="memberData.headImg" :name="memberData.name" />
          </div>
          <div
            class="table-cell role-id clickable"
            @click="$emit('select', memberData.roleId)"
          >
            {{ memberData.roleId }}
          </div>
          <div class="table-cell name">
            {{ memberData.name }}
            <NTag
              v-if="memberData.legacy > 0"
              :style="legacyTagStyle(memberData.legacy)"
              size="small"
              style="margin-left: 8px"
            >
              {{ legacycolor[memberData.legacy]?.name || "未知" }}
            </NTag>
          </div>
          <div class="table-cell power">{{ memberData.power }}</div>
          <div class="table-cell score">{{ memberData.score }}</div>
        </div>
      </div>
      <NEmpty
        v-else-if="members"
        class="empty-state"
        description="暂无榜单数据"
      />
      <div class="pagination-container" v-if="!loading && total > pageSize">
        <NPagination
          v-model:page="currentPage"
          :page-size="pageSize"
          :item-count="total"
          :page-slot="5"
        />
      </div>
    </div>
  </div>
</template>
<script setup>
import { Copy, Refresh } from "@vicons/ionicons5";
import {
  NButton,
  NEmpty,
  NIcon,
  NPagination,
  NSpin,
  NTag,
  useMessage,
} from "naive-ui";
import { legacycolor } from "@/utils/HeroList";
import RankAvatar from "./RankAvatar.vue";
import { usePlayerRankPage } from "./rankListView.js";
import RankPosition from "./RankPosition.vue";
import { useRankImageExport } from "./useRankImageExport.js";

const props = defineProps({
  title: { type: String, required: true },
  scoreLabel: { type: String, required: true },
  queryDate: { type: String, required: true },
  loading: Boolean,
  members: { type: Object, default: null },
});
defineEmits(["refresh", "select"]);

const { currentPage, pageSize, total, rows } = usePlayerRankPage(
  () => props.members,
);
const { table, exporting, exportImage } = useRankImageExport(useMessage());
function legacyTagStyle(legacy) {
  const backgroundColor = legacycolor[legacy]?.value;
  if (!backgroundColor) return;
  const color = ["orange", "red", "gold"].includes(backgroundColor)
    ? "#000"
    : "#fff";
  return { backgroundColor, color };
}

function exportToImage() {
  const date = props.queryDate.replace("/", "年").replace("/", "月");
  return exportImage(`${date}日${props.title}信息.png`);
}
</script>
<style scoped lang="scss">
// 卡片样式
.club-warrank-card {
  width: 100%;
  height: 100%;
  background: var(--bg-primary);
  border-radius: 0;
  box-shadow: none;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

// 头部信息区
.header-section {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: var(--spacing-lg);
  background: var(--bg-primary);
  border-bottom: 1px solid var(--border-light);
  flex-shrink: 0;

  .header-left {
    display: flex;
    align-items: center;
    gap: var(--spacing-md);
  }

  .header-icon {
    width: 40px;
    height: 40px;
    object-fit: contain;
    border-radius: var(--border-radius-md);
    background: var(--bg-secondary);
    padding: var(--spacing-xs);
    box-sizing: border-box;
  }

  .header-title {
    h2 {
      margin: 0;
      font-size: var(--font-size-xl);
      font-weight: var(--font-weight-bold);
      color: var(--text-primary);
    }
  }

  // 数据统计区
  .stats-section {
    display: flex;
    gap: var(--spacing-lg);
    align-items: center;

    .stat-item {
      display: flex;
      align-items: center;
      gap: var(--spacing-sm);

      .stat-label {
        font-size: var(--font-size-sm);
        color: var(--text-secondary);
        font-weight: var(--font-weight-medium);
      }

      :deep(.n-tag) {
        font-size: var(--font-size-sm);
        padding: 4px 8px;
      }
    }
  }
}

// 功能操作区
.function-section {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: var(--spacing-md) var(--spacing-lg);
  background: var(--bg-secondary);
  border-bottom: 1px solid var(--border-light);
  flex-shrink: 0;

  .function-right {
    display: flex;
    align-items: center;
    gap: var(--spacing-sm);

    .action-btn {
      font-size: var(--font-size-sm);
      padding: 6px 12px;
      border-radius: var(--border-radius-sm);
      transition: all var(--transition-fast);

      &:hover {
        transform: translateY(-1px);
        box-shadow: var(--shadow-medium);
      }

      &.refresh-btn {
        background: var(--bg-primary);
        border: 1px solid var(--border-medium);
      }

      &.export-btn {
        background: var(--primary-color);
        color: var(--bg-primary);

        &:hover {
          background: var(--primary-color-hover);
        }
      }
    }
  }
}

// 表格内容区
.table-content {
  --rank-highlight: #945006;

  flex: 1;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  background: var(--bg-primary);
  height: calc(100% - 200px);

  [data-theme="dark"] & {
    --rank-highlight: var(--warning-color);
  }

  // 加载状态
  .loading-state {
    display: flex;
    align-items: center;
    justify-content: center;
    flex: 1;
    background: var(--bg-primary);
    height: 100%;

    :deep(.n-spin) {
      font-size: var(--font-size-lg);

      .n-spin-description {
        font-size: var(--font-size-sm);
        color: var(--text-secondary);
      }
    }
  }

  // 表格容器
  .table-container {
    flex: 1;
    overflow: auto;
    background: var(--bg-primary);
    height: 100%;

    // 滚动条样式
    ::-webkit-scrollbar {
      width: 8px;
      height: 8px;
    }

    ::-webkit-scrollbar-track {
      background: var(--bg-secondary);
      border-radius: var(--border-radius-sm);
    }

    ::-webkit-scrollbar-thumb {
      background: var(--border-medium);
      border-radius: var(--border-radius-sm);

      &:hover {
        background: var(--border-dark);
      }
    }

    // 表格标题行
    .table-header {
      display: flex;
      background: linear-gradient(
        180deg,
        var(--bg-secondary) 0%,
        var(--bg-primary) 100%
      );
      border-bottom: 2px solid var(--border-medium);
      font-weight: var(--font-weight-bold);
      color: var(--text-primary);
      font-size: var(--font-size-sm);
      padding: var(--spacing-xs) var(--spacing-sm);
      position: sticky;
      top: 0;
      z-index: 100;
      box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);

      // 确保所有标题头居中对齐
      .table-cell {
        justify-content: center;
      }
    }

    // 表格数据行
    .table-row {
      display: flex;
      align-items: center;
      padding: var(--spacing-xs) var(--spacing-sm);
      border-bottom: 1px solid var(--border-light);
      transition: all var(--transition-fast);
      background: var(--bg-primary);

      &:hover {
        background: var(--bg-secondary);
        transform: translateX(2px);
        box-shadow: inset 3px 0 0 var(--primary-color);
      }

      &:last-child {
        border-bottom: none;
      }
    }

    // 表格单元格
    .table-cell {
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 0 var(--spacing-xs);
      font-size: var(--font-size-sm);
      color: var(--text-primary);

      // 单元格宽度分配
      &.rank {
        width: 90px;
        min-width: 90px;
        font-weight: var(--font-weight-bold);
        color: var(--text-primary);
        padding: 4px 8px;
      }

      &.server {
        width: 80px;
        min-width: 80px;
      }

      &.avatar {
        width: 60px;
        min-width: 60px;

        .member-avatar {
          width: 40px;
          height: 40px;
          border-radius: 50%;
          object-fit: cover;
          border: 1px solid var(--border-light);
        }

        .member-avatar-placeholder {
          width: 40px;
          height: 40px;
          border-radius: 50%;
          background: var(--bg-secondary);
          display: flex;
          align-items: center;
          justify-content: center;
          font-weight: bold;
          color: var(--text-secondary);
          border: 1px solid var(--border-light);
        }
      }

      &.role-id {
        width: 120px;
        min-width: 120px;

        &.clickable {
          cursor: pointer;
          color: var(--primary-color);
          text-decoration: underline;

          &:hover {
            color: var(--primary-color-hover);
          }
        }
      }

      &.name {
        width: 150px;
        min-width: 150px;
        font-weight: var(--font-weight-medium);
      }

      &.power {
        width: 100px;
        min-width: 100px;
        color: var(--rank-highlight);
      }

      &.score {
        width: 100px;
        min-width: 100px;
        color: var(--primary-color);
        font-weight: bold;
      }
    }
  }

  .empty-state {
    margin: auto;
  }

  // 分页控件
  .pagination-container {
    flex-shrink: 0;
    overflow-x: auto;
    display: flex;
    justify-content: center;
    padding: var(--spacing-md);
    background: var(--bg-primary);
    border-top: 1px solid var(--border-light);
  }
}
</style>
