<template>
  <n-config-provider
    :theme="isDark ? darkTheme : null"
    :theme-overrides="themeOverrides"
    :locale="zhCN"
    :date-locale="dateZhCN"
  >
    <n-message-provider>
      <n-loading-bar-provider>
        <n-notification-provider>
          <n-dialog-provider>
            <router-view />
          </n-dialog-provider>
        </n-notification-provider>
      </n-loading-bar-provider>
    </n-message-provider>
  </n-config-provider>
</template>

<script setup>
import { darkTheme, dateZhCN, zhCN } from "naive-ui";
import { onUnmounted, shallowRef, watch } from "vue";
import { installTheme, useTheme } from "@/composables/useTheme";
const { isDark } = useTheme();
onUnmounted(installTheme());

// Naive UI derives shades in JavaScript and needs resolved colors.
const themeOverrides = shallowRef();
watch(
  isDark,
  () => {
    const palette = getComputedStyle(document.documentElement);
    const primary = palette.getPropertyValue("--primary-color").trim();
    const hover = palette.getPropertyValue("--primary-color-hover").trim();
    themeOverrides.value = {
      common: {
        primaryColor: primary,
        primaryColorHover: hover,
        primaryColorPressed: hover,
        primaryColorSuppl: primary,
      },
    };
  },
  { immediate: true },
);
</script>
