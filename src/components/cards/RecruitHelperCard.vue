<template>
  <MyCard class="helper" :status-class="{ active: state.isRunning }">
    <template #icon>
      <img :src="iconPath" alt="招募图标" />
    </template>
    <template #title>
      <h3>招募助手</h3>
    </template>
    <template #badge>
      <span>{{ state.isRunning ? "运行中" : "已停止" }}</span>
    </template>
    <template #default>
      <div class="container">
        <div class="list">
          <div
            class="item"
            v-for="item in dataList"
            :key="item.type"
            :data-testid="`recruit-count-${item.itemId}`"
          >
            <img :src="item.img" :alt="item.type" />
            <div class="box-info">
              <div class="box-type">{{ item.type }}</div>
              <div class="box-count">数量：{{ item.count }}</div>
            </div>
          </div>
        </div>
        <div class="selects">
          <n-input-number
            v-model:value="number"
            :disabled="state.isRunning"
            :min="1"
            :precision="0"
            :show-button="false"
            placeholder="输入招募数量"
            data-testid="recruit-number-input"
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
        data-testid="recruit-start-button"
        @click="handleHelper"
      >
        {{ state.isRunning ? "运行中" : "开始招募" }}
      </a-button>
    </template>
  </MyCard>
</template>

<script setup>
import { useMessage } from "naive-ui";
import { computed, ref } from "vue";
import { useTokenStore } from "@/stores/tokenStore";
import {
  getErrorMessage,
  HELPER_BATCH_DELAY_MS,
  HELPER_COMMAND_TIMEOUT_MS,
  runInventoryVerifiedGameCommand,
} from "@/utils/helperTaskRunner";
import MyCard from "../Common/MyCard.vue";

const tokenStore = useTokenStore();
const message = useMessage();

const iconPath = computed(() => `${import.meta.env.BASE_URL}icons/zml.png`);

const roleInfo = computed(() => tokenStore.gameData?.roleInfo || null);

const dataList = computed(() => {
  const getImgPath = (path) =>
    import.meta.env.BASE_URL + path.replace(/^\//, "");
  return [
    {
      type: "招募令",
      itemId: 1001,
      img: getImgPath("/icons/zml.png"),
      count: roleInfo.value?.role?.items?.[1001]?.quantity || 0,
    },
  ];
});

/** 自定义招募数量（正整数，最多不超过当前招募令数量） */
const number = ref(10);
const ownedRecruitCount = computed(() => dataList.value[0]?.count || 0);

const state = ref({
  isRunning: false,
});

const handleHelper = async () => {
  if (state.value.isRunning) {
    return;
  }

  if (!tokenStore.selectedToken) {
    message.warning("请先选择Token");
    return;
  }

  const selectedNumber = Math.floor(Number(number.value));
  const ownedCount = ownedRecruitCount.value;

  if (!Number.isFinite(selectedNumber) || selectedNumber < 1) {
    message.warning("请输入大于 0 的整数数量");
    return;
  }
  if (roleInfo.value && selectedNumber > ownedCount) {
    message.warning(`库存不足：当前只有 ${ownedCount} 个，无法招募 ${selectedNumber} 次`);
    return;
  }

  const tokenId = tokenStore.selectedToken.id;
  state.value.isRunning = true;
  message.info("招募助手运行中");

  try {
    await runInventoryVerifiedGameCommand({
      tokenStore,
      tokenId,
      cmd: "hero_recruit",
      itemId: 1001,
      total: selectedNumber,
      timeout: HELPER_COMMAND_TIMEOUT_MS,
      delayMs: HELPER_BATCH_DELAY_MS,
      createParams: (amount) => ({ recruitType: 1, recruitNumber: amount }),
      queryInventory: () => tokenStore.sendGetRoleInfo(tokenId),
    });

    await tokenStore.sendMessage(tokenId, "role_getroleinfo");
    // 更新活动进度
    tokenStore.sendMessage(tokenId, "activity_get");
    message.success("招募完毕");
  } catch (error) {
    message.error(`招募失败：${getErrorMessage(error)}`);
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
    justify-content: space-around;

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
}
</style>
