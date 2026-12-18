<template>
  <div class="table-content" :class="{ gold: isGold }">
    <!-- 加载状态 -->
    <div v-if="loading" class="loading-state">
      <NSpin size="large">
        <template #description> 正在加载俱乐部数据... </template>
      </NSpin>
    </div>

    <!-- 匹配列表 -->
    <div v-else-if="rows.length" ref="table" class="table-container">
      <!-- 表格标题行 -->
      <div class="table-header">
        <div class="table-cell rank">排名</div>
        <div class="table-cell alliance">联盟</div>
        <div class="table-cell server">服务器</div>
        <div class="table-cell avatar">头像</div>
        <div class="table-cell name">名称</div>
        <div class="table-cell red-quench">红淬</div>
        <div v-if="!isGold" class="table-cell score">积分</div>
        <div class="table-cell first-3">前三车头</div>
        <div class="table-cell power">战力</div>
        <div v-if="isGold" class="table-cell score">黄金积分</div>
        <div class="table-cell level">等级</div>
        <div class="table-cell announcement">公告</div>
      </div>

      <!-- 表格数据行 -->
      <div
        v-for="member in rows"
        :key="member.id"
        class="table-row"
        :class="getAllianceClass(member.alliance || '未知联盟')"
      >
        <div class="table-cell rank">
          <RankPosition :rank="member.rank" />
        </div>
        <div class="table-cell alliance">
          <span class="alliance-tag">{{ member.alliance || "未知联盟" }}</span>
        </div>
        <div class="table-cell server">{{ member.serverId || 0 }}</div>
        <div class="table-cell avatar">
          <RankAvatar :src="member.logo" :name="member.name" />
        </div>
        <div class="table-cell name">{{ member.name }}</div>
        <div class="table-cell red-quench">{{ member.redQuench || 0 }}</div>
        <div v-if="!isGold" class="table-cell score">
          {{ formatScore(member.score) }}
        </div>
        <div class="table-cell first-3">
          <div class="hero-avatars">
            <div
              v-for="(hero, heroIndex) in member.topHeroes"
              :key="heroIndex"
              class="hero-card"
            >
              <div class="hero-avatar-container" @click="$emit('select', hero)">
                <RankAvatar kind="hero" :src="hero.headImg" :name="hero.name" />
              </div>
              <div class="hero-info">
                <div class="hero-name">{{ hero.name || "未知" }}</div>
                <div class="hero-stats">
                  <span class="hero-power">{{ formatPower(hero.power) }}</span>
                  <span
                    class="hero-redquench"
                    :class="getRedQuenchClass(hero.redQuench)"
                    >{{ hero.redQuench }}红</span
                  >
                </div>
              </div>
            </div>
          </div>
        </div>
        <div class="table-cell power">
          {{ formatPower(member.power) || 0 }}
        </div>
        <div v-if="isGold" class="table-cell score">
          {{ formatScore(member.score) }}
        </div>
        <div class="table-cell level">
          <span>{{ member.level || 30 }}</span>
        </div>
        <div class="table-cell announcement">
          {{ member.announcement || "" }}
        </div>
      </div>
    </div>

    <!-- 空状态 -->
    <div v-else class="empty-state">
      <NEmpty description="暂无俱乐部数据" size="large">
        <template #icon>
          <NIcon>
            <DocumentText />
          </NIcon>
        </template>
      </NEmpty>
    </div>
  </div>
</template>
<script setup>
import { DocumentText } from "@vicons/ionicons5";
import { NEmpty, NIcon, NSpin, useMessage } from "naive-ui";
import { computed } from "vue";
import RankAvatar from "./RankAvatar.vue";
import { clubRankRows, formatPower, formatScore } from "./rankListView.js";
import RankPosition from "./RankPosition.vue";
import { useRankImageExport } from "./useRankImageExport.js";

const props = defineProps({
  members: { type: Array, default: () => [] },
  loading: Boolean,
  goldStartRank: { type: Number, default: null },
});
defineEmits(["select"]);
const isGold = computed(() => props.goldStartRank !== null);
const rows = computed(() => clubRankRows(props.members, props.goldStartRank));
const { table, exporting, exportImage } = useRankImageExport(useMessage());
defineExpose({ exporting, exportImage });

// 联盟样式类
const getAllianceClass = (alliance) => {
  switch (alliance) {
    case "大联盟":
      return "alliance-large";
    case "梦盟":
      return "alliance-dream";
    case "正义联盟":
      return "alliance-xin-justice";
    case "龙盟":
      return "alliance-dragon";
    case "曦盟":
      return "alliance-xi";
    case "未知联盟":
      return "alliance-unknown";
    default:
      return "alliance-other";
  }
};

