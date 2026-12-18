import { computed, readonly, ref, watch } from "vue";
import { listenForThemeChanges } from "../utils/themeListener.js";
const preference = ref("auto");
const systemDark = ref(false);
const isDark = computed(() =>
  preference.value === "auto" ? systemDark.value : preference.value === "dark",
);
const normalize = (value) =>
  ["dark", "light"].includes(value) ? value : "auto";
function setTheme(value) {
  preference.value = normalize(value);
  localStorage.setItem("theme", preference.value);
}
// Only the root provider owns these listeners. Reading the preference never writes it back.
export function installTheme(win = window) {
  const media = win.matchMedia?.("(prefers-color-scheme: dark)");
  const { body, documentElement } = win.document;
  preference.value = normalize(win.localStorage.getItem("theme"));
  systemDark.value = Boolean(media?.matches);
  const removeMedia =
    media &&
    listenForThemeChanges(media, (event) => {
      systemDark.value = event.matches;
    });
  const onStorage = (event) => {
    if (event.key === "theme" || event.key === null)
      preference.value = normalize(event.newValue);
  };
  win.addEventListener("storage", onStorage);
  const stop = watch(
    isDark,
    (dark) => {
      for (const el of [documentElement, body]) {
        el.classList.toggle("dark", dark);
        if (dark) el.setAttribute("data-theme", "dark");
        else el.removeAttribute("data-theme");
      }
      if (dark) body.setAttribute("arco-theme", "dark");
      else body.removeAttribute("arco-theme");
    },
    { immediate: true, flush: "sync" },
  );
  return () => {
    stop();
    removeMedia?.();
    win.removeEventListener("storage", onStorage);
  };
}
export function useTheme() {
  return {
    isDark,
    preference: readonly(preference),
    setTheme,
    toggleTheme: () => setTheme(isDark.value ? "light" : "dark"),
  };
}
