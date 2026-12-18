import {
  computed,
  effectScope,
  onScopeDispose,
  ref,
  shallowRef,
  watch,
} from "vue";

export const batchHostKey = Symbol("batchHost");
const preferenceKey = "batchBackgroundEnabled";

// The provider outlives router views. The scheduling engine is loaded only for
// the batch view or when this browser has opted in and has an enabled plan.
export function createBatchHost({
  tokenStore,
  message,
  pageActive,
  ready,
  load,
  win = window,
}) {
  const background = ref(false);
  const runtime = shallowRef(null);
  const canRun = computed(
    () =>
      ready.value &&
      tokenStore.hasTokens &&
      (pageActive.value || background.value),
  );
  let scope;
  let disposed = false;
  let loading = false;
  function attach(factory) {
    if (!runtime.value) {
      scope = effectScope(true);
      try {
        runtime.value = scope.run(() =>
          factory({ tokenStore, message, pageActive, canRun }),
        );
      } catch (error) {
        scope.stop();
        throw error;
      }
    }
    return runtime.value;
  }
  function release() {
    scope?.stop();
    runtime.value = null;
  }
  function readPreference() {
    try {
      background.value = win.localStorage.getItem(preferenceKey) === "true";
    } catch {
      background.value = false;
    }
  }
  function setBackground(enabled) {
    try {
      win.localStorage.setItem(preferenceKey, String(enabled));
      background.value = enabled;
    } catch {
      message.error("无法保存跨页调度设置，请检查本地存储");
    }
  }
  function hasSchedules() {
    try {
      const tasks = JSON.parse(
        win.localStorage.getItem("scheduledTasks") || "[]",
      );
      return (
        Array.isArray(tasks) &&
        tasks.some((task) => task?.enabled && task.selectedTasks?.length)
      );
    } catch {
      return false;
    }
  }
  async function reconcile() {
    if (disposed || pageActive.value) return;
    if (!canRun.value) {
      if (!runtime.value?.batchBusy.value) release();
      return;
    }
    if (loading || runtime.value || !hasSchedules()) return;
    loading = true;
    try {
      const module = await load();
      if (!disposed && canRun.value && !pageActive.value && hasSchedules())
        attach(module.createBatchRuntime);
    } catch {
      if (!disposed && canRun.value && !runtime.value)
        message.error("跨页调度加载失败，请打开批量日常重试");
    } finally {
      loading = false;
    }
  }
  function sync(event) {
    if (event.key === preferenceKey || event.key === null) readPreference();
    if (
      event.key &&
      ![preferenceKey, "scheduledTasks", "batchSettings"].includes(event.key)
    )
      return;
    if (event.key !== "batchSettings") runtime.value?.schedules.refresh();
    if (event.key === "batchSettings" || !event.key)
      runtime.value?.loadBatchSettings();
    reconcile();
  }
  readPreference();
  win.addEventListener("storage", sync);
  win.addEventListener("batch-config-imported", sync);
  watch([canRun, pageActive, () => runtime.value?.batchBusy.value], reconcile, {
    immediate: true,
  });
  onScopeDispose(() => {
    disposed = true;
    win.removeEventListener("storage", sync);
    win.removeEventListener("batch-config-imported", sync);
    release();
  });
  return { attach, background, setBackground, runtime };
}