// 红淬样式类
const getRedQuenchClass = (redQuench) => {
  if (redQuench >= 60) {
    return "redquench-high";
  } else if (redQuench >= 50) {
    return "redquench-medium";
  } else {
    return "redquench-low";
  }
};
</script>
<style scoped lang="scss">
// 表格内容区
.table-content {
  --rank-highlight: #945006;
  --rank-low: #11753e;
  --rank-high: var(--error-color);

  flex: 1;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  background: var(--bg-primary);
  height: calc(100% - 200px);

  [data-theme="dark"] & {
    --rank-highlight: var(--warning-color);
    --rank-low: var(--success-color);
    --rank-high: #ff819f;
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

  // 空状态
  .empty-state {
    display: flex;
    align-items: center;
    justify-content: center;
    flex: 1;
    background: var(--bg-primary);
    height: 100%;

    :deep(.n-empty) {
      font-size: var(--font-size-sm);

      .n-empty-description {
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

      // 联盟样式类
      &.alliance-large {
        .alliance-tag {
          --alliance-text: var(--bg-primary);
          background: var(--primary-color);
        }
      }

      &.alliance-dream {
        .alliance-tag {
          background: #11753e;
        }
      }

      &.alliance-xin-justice {
        .alliance-tag {
          background: #1665bf;
        }
      }

      &.alliance-dragon {
        .alliance-tag {
          background: var(--error-color);
        }
      }

      &.alliance-xi {
        .alliance-tag {
          background: #9c27b0;
        }
      }

      &.alliance-unknown {
        .alliance-tag {
          background: #945006;
        }
      }

      &.alliance-other {
        .alliance-tag {
          --alliance-text: var(--bg-primary);
          background: var(--text-secondary);
        }
      }
    }

    // 表格单元格
    .table-cell {
      display: flex;
      align-items: center;
      padding: 0 var(--spacing-xs);
      font-size: var(--font-size-sm);
      color: var(--text-primary);

      // 单元格宽度分配
      &.rank {
        width: 90px;
        min-width: 90px;
        justify-content: center;
        font-weight: var(--font-weight-bold);
        color: var(--text-primary);
        padding: 4px 8px;
      }

      &.alliance {
        width: 80px;
        min-width: 80px;

        .alliance-tag {
          display: inline-block;
          padding: 3px 8px;
          border-radius: var(--border-radius-full);
          font-size: var(--font-size-xs);
          font-weight: var(--font-weight-bold);
          color: var(--alliance-text, white);
          transition: all var(--transition-fast);

          &:hover {
            transform: scale(1.05);
            box-shadow: var(--shadow-medium);
          }
        }
      }

      &.avatar {
        width: 50px;
        min-width: 50px;
        justify-content: center;

        .member-avatar {
          width: 32px;
          height: 32px;
          border-radius: 50%;
          object-fit: cover;
          border: 2px solid var(--border-light);
          transition: all var(--transition-fast);

          &:hover {
            transform: scale(1.2);
            box-shadow: var(--shadow-medium);
            border-color: var(--primary-color);
          }
        }

        .member-avatar-placeholder {
          width: 32px;
          height: 32px;
          border-radius: 50%;
          background: var(--primary-color-light);
          color: var(--primary-color);
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: var(--font-size-md);
          font-weight: var(--font-weight-bold);
          border: 2px solid var(--border-light);
        }
      }

      &.name {
        width: 120px;
        min-width: 120px;
        font-weight: var(--font-weight-medium);
        color: var(--text-primary);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }

      &.red-quench {
        width: 80px;
        min-width: 80px;
        color: var(--primary-color);
        font-weight: var(--font-weight-medium);
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 4px;

        &::before {
          content: "";
          width: 8px;
          height: 8px;
          border-radius: 50%;
          background: var(--error-color);
        }
      }

      &.score {
        width: 80px;
        min-width: 80px;
        font-weight: var(--font-weight-medium);
        color: var(--rank-highlight);
        justify-content: center;
        text-align: center;
      }

      &.first-3 {
        width: 350px;
        min-width: 405px;

        .hero-avatars {
          display: flex;
          gap: var(--spacing-xs);
          align-items: center;
          justify-content: flex-start;
          width: 100%;
          flex-wrap: nowrap;
          padding: var(--spacing-xs) 0;
          overflow: hidden;
        }

        .hero-card {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: calc(var(--spacing-xs) / 2);
          padding: calc(var(--spacing-xs) / 2);
          background: var(--bg-secondary);
          border-radius: var(--border-radius-sm);
          border: 1px solid var(--border-light);
          transition: all var(--transition-fast);
          min-width: 120px;
          flex: 1;
          max-width: 130px;
          cursor: pointer;

          &:hover {
            background: var(--bg-primary);
            transform: translateY(-2px);
            box-shadow: var(--shadow-medium);
            border-color: var(--primary-color);
          }

          &:active {
            transform: translateY(0);
            box-shadow: var(--shadow-sm);
          }
        }

        .hero-avatar-container {
          position: relative;
          display: flex;
          align-items: center;
          justify-content: center;
          width: 100%;
          cursor: pointer;
        }

        .hero-avatar {
          width: 50px;
          height: 50px;
          border-radius: 50%;
          object-fit: cover;
          border: 2px solid var(--border-light);
          transition: all var(--transition-fast);
          cursor: pointer;

          &:hover {
            transform: scale(1.1);
            border-color: var(--primary-color);
          }

          &:active {
            transform: scale(0.95);
          }
        }

        .hero-avatar-placeholder {
          width: 40px;
          height: 40px;
          border-radius: 50%;
          background: var(--primary-color-light);
          color: var(--primary-color);
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: var(--font-size-sm);
          font-weight: var(--font-weight-bold);
          border: 2px solid var(--border-light);
          cursor: pointer;
          transition: all var(--transition-fast);

          &:hover {
            transform: scale(1.1);
            box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
          }

          &:active {
            transform: scale(0.95);
          }
        }

        .hero-info {
          flex: 1;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 2px;
          width: 100%;
        }

        .hero-name {
          font-size: var(--font-size-xs);
          font-weight: var(--font-weight-medium);
          color: var(--text-primary);
          text-align: center;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          width: 100%;
        }

        .hero-stats {
          flex-wrap: wrap;
          display: flex;
          flex-direction: row;
          align-items: center;
          justify-content: center;
          gap: var(--spacing-xs);
          font-size: var(--font-size-xs);
        }

        .hero-power,
        .hero-redquench {
          display: inline-block;
        }

        .hero-power {
          color: var(--text-primary);
          font-weight: var(--font-weight-medium);
        }

        .hero-redquench {
          font-weight: var(--font-weight-bold);
          padding: 1px 6px;
          border-radius: var(--border-radius-full);

          &.redquench-high {
            color: var(--rank-high);
          }

          &.redquench-medium {
            color: var(--rank-highlight);
          }

          &.redquench-low {
            color: var(--rank-low);
          }
        }
      }

      &.power {
        width: 100px;
        min-width: 100px;
        justify-content: center;
        font-weight: var(--font-weight-bold);
        color: var(--primary-color);
        font-size: var(--font-size-base);
        text-align: center;
      }

      &.level {
        width: 70px;
        min-width: 70px;
        justify-content: center;

        &::before {
          content: "Lv.";
          font-size: var(--font-size-xs);
          color: var(--text-secondary);
          margin-right: 2px;
        }

        span {
          display: inline-block;
          padding: 2px 8px;
          background: var(--primary-color-light);
          color: var(--primary-color);
          border-radius: var(--border-radius-full);
          font-weight: var(--font-weight-bold);
          font-size: var(--font-size-sm);
        }
      }

      &.server {
        width: 80px;
        min-width: 80px;
        justify-content: center;
        color: var(--text-secondary);
        font-size: var(--font-size-sm);
        text-align: center;
      }

      &.announcement {
        flex: 1;
        min-width: 150px;
        color: var(--text-secondary);
        white-space: normal;
        overflow: visible;
        text-overflow: clip;
        font-size: var(--font-size-xs);
        line-height: 1.4;
        min-height: 24px;
        word-break: break-all;
      }
    }
  }
}

.table-content.gold .table-container .table-cell {
  &.name,
  &.score {
    font-weight: var(--font-weight-bold);
    font-size: var(--font-size-base);
  }
  &.name {
    white-space: normal;
    overflow: visible;
  }
  &.red-quench {
    font-weight: var(--font-weight-bold);
    color: inherit;
    &::before {
      width: 12px;
      height: 12px;
    }
  }
}
@media (max-width: 1200px) {
  .table-container {
    font-size: var(--font-size-xs);

    .table-header {
      padding: var(--spacing-xs) var(--spacing-sm);
    }

    .table-row {
      padding: var(--spacing-xs) var(--spacing-sm);
    }

    .table-cell {
      padding: 0 var(--spacing-xs);
      font-size: var(--font-size-xs);

      &.rank {
        width: 50px;
        min-width: 50px;
      }

      &.alliance {
        width: 100px;
        min-width: 100px;
      }

      &.avatar {
        width: 50px;
        min-width: 50px;

        .member-avatar,
        .member-avatar-placeholder {
          width: 32px;
          height: 32px;
        }
      }

      &.name {
        width: 120px;
        min-width: 120px;
      }

      &.score,
      &.red-quench {
        width: 80px;
        min-width: 80px;
      }

      &.first-3 {
        width: 350px;
        min-width: 350px;

        .hero-card {
          min-width: 80px;

          .hero-avatar,
          .hero-avatar-placeholder {
            width: 40px;
            height: 40px;
          }

          .hero-name {
            font-size: var(--font-size-xs);
          }

          .hero-stats {
            font-size: var(--font-size-xs);
          }
        }
      }

      &.power {
        width: 100px;
        min-width: 100px;
      }

      &.level,
      &.server {
        width: 70px;
        min-width: 70px;
      }

      &.announcement {
        min-width: 150px;
      }
    }
  }
}
</style>
