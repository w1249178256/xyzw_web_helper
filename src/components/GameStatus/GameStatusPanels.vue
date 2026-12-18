<template>
  <div v-show="active" :class="section.className">
    <div class="sub-nav" v-if="active">
      <n-tabs type="segment" animated v-model:value="selected" size="small">
        <n-tab-pane
          v-for="tab in section.tabs"
          :key="tab.name"
          :name="tab.name"
          :tab="tab.label"
        />
      </n-tabs>
    </div>
    <div class="style-switch-bar" v-if="active && panel.alternate">
      <n-radio-group v-model:value="style" size="small">
        <n-radio-button value="style1">样式一</n-radio-button>
        <n-radio-button value="style2">样式二</n-radio-button>
      </n-radio-group>
    </div>
    <div
      class="warrank-full-container"
      :class="{ 'style2-container': alternate }"
    >
      <!-- 地图和战况共享实时连接，离开时必须走各自的卸载逻辑。 -->
      <component v-if="active && panel.live" :is="panel.component" />
      <KeepAlive :key="accountId">
        <component
          v-if="active && !panel.live"
          :key="alternate ? `${panel.name}-style2` : panel.name"
          :is="alternate ? panel.alternate : panel.component"
        />
      </KeepAlive>
    </div>
  </div>
</template>

<script setup>
import { computed, defineAsyncComponent, ref, watch } from "vue";

const props = defineProps({
  group: { type: String, required: true },
  active: Boolean,
  accountId: [String, Number],
});

function createSection(group) {
  if (group === "saltFieldGroup")
    return {
      className: "salt-field-group",
      styleKey: "club_warrank_style",
      tabs: [
        {
          name: "warrank",
          label: "盐场",
          component: defineAsyncComponent(
            () => import("../Club/ClubWarrank.vue"),
          ),
          alternate: defineAsyncComponent(
            () => import("../Club/ClubWarrankV2.vue"),
          ),
        },
        {
          name: "weekBattle",
          label: "本周盐场战绩",
          component: defineAsyncComponent(
            () => import("../Club/ClubBattleRecords.vue"),
          ),
        },
        {
          name: "monthBattle",
          label: "本月盐场战绩",
          component: defineAsyncComponent(
            () => import("../Club/ClubMonthBattleRecords.vue"),
          ),
        },
        {
          name: "legionWarMap",
          label: "盐场地图",
          live: true,
          component: defineAsyncComponent(
            () => import("../Club/LegionWarMap.vue"),
          ),
        },
        {
          name: "legionWarStatistics",
          label: "盐场战况",
          live: true,
          component: defineAsyncComponent(
            () => import("../Club/LegionWarStatistics.vue"),
          ),
        },
      ],
    };
  if (group === "peachGroup")
    return {
      className: "peach-group",
      styleKey: "peach_info_style",
      tabs: [
        {
          name: "peach",
          label: "蟠桃园信息",
          component: defineAsyncComponent(
            () => import("../Club/PeachInfo.vue"),
          ),
          alternate: defineAsyncComponent(
            () => import("../Club/PeachInfoV2.vue"),
          ),
        },
        {
          name: "peachBattle",
          label: "蟠桃园战绩",
          component: defineAsyncComponent(
            () => import("../Club/PeachBattleRecords.vue"),
          ),
        },
      ],
    };
  return {
    className: "rank-group",
    tabs: [
      {
        name: "serverrank",
        label: "区服榜",
        component: defineAsyncComponent(
          () => import("../cards/ServerRankListPageCard.vue"),
        ),
      },
      {
        name: "toprank",
        label: "巅峰榜",
        component: defineAsyncComponent(
          () => import("../cards/TopRankListPageCard.vue"),
        ),
      },
      {
        name: "topclubrank",
        label: "俱乐部榜",
        component: defineAsyncComponent(
          () => import("../cards/TopClubListPageCard.vue"),
        ),
      },
      {
        name: "goldclubrank",
        label: "黄金积分榜",
        component: defineAsyncComponent(
          () => import("../cards/GoldRankListPageCard.vue"),
        ),
      },
      {
        name: "greatRouteRank",
        label: "伟大航路积分榜",
        component: defineAsyncComponent(
          () => import("../Club/GreatRouteRankListPageCard.vue"),
        ),
      },
    ],
  };
}

const section = createSection(props.group);
const selected = ref(section.tabs[0].name);
const panel = computed(() =>
  section.tabs.find((tab) => tab.name === selected.value),
);
const style = ref(
  section.styleKey && localStorage.getItem(section.styleKey) === "style2"
    ? "style2"
    : "style1",
);
const alternate = computed(() =>
  Boolean(panel.value.alternate && style.value === "style2"),
);
watch(style, (value) => {
  if (section.styleKey) localStorage.setItem(section.styleKey, value);
});
</script>
<style scoped lang="scss">
.sub-nav,
.style-switch-bar {
  padding: 8px;
  background: var(--n-color);
  display: flex;
  justify-content: center;
}
.style-switch-bar {
  padding-top: 0;
}
.warrank-full-container {
  grid-column: 1 / -1;
  width: 100%;
  height: calc(100vh - 200px);
  min-height: 600px;
  overflow: hidden;

  @media (max-width: 768px) {
    height: calc(100vh - 180px);
    min-height: 500px;
  }
}

/* 样式二（移植版）容器尺寸，不影响样式一 */
.warrank-full-container.style2-container {
  position: relative;
  z-index: 1;
  height: calc(100vh - 180px);
  min-height: 700px;

  @media (max-width: 768px) {
    height: calc(100vh - 180px);
    min-height: 500px;
  }
}

.salt-field-group,
.peach-group,
.rank-group {
  grid-column: 1 / -1;
  width: 100%;
  display: flex;
  flex-direction: column;
}
</style>
