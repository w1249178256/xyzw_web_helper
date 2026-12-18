<template>
  <n-button
    circle
    quaternary
    :title="label"
    :aria-label="label"
    class="theme-toggle"
    @click="toggleTheme"
  >
    <template #icon>
      <n-icon v-if="isDark">
        <Sunny />
      </n-icon>
      <n-icon v-else>
        <Moon />
      </n-icon>
    </template>
  </n-button>
</template>

<script setup>
import { Moon, Sunny } from "@vicons/ionicons5";
import { computed } from "vue";
import { useTheme } from "@/composables/useTheme";

const { isDark, toggleTheme } = useTheme();
const label = computed(() =>
  isDark.value ? "切换到浅色模式" : "切换到深色模式",
);
</script>

<style scoped lang="scss">
.theme-toggle {
  width: 38px;
  height: 38px;
  color: var(--text-secondary);
}
</style>
