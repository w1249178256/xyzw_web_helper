<template>
  <div class="changelog-page">
    <div class="changelog-container">
      <router-link to="/">← 返回首页</router-link>
      <div class="page-header">
        <div class="header-content">
          <h1 class="page-title">
            <i class="icon-history">📜</i>
            更新日志
          </h1>
          <p class="page-description">查看系统的最新更新和改进内容</p>
        </div>

        <!-- 筛选器 -->
        <div class="filter-section">
          <div class="filter-group">
            <label>版本类型：</label>
            <div class="filter-buttons">
              <button
                v-for="type in versionTypes"
                :key="type.value"
                class="filter-btn"
                :class="[{ active: selectedType === type.value }]"
                @click="selectedType = type.value"
              >
                {{ type.label }}
              </button>
            </div>
          </div>
        </div>
      </div>

      <!-- 统计信息 -->
      <div class="stats-grid">
        <div class="stat-card">
          <div class="stat-icon">🚀</div>
          <div class="stat-content">
            <div class="stat-value">{{ stats.totalVersions }}</div>
            <div class="stat-label">总版本数</div>
          </div>
        </div>
        <div class="stat-card">
          <div class="stat-icon">✨</div>
          <div class="stat-content">
            <div class="stat-value">{{ stats.totalFeatures }}</div>
            <div class="stat-label">新功能</div>
          </div>
        </div>
        <div class="stat-card">
          <div class="stat-icon">🐛</div>
          <div class="stat-content">
            <div class="stat-value">{{ stats.totalFixes }}</div>
            <div class="stat-label">修复问题</div>
          </div>
        </div>
        <div class="stat-card">
          <div class="stat-icon">⬆️</div>
          <div class="stat-content">
            <div class="stat-value">{{ stats.totalImprovements }}</div>
            <div class="stat-label">优化改进</div>
          </div>
        </div>
      </div>

      <!-- 更新日志列表 -->
      <div class="changelog-list">
        <transition-group name="changelog-fade">
          <ChangelogCard
            v-for="entry in filteredChangelogs"
            :key="entry.version"
            :entry="entry"
          />
        </transition-group>

        <!-- 空状态 -->
        <div v-if="filteredChangelogs.length === 0" class="empty-state">
          <div class="empty-icon">📭</div>
          <p class="empty-text">暂无该类型的更新日志</p>
          <button class="reset-filter-btn" @click="selectedType = 'all'">
            重置筛选
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, ref } from "vue";
import ChangelogCard from "@/components/ChangelogCard.vue";
import { useChangelogStore } from "@/stores/changelogStore";

const changelogStore = useChangelogStore();

const selectedType = ref("all");

const versionTypes = [
  { value: "all", label: "全部" },
  { value: "major", label: "主要版本" },
  { value: "minor", label: "次要版本" },
  { value: "patch", label: "补丁" },
  { value: "hotfix", label: "热修复" },
];

const filteredChangelogs = computed(() => {
  if (selectedType.value === "all") {
    return changelogStore.changelogs;
  }
  return changelogStore.changelogs.filter(
    (changelog) => changelog.type === selectedType.value,
  );
});

const stats = computed(() => ({
  totalVersions: changelogStore.changelogs.length,
  totalFeatures: changelogStore.changelogs.reduce(
    (sum, log) => sum + (log.features?.length || 0),
    0,
  ),
  totalFixes: changelogStore.changelogs.reduce(
    (sum, log) => sum + (log.fixes?.length || 0),
    0,
  ),
  totalImprovements: changelogStore.changelogs.reduce(
    (sum, log) => sum + (log.improvements?.length || 0),
    0,
  ),
}));
</script>

<style scoped>
.changelog-page {
  min-height: 100vh;
  --card-bg: var(--bg-primary);
  --bg-color: var(--bg-secondary);
  background: var(--bg-color);
  padding: 40px 20px;
}

.changelog-container {
  max-width: 900px;
  margin: 0 auto;
}

/* 页面头部 */
.page-header {
  margin-bottom: 40px;
}

.header-content {
  text-align: center;
  margin-bottom: 32px;
}

.page-title {
  font-size: 36px;
  font-weight: 700;
  color: var(--text-primary);
  margin: 0 0 12px 0;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
}

.icon-history {
  font-size: 40px;
}

.page-description {
  font-size: 16px;
  color: var(--text-secondary);
  margin: 0;
}

/* 筛选器 */
.filter-section {
  background: var(--card-bg);
  border-radius: 12px;
  padding: 20px;
  border: 1px solid var(--border-color);
}

.filter-group label {
  display: block;
  font-size: 14px;
  font-weight: 600;
  color: var(--text-primary);
  margin-bottom: 12px;
}

.filter-buttons {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.filter-btn {
  padding: 8px 16px;
  border: 1px solid var(--border-color);
  background: var(--bg-color);
  color: var(--text-secondary);
  border-radius: 8px;
  cursor: pointer;
  font-size: 14px;
  font-weight: 500;
  transition: all 0.2s ease;
}

.filter-btn:hover {
  background: var(--card-bg);
  border-color: var(--primary-color);
}

.filter-btn.active {
  background: var(--primary-color);
  color: white;
  border-color: var(--primary-color);
}

/* 统计卡片 */
.stats-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 16px;
  margin-bottom: 32px;
}

.stat-card {
  background: var(--card-bg);
  border: 1px solid var(--border-color);
  border-radius: 12px;
  padding: 20px;
  display: flex;
  align-items: center;
  gap: 16px;
  transition: all 0.3s ease;
}

.stat-card:hover {
  transform: translateY(-2px);
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
}

.stat-icon {
  font-size: 32px;
}

.stat-content {
  flex: 1;
}

.stat-value {
  font-size: 24px;
  font-weight: 700;
  color: var(--text-primary);
  margin-bottom: 4px;
}

.stat-label {
  font-size: 12px;
  color: var(--text-secondary);
}

/* 更新日志列表 */
.changelog-list {
  margin-bottom: 40px;
}

/* 空状态 */
.empty-state {
  text-align: center;
  padding: 60px 20px;
  background: var(--card-bg);
  border: 1px solid var(--border-color);
  border-radius: 12px;
}

.empty-icon {
  font-size: 64px;
  margin-bottom: 16px;
}

.empty-text {
  color: var(--text-secondary);
  font-size: 16px;
  margin: 0 0 20px 0;
}

.reset-filter-btn {
  padding: 10px 24px;
  background: var(--primary-color);
  color: white;
  border: none;
  border-radius: 8px;
  font-size: 14px;
  cursor: pointer;
  transition: all 0.2s ease;
}

.reset-filter-btn:hover {
  transform: scale(1.05);
  box-shadow: 0 4px 12px rgba(102, 126, 234, 0.3);
}

/* 过渡动画 */
.changelog-fade-enter-active,
.changelog-fade-leave-active {
  transition: all 0.3s ease;
}

.changelog-fade-enter-from {
  opacity: 0;
  transform: translateY(20px);
}

.changelog-fade-leave-to {
  opacity: 0;
  transform: translateY(-20px);
}

/* 响应式设计 */
@media (max-width: 768px) {
  .changelog-page {
    padding: 20px 12px;
  }

  .page-title {
    font-size: 28px;
  }

  .stats-grid {
    grid-template-columns: repeat(2, 1fr);
  }

  .filter-buttons {
    justify-content: center;
  }
}
</style>
