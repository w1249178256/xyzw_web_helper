<template>
  <div class="backup-page">
    <div class="container">
      <div class="page-header">
        <h1>备份 / 恢复</h1>
        <p>导出或恢复全部账号与配置，用于换浏览器 / 换设备</p>
      </div>

      <a-card>
        <div class="backup-items">
          <!-- Export: download all data as a single JSON file -->
          <div class="backup-item">
            <div class="backup-info">
              <h3>一键备份</h3>
              <p>
                导出全部账号 Token、BIN
                登录凭据、批量设置、定时任务、任务模板及所有本地配置
              </p>
            </div>
            <div class="backup-action">
              <n-button
                type="primary"
                :loading="backingUp"
                :disabled="restoring"
                @click="handleBackup"
              >
                备份
              </n-button>
            </div>
          </div>

          <!-- Restore: pick a backup file, then choose replace or merge -->
          <div class="backup-item">
            <div class="backup-info">
              <h3>一键恢复</h3>
              <p>从备份文件恢复全部数据（换浏览器 / 换设备后使用）</p>
            </div>
            <div class="backup-action">
              <n-upload
                :show-file-list="false"
                :disabled="backingUp || restoring"
                accept=".json"
                :custom-request="handleRestoreFile"
              >
                <n-button type="info" :loading="restoring" :disabled="backingUp"
                  >恢复</n-button
                >
              </n-upload>
            </div>
          </div>
        </div>
      </a-card>
    </div>
  </div>
</template>

<script setup>
import { useMessage } from "naive-ui";
import { ref } from "vue";
import { onBeforeRouteLeave } from "vue-router";
import { useBackupRestore } from "@/composables/useBackupRestore";
import { collectFullBackup, downloadBackupFile } from "@/utils/fullBackup";
const message = useMessage();
const backingUp = ref(false);
const { restoring, handleRestoreFile } = useBackupRestore({
  blocked: () => backingUp.value,
});

onBeforeRouteLeave(() => {
  if (restoring.value) {
    message.warning("请先完成或取消恢复，再离开此页面");
    return false;
  }
});

// Export the full backup (localStorage config + IndexedDB incl. BIN data)
// and trigger a file download.
const handleBackup = async () => {
  if (backingUp.value || restoring.value) return;
  backingUp.value = true;
  try {
    const backup = await collectFullBackup();
    const accountCount =
      backup.indexedDB?.xyzw_token_db?.gameTokens?.length ?? 0;
    const binCount = backup.indexedDB?.xyzw?.tokens?.length ?? 0;
    downloadBackupFile(backup);
    message.success(
      `备份已下载：账号记录 ${accountCount} 条，BIN 凭据 ${binCount} 份`,
    );
  } catch (error) {
    console.error("备份失败:", error);
    message.error(`备份失败：${error.message}`);
  } finally {
    backingUp.value = false;
  }
};
</script>

<style scoped lang="scss">
.backup-page {
  min-height: 100dvh;
  background: var(--bg-secondary);
  padding: var(--spacing-xl) 0;
  padding-bottom: calc(var(--spacing-md) + env(safe-area-inset-bottom));
}

.container {
  max-width: 800px;
  margin: 0 auto;
  padding: 0 var(--spacing-lg);
}

.page-header {
  text-align: center;
  margin-bottom: var(--spacing-2xl);

  h1 {
    font-size: var(--font-size-3xl);
    font-weight: var(--font-weight-bold);
    color: var(--text-primary);
    margin-bottom: var(--spacing-sm);
  }

  p {
    color: var(--text-secondary);
    font-size: var(--font-size-lg);
    margin: 0;
  }
}

.backup-items {
  display: flex;
  gap: var(--spacing-lg);
  flex-direction: column;

  .backup-item {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: var(--spacing-lg);
    border: 1px solid var(--border-light);
    border-radius: var(--border-radius-medium);
    transition: all var(--transition-fast);

    &:hover {
      box-shadow: var(--shadow-light);
    }

    .backup-info {
      flex: 1;
      min-width: 0;

      h3 {
        font-size: var(--font-size-md);
        font-weight: var(--font-weight-medium);
        color: var(--text-primary);
        margin-bottom: var(--spacing-xs);
      }

      p {
        color: var(--text-secondary);
        font-size: var(--font-size-sm);
        margin: 0;
        line-height: 1.6;
      }
    }

    .backup-action {
      flex: 0 0 auto;
      flex-shrink: 0;
      display: flex;
      align-items: center;
    }
  }
}

@media (max-width: 768px) {
  .container {
    padding: 0 var(--spacing-md);
  }

  .backup-item {
    flex-direction: column;
    align-items: flex-start;
    gap: var(--spacing-md);

    .backup-action {
      width: 100%;
    }
  }
}
</style>
