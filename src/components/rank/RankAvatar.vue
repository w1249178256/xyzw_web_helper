<template>
  <img
    v-if="src && src !== failedSrc"
    :src="src"
    :alt="name"
    :class="`${kind}-avatar`"
    @error="failedSrc = src"
  />
  <div v-else :class="`${kind}-avatar-placeholder`">
    {{ name?.charAt(0) || "?" }}
  </div>
</template>

<script setup>
import { ref } from "vue";

defineProps({
  src: { type: String, default: "" },
  name: { type: String, default: "" },
  kind: { type: String, default: "member" },
});
const failedSrc = ref("");
</script>
