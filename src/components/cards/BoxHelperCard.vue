<template>
  <MyCard class="bottle-helper" :status-class="{ active: state.isRunning }">
    <template #icon>
      <img :src="iconPath" alt="宝箱图标" />
    </template>
    <template #title>
      <h3>宝箱助手</h3>
    </template>
    <template #badge>
      <span>{{ state.isRunning ? "运行中" : "已停止" }}</span>
    </template>
    <template #default>
      <div class="total-points">
        <span class="label">宝箱总积分：</span>
        <span class="value">{{ totalPoints }}</span>
      </div>
      <div class="container">
        <div class="list">
          <div
            class="item"
            v-for="item in boxDataList"
            :key="item.type"
            :data-testid="`box-count-${item.itemId}`"
          >
            <img :src="item.img" :alt="item.type" />
            <div class="box-info">
              <div class="box-type">{{ item.type }}</div>
              <div class="box-count">数量：{{ item.count }}</div>
            </div>
          </div>
        </div>
        <div class="selects">
          <n-select
            v-model:value="type"
            :options="typeOptions"
            :disabled="state.isRunning"
            data-testid="box-type-select"
          />
          <n-input-number
            v-model:value="number"
            :disabled="state.isRunning"
            :min="1"
            :precision="0"
            :show-button="false"
            placeholder="输入开启数量"
            data-testid="box-number-input"
          />
        </div>
      </div>
    </template>
    <template #action>
      <a-button
        type="primary"
        :disabled="state.isRunning"
        secondary
        size="small"
        block
        data-testid="box-open-button"
        @click="handleBoxHelper"
      >
        {{ state.isRunning ? "运行中" : "开启宝箱" }}
      </a-button>
      <a-button
        type="primary"
        size="small"
        :disabled="state.isRunning"
        data-testid="box-claim-points-button"
        @click="batchclaimboxpointreward"
      >
        {{ claimBoxPointButtonText }}
      </a-button>
    </template>
  </MyCard>
</template>

<script setup>
import { useMessage } from "naive-ui";
import { computed, ref } from "vue";
import { useTokenStore } from "@/stores/tokenStore";
import {
  getClaimableBoxPoints,
  getErrorMessage,
  HELPER_BATCH_DELAY_MS,
  HELPER_COMMAND_TIMEOUT_MS,
  runInventoryVerifiedGameCommand,
} from "@/utils/helperTaskRunner";
import MyCard from "../Common/MyCard.vue";

const tokenStore = useTokenStore();
const message = useMessage();

const iconPath = computed(() => `${import.meta.env.BASE_URL}box/zsbx.png`);

const roleInfo = computed(() => tokenStore.gameData?.roleInfo || null);

