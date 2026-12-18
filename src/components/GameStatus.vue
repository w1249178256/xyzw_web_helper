<template>
  <div
    class="game-status-container"
    :class="{
      'full-grid': activeSection === 'fightPvp',
      'full-page-mode': fullPageSections.includes(activeSection),
      'club-mode': activeSection === 'club',
    }"
  >
    <IdentityCard embedded />
    <n-tabs
      class="section-tabs"
      v-model:value="activeSection"
      type="line"
      animated
      size="small"
    >
      <n-tab-pane name="daily" tab="日常" />
      <n-tab-pane name="club" tab="俱乐部" />
      <n-tab-pane name="activity" tab="活动" />
      <n-tab-pane name="tools" tab="工具" />
      <n-tab-pane name="apexChallengeGroup" tab="逐鹿盐山" />
      <n-tab-pane name="campChallengeGroup" tab="营地挑战" />
      <n-tab-pane name="saltFieldGroup" tab="盐场" />
      <n-tab-pane name="peachGroup" tab="蟠桃园" />
      <n-tab-pane name="rankGroup" tab="排行榜" />
      <n-tab-pane name="fightPvp" tab="切磋" />
    </n-tabs>

    <!-- 阵容（仅日常） -->
    <TeamFormation v-show="activeSection === 'daily'" />

    <!-- 每日任务状态（仅日常） -->
    <DailyTaskStatus v-show="activeSection === 'daily'" />

    <!-- 咸将塔状态 -->
    <TowerStatus v-show="activeSection === 'daily' && isShowTowerStatus" />

    <!-- 怪异塔状态 -->
    <WeirdTowerStatus v-show="activeSection === 'daily'" />

    <!-- 盐罐机器人状态（提取组件） -->
    <BottleHelperCard v-show="activeSection === 'daily'" />

    <!-- 挂机状态（提取组件） -->
    <HangUpStatusCard v-show="activeSection === 'daily'" />

    <!-- 黑市比价 -->
    <ShopGoodsCard v-show="activeSection === 'daily'" class="shop-goods-span" />

    <!-- 工具和活动可能正在运行，切换分区时保留实例。 -->
    <KeepAlive :key="accountId">
      <ActivityCards v-if="activeSection === 'activity'" />
      <ToolCards v-else-if="activeSection === 'tools'" />
      <CampChallenge
        v-else-if="activeSection === 'campChallengeGroup'"
        class="camp-challenge-group"
      />
      <FightPvp v-else-if="activeSection === 'fightPvp'" />
    </KeepAlive>

    <!-- 这些面板在卸载时停止轮询。 -->
    <ClubInfo v-if="activeSection === 'club'" />
    <div
      class="apex-challenge-group"
      v-if="activeSection === 'apexChallengeGroup'"
    >
      <ApexChallenge />
    </div>
    <GameStatusPanels
      v-for="name in panelGroups"
      :key="name"
      :group="name"
      :active="activeSection === name"
      :account-id="accountId"
    />
  </div>
</template>

<script setup>
import { computed, defineAsyncComponent, ref } from "vue";
import BottleHelperCard from "./cards/BottleHelperCard.vue";
import HangUpStatusCard from "./cards/HangUpStatusCard.vue";
import ShopGoodsCard from "./cards/ShopGoodsCard.vue";
import IdentityCard from "./Common/IdentityCard.vue";
import DailyTaskStatus from "./Daily/DailyTaskStatus.vue";
import GameStatusPanels from "./GameStatus/GameStatusPanels.vue";
import TeamFormation from "./Team/TeamFormation.vue";
import TowerStatus from "./Tower/TowerStatus.vue";
import WeirdTowerStatus from "./Tower/WeirdTowerStatus.vue";

const props = defineProps({
  accountId: [String, Number],
  towerId: [Number, String],
});
const ActivityCards = defineAsyncComponent(
  () => import("./GameStatus/ActivityCards.vue"),
);
const ToolCards = defineAsyncComponent(
  () => import("./GameStatus/ToolCards.vue"),
);
const ClubInfo = defineAsyncComponent(() => import("./Club/ClubInfo.vue"));
const CampChallenge = defineAsyncComponent(
  () => import("./Club/CampChallenge.vue"),
);
const ApexChallenge = defineAsyncComponent(
  () => import("./Apex/ApexChallenge.vue"),
);
const FightPvp = defineAsyncComponent(() => import("./cards/FightPvp.vue"));

const activeSection = ref("daily");
const panelGroups = ["saltFieldGroup", "peachGroup", "rankGroup"];
const fullPageSections = [
  ...panelGroups,
  "campChallengeGroup",
  "apexChallengeGroup",
];
const isShowTowerStatus = computed(
  () => Math.floor((Number(props.towerId) || 0) / 10) + 1 <= 450,
);
</script>

<style scoped lang="scss">
.game-status-container {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
  gap: var(--spacing-lg);
  padding: var(--spacing-lg);

  // 商店商品表格列多，需要整行宽度
  .shop-goods-span {
    grid-column: 1 / -1;
  }

  @media (max-width: 900px) {
    .shop-goods-span {
      grid-column: auto;
    }
  }

  // 在大屏幕上限制最大列数以确保卡片有足够宽度
  @media (min-width: 1400px) {
    grid-template-columns: repeat(3, 1fr);
    max-width: 1400px;
    margin: 0 auto;
  }

  // 在中等屏幕上确保有足够空间
  @media (max-width: 1200px) {
    grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
  }

  // 在较小屏幕上使用单列布局
  @media (max-width: 900px) {
    grid-template-columns: 1fr;
    gap: var(--spacing-md);
  }

  @media (max-width: 768px) {
    grid-template-columns: minmax(0, 1fr);
    padding: var(--spacing-sm);
    gap: var(--spacing-md);
  }
}

.full-grid {
  grid-template-columns: repeat(1, 1fr);
}

.game-status-container.full-page-mode {
  max-width: 100% !important;
  grid-template-columns: 1fr;
  padding: var(--spacing-sm);

  @media (min-width: 1400px) {
    max-width: 100% !important;
  }
}

.game-status-container.club-mode {
  @media (min-width: 1400px) {
    grid-template-columns: repeat(2, 1fr);
    max-width: 100% !important;
  }
}

.section-tabs {
  margin: 0 var(--spacing-sm) var(--spacing-md) var(--spacing-sm);
  grid-column: 1 / -1;
  border-bottom: 1px solid var(--border-light);
  overflow: auto;
}

.section-tabs :deep(.n-tabs-pane-wrapper) {
  display: none;
}

@media (max-width: 768px) {
  .status-card {
    padding: var(--spacing-md);
  }
}
</style>
