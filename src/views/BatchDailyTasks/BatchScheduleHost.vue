<template><slot /></template>
<script setup>
import { useMessage } from "naive-ui";
import { computed, provide } from "vue";
import { useRoute } from "vue-router";
import { useTokenStore } from "@/stores/tokenStore";
import { batchHostKey, createBatchHost } from "./batchHost.js";
const route = useRoute();
provide(
  batchHostKey,
  createBatchHost({
    tokenStore: useTokenStore(),
    message: useMessage(),
    pageActive: computed(() => route.name === "BatchDailyTasks"),
    ready: computed(() => Boolean(route.name)),
    load: () => import("./createBatchRuntime.js"),
  }),
);
</script>