const boxDataList = computed(() => {
  const getImgPath = (path) =>
    import.meta.env.BASE_URL + path.replace(/^\//, "");
  return [
    {
      type: "木质宝箱",
      itemId: 2001,
      img: getImgPath("/box/mzbx.png"),
      count: roleInfo.value?.role?.items?.[2001]?.quantity || 0,
    },
    {
      type: "青铜宝箱",
      itemId: 2002,
      img: getImgPath("/box/qtbx.png"),
      count: roleInfo.value?.role?.items?.[2002]?.quantity || 0,
    },
    {
      type: "黄金宝箱",
      itemId: 2003,
      img: getImgPath("/box/hjbx.png"),
      count: roleInfo.value?.role?.items?.[2003]?.quantity || 0,
    },
    {
      type: "铂金宝箱",
      itemId: 2004,
      img: getImgPath("/box/bjbx.png"),
      count: roleInfo.value?.role?.items?.[2004]?.quantity || 0,
    },
  ];
});

const totalPoints = computed(() => {
  const wooden = roleInfo.value?.role?.items?.[2001]?.quantity || 0;
  const bronze = roleInfo.value?.role?.items?.[2002]?.quantity || 0;
  const gold = roleInfo.value?.role?.items?.[2003]?.quantity || 0;
  const platinum = roleInfo.value?.role?.items?.[2004]?.quantity || 0;

  return wooden * 1 + bronze * 10 + gold * 20 + platinum * 50;
});

const claimableBoxPoints = computed(() =>
  getClaimableBoxPoints(roleInfo.value),
);
const claimBoxPointButtonText = computed(() =>
  claimableBoxPoints.value > 1000
    ? `领取${claimableBoxPoints.value}宝箱积分`
    : "领取宝箱积分",
);

const type = ref(2001);
const typeOptions = [
  { label: "木质宝箱", value: 2001 },
  { label: "青铜宝箱", value: 2002 },
  { label: "黄金宝箱", value: 2003 },
  { label: "铂金宝箱", value: 2004 },
];

/** 自定义开启数量（正整数，最多不超过当前所选宝箱的拥有数量） */
const number = ref(10);
const selectedBoxCount = computed(
  () => boxDataList.value.find((item) => item.itemId === type.value)?.count || 0,
);

const state = ref({
  isRunning: false,
});

const batchclaimboxpointreward = async () => {
  if (!tokenStore.selectedToken) {
    message.warning("请先选择Token");
    return;
  }
  const tokenId = tokenStore.selectedToken.id;
  await tokenStore.sendMessage(tokenId, "item_batchclaimboxpointreward");
  await new Promise((r) => setTimeout(r, 500));
  await tokenStore.sendMessage(tokenId, "role_getroleinfo");
  message.success("宝箱积分领取完毕");
};

const handleBoxHelper = async () => {
  if (state.value.isRunning) {
    return;
  }

  if (!tokenStore.selectedToken) {
    message.warning("请先选择Token");
    return;
  }

  const selectedType = type.value;
  const selectedNumber = Math.floor(Number(number.value));
  const ownedCount = selectedBoxCount.value;

  if (!Number.isFinite(selectedNumber) || selectedNumber < 1) {
    message.warning("请输入大于 0 的整数数量");
    return;
  }
  if (roleInfo.value && selectedNumber > ownedCount) {
    message.warning(`库存不足：当前只有 ${ownedCount} 个，无法开启 ${selectedNumber} 个`);
    return;
  }

  const tokenId = tokenStore.selectedToken.id;
  state.value.isRunning = true;
  message.info("宝箱开启中");

  try {
    await runInventoryVerifiedGameCommand({
      tokenStore,
      tokenId,
      cmd: "item_openbox",
      itemId: selectedType,
      total: selectedNumber,
      timeout: HELPER_COMMAND_TIMEOUT_MS,
      delayMs: HELPER_BATCH_DELAY_MS,
      createParams: (amount) => ({ itemId: selectedType, number: amount }),
      queryInventory: () => tokenStore.sendGetRoleInfo(tokenId),
    });

    await tokenStore.sendMessage(tokenId, "role_getroleinfo");
    // 更新活动进度
    tokenStore.sendMessage(tokenId, "activity_get");
    message.success("宝箱开启完毕");
  } catch (error) {
    message.error(`宝箱开启失败：${getErrorMessage(error)}`);
  } finally {
    state.value.isRunning = false;
  }
};
</script>

<style scoped lang="scss">
.container {
  padding: 10px 0;
  display: flex;
  flex-direction: column;

  .list {
    display: flex;
    align-items: center;
    justify-content: space-between;

    .item {
      display: flex;
      flex-direction: column;
      align-items: center;

      > img {
        width: 40px;
        height: 40px;
      }

      .box-info {
        display: flex;
        flex-direction: column;
        align-items: center;

        .box-type {
          font-weight: bold;
          margin-top: 4px;
        }

        .box-count {
          margin-top: 2px;
          color: #666;
        }
      }
    }
  }

  .selects {
    display: flex;
    align-items: center;
    gap: 12px;
    margin-top: 12px;

    > * {
      flex: 1;
      min-width: 0;
    }
  }

  .total-points {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 2px;
    padding: 2px;
    background: var(--bg-tertiary);
    border-radius: var(--border-radius-medium);

    .label {
      color: var(--text-secondary);
      font-size: var(--font-size-sm);
    }

    .value {
      color: var(--text-primary);
      font-size: var(--font-size-md);
      font-weight: var(--font-weight-semibold);
    }
  }
}
</style>
