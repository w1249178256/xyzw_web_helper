<template>
  <MyCard :status-class="{ active: !!snapshot }">
    <template #icon
      ><NIcon><StorefrontOutline /></NIcon
    ></template>
    <template #title>
      <h3>黑市比价</h3>
      <p>{{ account?.name || "请先选择账号" }}</p>
    </template>
    <template #badge>{{
      snapshot ? `${matches} 件符合目标价` : "未读取"
    }}</template>
    <div class="market-actions">
      <NButton
        size="small"
        :loading="loading"
        :disabled="!account"
        @click="readGoods"
        >读取当前商品</NButton
      >
      <NButton
        size="small"
        :disabled="!account"
        @click="expanded = !expanded"
        >{{ expanded ? "收起" : "编辑目标价" }}</NButton
      >
    </div>
    <p class="note">
      按折扣估算金砖价格，以游戏内标价为准。仅供比价，不会购买或刷新商店。
    </p>
    <div v-if="expanded && account" class="goods-grid">
      <label
        v-for="row in rows"
        :key="row.id"
        class="quote"
        :class="{ match: row.matches }"
      >
        <span
          >{{ row.name
          }}<small>{{
            row.sold
              ? "已购"
              : row.price === null
                ? "暂无报价"
                : `约 ${row.price} 金砖`
          }}</small></span
        >
        <NInputNumber
          v-model:value="targets[row.id]"
          size="small"
          :show-button="false"
          :min="1"
          :precision="0"
          placeholder="目标价"
          :aria-label="`${row.name}目标价`"
          clearable
        />
      </label>
    </div>
    <template #action>
      <NButton
        v-if="expanded && account"
        size="small"
        type="primary"
        @click="save"
        >保存当前账号的目标价</NButton
      >
    </template>
  </MyCard>
</template>
<script setup>
import { StorefrontOutline } from "@vicons/ionicons5";
import { NButton, NIcon, NInputNumber, useMessage } from "naive-ui";
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { useTokenStore } from "@/stores/tokenStore";
import { loadShopPlan, quoteGoods, saveShopPlan } from "@/utils/shopPlan";
import MyCard from "../Common/MyCard.vue";
const store = useTokenStore();
const message = useMessage();
const account = computed(() => store.selectedToken);
const targets = ref({});
const expanded = ref(false);
const snapshot = ref(null);
const loading = ref(false);
const rows = computed(() =>
  quoteGoods(snapshot.value ?? { goodsList: {} }, targets.value),
);
const matches = computed(() => rows.value.filter((row) => row.matches).length);
let generation = 0;
watch(
  () => account.value?.id,
  (id) => {
    generation++;
    targets.value = loadShopPlan(id);
    snapshot.value = null;
    loading.value = false;
    expanded.value = false;
  },
  { immediate: true, flush: "sync" },
);
onBeforeUnmount(() => {
  generation++;
});
function save() {
  try {
    targets.value = saveShopPlan(account.value?.id, targets.value);
    message.success("目标价已保存");
  } catch {
    message.error("保存失败，请检查本地存储空间");
  }
}
async function readGoods() {
  const id = account.value?.id;
  if (!id || loading.value) return;
  const connection = store.wsConnections[id];
  snapshot.value = null;
  if (!connection?.authenticated) {
    message.warning("请先完成登录");
    return;
  }
  const current = ++generation;
  loading.value = true;
  try {
    const result = await store.sendMessageWithPromise(
      id,
      "store_goodslist",
      { storeId: 1 },
      15000,
    );
    if (current !== generation) return;
    if (connection !== store.wsConnections[id] || !connection.authenticated)
      throw new Error("连接已变更，请重新读取");
    if (!quoteGoods(result, targets.value).some((row) => row.price !== null))
      throw new Error("未识别到商品价格");
    snapshot.value = result;
    expanded.value = true;
  } catch (error) {
    if (current === generation) message.error(error.message || "读取商品失败");
  } finally {
    if (current === generation) loading.value = false;
  }
}
</script>
<style scoped>
.market-actions {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}
.note,
small {
  display: block;
  color: var(--text-secondary);
  font-size: 12px;
  line-height: 1.6;
}
.goods-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 205px), 1fr));
  gap: 8px;
}
.quote {
  display: grid;
  grid-template-columns: 1fr 92px;
  align-items: center;
  padding: 8px;
  gap: 6px;
  background: var(--bg-secondary);
  border-radius: 8px;
  font-size: 13px;
}
.match {
  box-shadow: inset 0 0 0 1px #18a058;
}
.match small {
  color: #18a058;
}
</style>
