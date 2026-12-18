import { useDialog, useMessage } from "naive-ui";
import { onScopeDispose, ref } from "vue";
import { restoreFullBackup, validateBackup } from "@/utils/fullBackup";

// The account page additionally accepts older, partial exports.
export function useBackupRestore({
  blocked = () => false,
  importPartial,
} = {}) {
  const message = useMessage();
  const dialog = useDialog();
  const restoring = ref(false);
  let disposed = false;
  let prompt;
  onScopeDispose(() => {
    disposed = true;
    prompt?.destroy();
  });
  async function handleRestoreFile({ file, onFinish, onError }) {
    if (restoring.value || blocked()) {
      onError();
      return;
    }
    restoring.value = true;
    let confirmed = false;
    try {
      const data = JSON.parse(await file.file.text());
      if (disposed || blocked()) return;
      const invalid = validateBackup(data);
      if (invalid) {
        if (importPartial && Array.isArray(data?.tokens)) importPartial(data);
        else message.error(invalid);
        return;
      }
      const mode = await new Promise((resolve) => {
        prompt = dialog.warning({
          title: "恢复备份",
          content:
            "合并只补充本机缺少的条目。覆盖会先清空本浏览器中的账号和配置，再写入备份。关闭窗口可取消。",
          positiveText: "合并",
          negativeText: "覆盖",
          onPositiveClick: () => resolve("merge"),
          onNegativeClick: () => resolve("replace"),
          onAfterLeave: () => resolve(null),
        });
      });
      if (!mode || disposed || blocked()) return;
      const result = await restoreFullBackup(data, mode);
      confirmed = true;
      message.success(
        `恢复完成，已写入 ${result.localStorageKeys} 项本地配置。页面即将刷新。`,
      );
      window.setTimeout(() => window.location.reload(), 800);
    } catch (error) {
      message.error(
        error instanceof SyntaxError
          ? "文件解析失败，请选择有效的 JSON 文件"
          : `恢复失败：${error.message}`,
      );
    } finally {
      if (!confirmed) restoring.value = false;
      onFinish();
    }
  }
  return { restoring, handleRestoreFile };
}
