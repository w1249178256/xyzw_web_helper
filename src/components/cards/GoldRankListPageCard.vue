<template>
  <div class="club-warrank-container">
    <div class="club-warrank-card">
      <!-- 头部信息区 -->
      <div class="header-section">
        <div class="header-left">
          <img
            src="/icons/legionCup.png"
            alt="俱乐部图标"
            class="header-icon"
          />
          <div class="header-title">
            <h2>黄金积分俱乐部总览</h2>
          </div>
        </div>

        <!-- 数据统计区 -->
        <div
          class="stats-section"
          v-if="battleRecords1 && battleRecords1.legionRankList"
        >
          <div class="stat-item">
            <span class="stat-label">查询日期:</span>
            <n-tag type="info">{{ formatTimestamp1(inputDate1) }}</n-tag>
          </div>
        </div>
      </div>

      <!-- 功能操作区 -->
      <div class="function-section">
        <div class="function-left">
          <div class="export-options">
            <NCheckboxGroup
              v-model:value="exportmethod"
              name="group-exportmethod"
              size="small"
            >
              <NCheckbox value="1">表格导出</NCheckbox>
              <NCheckbox value="2" :disabled="loading1 || !battleRecords1"
                >图片导出</NCheckbox
              >
            </NCheckboxGroup>
            <div
              v-if="exportmethod.includes('1')"
              class="batch-size-input"
              style="
                display: flex;
                align-items: center;
                gap: 4px;
                margin-left: 8px;
              "
            >
              <span style="font-size: 12px">每分钟查询:</span>
              <NInputNumber
                v-model:value="exportBatchSize"
                size="small"
                :min="10"
                :max="200"
                :step="10"
                style="width: 150px"
              />
            </div>
          </div>
        </div>

        <div class="function-right">
          <n-radio-group
            v-model:value="selectedGroup"
            name="group-radiogroup"
            size="small"
            class="radio-group"
          >
            <n-radio-button value="gold1">1-100</n-radio-button>
            <n-radio-button value="gold2">101-200</n-radio-button>
            <n-radio-button value="gold3">201-300</n-radio-button>
            <n-radio-button value="gold4">301-400</n-radio-button>
            <n-radio-button value="gold5">401-500</n-radio-button>
          </n-radio-group>
          <n-button
            size="small"
            :disabled="loading1"
            @click="handleRefresh1"
            class="action-btn refresh-btn"
          >
            <template #icon>
              <n-icon>
                <Refresh />
              </n-icon> </template
            >查询</n-button
          >
          <n-button
            type="primary"
            size="small"
            :disabled="
              loading1 ||
              (!exportmethod.includes('1') &&
                (!exportmethod.includes('2') ||
                  !battleRecords1?.legionRankList?.length))
            "
            :loading="rankTable?.exporting"
            @click="handleExport1"
            class="action-btn export-btn"
          >
            <template #icon>
              <n-icon>
                <Copy />
              </n-icon> </template
            >导出</n-button
          >
        </div>
      </div>

      <ClubRankTable
        ref="rankTable"
        :loading="loading1"
        :members="battleRecords1?.legionRankList"
        :gold-start-rank="loadedStartRank"
        @select="handleHeroClick"
      />
    </div>

    <!-- 玩家信息模态框 -->
    <NModal
      v-model:show="showPlayerInfoModal"
      preset="card"
      title="对手信息"
      :style="{ width: '800px' }"
      :bordered="false"
      :segmented="{ content: 'soft', footer: 'soft' }"
      :show-close="false"
    >
      <template #header-extra>
        <span v-if="playerInfo" class="player-id">ID: {{ playerInfo.id }}</span>
      </template>

      <div v-if="playerInfo" class="player-info-content">
        <div class="player-info-main">
          <NAvatar
            round
            :size="60"
            :src="playerInfo.headImg"
            class="player-avatar"
          />
          <div class="player-info-detail">
            <h3>
              {{ playerInfo.name }}
              <n-tag
                v-if="playerInfo.legacy > 0"
                :style="{
                  color: '#fff',
                  backgroundColor: legacycolor[playerInfo.legacy]?.value,
                }"
                size="small"
                style="margin-left: 8px"
              >
                {{ legacycolor[playerInfo.legacy]?.name || "未知" }}
              </n-tag>
            </h3>
            <p>
              区服: {{ playerInfo.serverName || "未知" }} | 战力:
              {{ formatPower(playerInfo.power) }}
            </p>
            <p>俱乐部: {{ playerInfo.legionName || "无" }}</p>
            <p>
              总红数: {{ playerInfo.totalRedCount || 0 }} | 总开孔数:
              {{ playerInfo.totalHoleCount || 0 }} | 四圣数:
              {{ playerInfo.holyBeast || 0 }}
            </p>
          </div>
        </div>

        <div class="action-section">
          <div style="display: flex; align-items: center; gap: 8px; flex: 1">
            <div class="fight-count-container">
              <label for="fightCount" class="fight-count-label"
                >切磋次数:</label
              >
              <n-input
                id="fightCount"
                v-model:value="fightCount"
                type="number"
                placeholder="请输入切磋次数"
                min="1"
                max="100"
                :step="1"
                class="fight-count-input"
                size="small"
                @input="validateFightCount"
              />
              <div class="fight-count-hint">范围: 1-100</div>
            </div>
            <n-button
              type="tertiary"
              @click="showPlayerInfoModal = false"
              size="small"
              style="margin-right: 8px"
            >
              关闭
            </n-button>
          </div>
          <n-button
            type="primary"
            @click="handleDuel"
            :disabled="!isFightCountValid"
          >
            切磋
          </n-button>
        </div>

        <!-- 切磋进度和结果 -->
        <div v-if="fightProgress.visible" class="fight-progress">
          <div class="progress-info">
            <div class="progress-title">切磋进行中</div>
            <div class="progress-stats">
              <span>总次数: {{ fightProgress.totalCount }}</span>
              <span>已完成: {{ fightProgress.completedCount }}</span>
              <span>剩余: {{ fightProgress.remainingCount }}</span>
              <span>胜: {{ fightProgress.winCount }}</span>
              <span>负: {{ fightProgress.lossCount }}</span>
            </div>
          </div>
          <n-progress
            type="line"
            :percentage="fightProgress.percentage"
            :show-indicator="false"
            :stroke-width="8"
            status="processing"
          />
        </div>

        <!-- 最终结果统计 -->
        <div v-if="fightResult.visible" class="fight-result">
          <!-- 结果标题和统计信息 -->
          <div class="result-header">
            <h4 class="result-title">切磋结果</h4>
            <div class="result-summary">
              <div class="summary-item">
                <span class="summary-label">总次数：</span>
                <span class="summary-value">{{ fightResult.totalCount }}</span>
              </div>
              <div class="summary-item">
                <span class="summary-label">胜：</span>
                <span class="summary-value win">{{
                  fightResult.winCount
                }}</span>
              </div>
              <div class="summary-item">
                <span class="summary-label">负：</span>
                <span class="summary-value loss">{{
                  fightResult.lossCount
                }}</span>
              </div>
              <div class="summary-item">
                <span class="summary-label">胜率：</span>
                <span class="summary-value"
                  >{{
                    (
                      (fightResult.winCount / fightResult.totalCount) *
                      100
                    ).toFixed(2)
                  }}%</span
                >
              </div>
              <div class="summary-item">
                <span class="summary-label">我方掉将率：</span>
                <span class="summary-value"
                  >{{
                    (
                      (dieStats.ourDieHeroGameCount / fightResult.totalCount) *
                      100
                    ).toFixed(2)
                  }}%</span
                >
              </div>
              <div class="summary-item">
                <span class="summary-label">敌方掉将率：</span>
                <span class="summary-value"
                  >{{
                    (
                      (dieStats.enemyDieHeroGameCount /
                        fightResult.totalCount) *
                      100
                    ).toFixed(2)
                  }}%</span
                >
              </div>
            </div>
          </div>

          <!-- 战斗结果列表 -->
          <div class="result-list">
            <div
              v-for="(battle, battleIndex) in fightResult.resultCount"
              :key="battleIndex"
              class="battle-result-item"
              :class="[battle.isWin ? 'win' : 'loss']"
            >
              <div class="battle-header">
                <span class="battle-index">第 {{ battleIndex + 1 }} 场</span>
                <n-tag :type="battle.isWin ? 'success' : 'error'" size="small">
                  {{ battle.isWin ? "胜利" : "失败" }}
                </n-tag>
              </div>

              <div class="battle-details">
                <div class="battle-side left-side">
                  <NAvatar
                    round
                    :size="32"
                    :src="battle.leftheadImg"
                    class="side-avatar"
                  />
                  <div class="side-info">
                    <span class="side-name">{{
                      battle.leftName || "未知"
                    }}</span>
                    <span class="side-power">战力: {{ battle.leftpower }}</span>
                    <span class="side-die"
                      >掉将: {{ battle.leftDieHero }} 个</span
                    >
                  </div>
                </div>

                <div class="battle-vs">VS</div>

                <div class="battle-side right-side">
                  <NAvatar
                    round
                    :size="32"
                    :src="battle.rightheadImg"
                    class="side-avatar"
                  />
                  <div class="side-info">
                    <span class="side-name">{{
                      battle.rightName || "未知"
                    }}</span>
                    <span class="side-power"
                      >战力: {{ battle.rightpower }}</span
                    >
                    <span class="side-die"
                      >掉将: {{ battle.rightDieHero }} 个</span
                    >
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div class="result-actions">
            <n-button type="primary" @click="resetFightResult"
              >重新切磋</n-button
            >
            <n-button @click="fightResult.visible = false">关闭结果</n-button>
          </div>
        </div>

        <div class="player-heroes">
          <h4>武将阵容</h4>
          <!-- 添加调试信息 -->
          <div
            v-if="playerInfo.heroList"
            class="debug-info"
            style="font-size: 12px; color: #999; margin-bottom: 10px"
          >
            武将数量: {{ playerInfo.heroList.length }}
          </div>
          <div
            class="hero-list"
            v-if="playerInfo.heroList && playerInfo.heroList.length > 0"
          >
            <div
              v-for="(hero, heroIndex) in playerInfo.heroList"
              :key="hero.heroId || heroIndex"
              class="hero-item"
              @click="selectedHero = hero"
            >
              <NAvatar
                round
                :size="40"
                :src="hero.heroAvate"
                style="cursor: pointer"
              />
              <div class="hero-info">
                <span class="hero-name">{{ hero.heroName }}</span>
                <div class="hero-stats">
                  <span>战力: {{ formatPower(hero.power || 0) }}</span>
                  <span>星级: {{ hero.star || 0 }}</span>
                  <span>红数: {{ hero.red || 0 }}</span>
                  <span>开孔: {{ hero.hole || 0 }}</span>
                  <span :class="hero.HolyBeast ? 'opened' : 'closed'">
                    {{ hero.HolyBeast ? "已开四圣" : "未开四圣" }}
                  </span>
                  <span v-if="hero.HolyBeast"
                    >四圣等级: {{ hero.HBlevel || 0 }}</span
                  >
                </div>
              </div>
            </div>
          </div>
          <div v-else class="empty-heroes">
            <p>未查询到武将信息</p>
            <!-- 添加调试信息 -->
            <div
              v-if="playerInfo.heroList"
              style="font-size: 12px; color: #999; margin-top: 10px"
            >
              武将列表为空
            </div>
            <div v-else style="font-size: 12px; color: #999; margin-top: 10px">
              武将列表未定义
            </div>
          </div>
        </div>
      </div>
    </NModal>

    <RankHeroModal v-model="selectedHero" />
  </div>
</template>

<script setup>
import { Copy, Refresh } from "@vicons/ionicons5";

import {
  NAvatar,
  NCheckbox,
  NCheckboxGroup,
  NInputNumber,
  NModal,
  useMessage,
} from "naive-ui";
import { reactive, ref } from "vue";
import ClubRankTable from "@/components/rank/ClubRankTable.vue";
import RankHeroModal from "@/components/rank/RankHeroModal.vue";
import { getHeroInfo } from "@/components/rank/rankHeroView.js";
import { formatPower, goldExportRows } from "@/components/rank/rankListView.js";
import { useTokenStore } from "@/stores/tokenStore";
import { formatTimestamp1, getLastSaturday } from "@/utils/clubBattleUtils";
import { allianceincludes } from "@/utils/clubWarrankUtils";
import { isSameGameValue } from "@/utils/gameValue.js";
import { formatWarrankRecordsForExport } from "@/utils/goldWarrankUtils";
import { HeroFillInfo, legacycolor } from "@/utils/HeroList";

defineProps({
  visible: {
    type: Boolean,
    default: false,
  },
  inline: {
    type: Boolean,
    default: false,
  },
});

const exportmethod = ref([]);
const exportBatchSize = ref(60);
const rankTable = ref(null);
const message = useMessage();
const tokenStore = useTokenStore();

const loading1 = ref(false);
const battleRecords1 = ref(null);
const selectedGroup = ref("gold1");
const loadedStartRank = ref(1);

const inputDate1 = ref(getLastSaturday());

// 新增查询对手相关状态
const queryLoading = ref(false);
const queryTargetId = ref("");
// 玩家信息模态框状态
const showPlayerInfoModal = ref(false);
const playerInfo = ref(null);

// 新增切磋次数相关状态
const fightCount = ref(1);
const isFightCountValid = ref(true);

// 切磋进度状态
const fightProgress = reactive({
  visible: false,
  totalCount: 0,
  completedCount: 0,
  remainingCount: 0,
  winCount: 0,
  lossCount: 0,
  percentage: 0,
});

// 最终结果状态
const fightResult = reactive({
  visible: false,
  totalCount: 0,
  winCount: 0,
  lossCount: 0,
  winRate: 0,
  ourDieRate: 0,
  enemyDieRate: 0,
  resultCount: [], // 存储每场战斗的详细结果
});

// 切磋历史记录
const fightHistory = ref([]);

// 掉将统计
const dieStats = reactive({
  ourDieHeroGameCount: 0,
  enemyDieHeroGameCount: 0,
});

const selectedHero = ref(null);

const ProcessingstartRank = (selectgroup) => {
  switch (selectgroup) {
    case "gold1":
      return 1;
    case "gold2":
      return 101;
    case "gold3":
      return 201;
    case "gold4":
      return 301;
    case "gold5":
      return 401;
    default:
      return 1;
  }
};

const ProcessingendRank = (selectgroup) => {
  switch (selectgroup) {
    case "gold1":
      return 100;
    case "gold2":
      return 200;
    case "gold3":
      return 300;
    case "gold4":
      return 400;
    case "gold5":
      return 500;
    default:
      return 100;
  }
};

// 新增查询对手信息功能
const fetchTargetInfo = async (roleId) => {
  if (!tokenStore.selectedToken) {
    message.warning("请先选择游戏角色");
    return;
  }

  const tokenId = tokenStore.selectedToken.id;

  // 检查WebSocket连接
  const wsStatus = tokenStore.getWebSocketStatus(tokenId);
  if (wsStatus !== "connected") {
    message.error("WebSocket未连接，无法查询战绩");
    return;
  }

  // 重置之前的切磋结果
  resetFightResult();

  queryLoading.value = true;
  queryTargetId.value = roleId;

  try {
    const result = await tokenStore.sendMessageWithPromise(
      tokenId,
      "rank_getroleinfo",
      {
        bottleType: 0,
        includeBottleTeam: false,
        isSearch: false,
        roleId,
        includeHero: true,
        includeHeroDetail: true,
        includePearl: true,
      },
      5000,
    );

    // 调试信息
    console.log("rank_getroleinfo API返回结果:", result);

    if (!result.roleInfo) {
      message.warning("未查询到对手信息");
      console.log("未查询到roleInfo");
      return;
    }

    // 构建玩家信息对象
    console.log("构建玩家信息 - result.roleInfo:", result.roleInfo);
    console.log(
      "构建玩家信息 - result.roleInfo.heroes:",
      result.roleInfo.heroes,
    );
    console.log("构建玩家信息 - result.legionInfo:", result.legionInfo);

    // 检查英雄数据类型和结构
    console.log("英雄数据类型:", typeof result.roleInfo.heroes);
    if (result.roleInfo.heroes) {
      console.log("英雄数据是否为数组:", Array.isArray(result.roleInfo.heroes));
      console.log(
        "英雄数据是否为对象:",
        typeof result.roleInfo.heroes === "object",
      );
      console.log("英雄数据键名:", Object.keys(result.roleInfo.heroes));
    }

    // 处理鱼灵信息
    const fishInfo = HeroFillInfo(result.roleInfo);
    console.log("处理后的鱼灵信息:", fishInfo);

    // 获取英雄信息
    let heroAndholdAndRed = { redCount: 0, holeCount: 0, heroList: [] };
    if (result.roleInfo.heroes) {
      try {
        heroAndholdAndRed = getHeroInfo(result.roleInfo.heroes);
        console.log("处理后的英雄信息:", heroAndholdAndRed);
      } catch (error) {
        console.error("处理英雄信息失败:", error);
        heroAndholdAndRed = { redCount: 0, holeCount: 0, heroList: [] };
      }
    }

    // 将鱼灵信息添加到英雄列表中
    heroAndholdAndRed.heroList.forEach((hero) => {
      hero.PearlInfo = fishInfo[hero.artifactId] || {};
    });

    // 调试英雄列表
    console.log("最终英雄列表:", heroAndholdAndRed.heroList);
    console.log("英雄列表长度:", heroAndholdAndRed.heroList.length);

    // 计算总红数和总开孔数
    const totalRedCount = heroAndholdAndRed.redCount;
    const totalHoleCount = heroAndholdAndRed.holeCount;

    // 从角色信息中获取红淬数据
    const roleRedQuench = result.roleInfo.red || 0;
    const roleMaxRed = result.roleInfo.maxRed || 0;

    // 从俱乐部信息中获取红淬数据（如果有）
    const legionRedQuench =
      result.legionInfo?.statistics?.["battle:red:quench"] || roleRedQuench;
    const legionMaxRed =
      result.legionInfo?.statistics?.["red:quench"] || roleMaxRed;
    const legionMaxPower =
      result.legionInfo?.statistics?.["max:power"] ||
      result.roleInfo.maxPower ||
      0;

    const playerData = {
      id: roleId,
      name: result.roleInfo.name,
      headImg: result.roleInfo.headImg,
      power: result.roleInfo.power,
      level: result.roleInfo.level,
      serverName: result.roleInfo.serverName,
      legionName: result.legionInfo?.name || "无",
      // 显示角色的红淬数
      redQuench: roleRedQuench,
      // 四圣数统计
      holyBeast: heroAndholdAndRed.heroList.filter((hero) => hero.HolyBeast)
        .length,
      // 俱乐部历史最高战力
      maxPower: formatPower(legionMaxPower),
      // 当前红鼓和最大红鼓
      currentRedDrum: roleRedQuench,
      maxRedDrum: roleMaxRed,
      // 总红数和总开孔数
      totalRedCount,
      totalHoleCount,
      // 俱乐部红淬数据
      legionRedQuench,
      legionMaxRed,
      // 英雄列表
      heroList: heroAndholdAndRed.heroList,
      legacy: result.roleInfo.legacy?.color || 0, // 功法等级
    };

    console.log("构建完成的玩家数据:", playerData);

    // 更新状态并显示模态框
    playerInfo.value = playerData;
    console.log("设置playerInfo后的值:", playerInfo.value);

    showPlayerInfoModal.value = true;
    console.log("设置showPlayerInfoModal后的值:", showPlayerInfoModal.value);

    message.success("查询成功");
  } catch (error) {
    message.error(`查询失败: ${error.message}`);
    console.error("查询失败详细信息:", error);
  } finally {
    queryLoading.value = false;
  }
};

// 车头头像点击处理
const handleHeroClick = (hero) => {
  if (hero.id && !queryLoading.value) {
    message.info(`正在查询车头信息: ${hero.name}`);
    fetchTargetInfo(hero.id);
  } else if (!hero.id) {
    message.error("车头ID不存在，无法查询信息");
    console.error("车头ID不存在", hero);
  }
};

// 验证切磋次数
const validateFightCount = (value) => {
  const num = Number.parseInt(value);
  isFightCountValid.value = !Number.isNaN(+num) && num >= 1 && num <= 100;
};

// 重置切磋结果
const resetFightResult = () => {
  fightResult.visible = false;
  fightProgress.visible = false;
  fightHistory.value = [];
  dieStats.ourDieHeroGameCount = 0;
  dieStats.enemyDieHeroGameCount = 0;
  fightCount.value = 1;
  validateFightCount(1);
};

// 更新切磋进度
const updateFightProgress = (completedCount, winCount, lossCount) => {
  fightProgress.completedCount = completedCount;
  fightProgress.winCount = winCount;
  fightProgress.lossCount = lossCount;
  fightProgress.remainingCount = fightProgress.totalCount - completedCount;
  fightProgress.percentage = Math.round(
    (completedCount / fightProgress.totalCount) * 100,
  );
};

// 计算最终结果
const calculateFinalResult = (winCount, lossCount, resultCount) => {
  fightResult.totalCount = fightProgress.totalCount;
  fightResult.winCount = winCount;
  fightResult.lossCount = lossCount;
  fightResult.winRate = Math.round((winCount / fightProgress.totalCount) * 100);
  fightResult.ourDieRate = Math.round(
    (dieStats.ourDieHeroGameCount / fightProgress.totalCount) * 100,
  );
  fightResult.enemyDieRate = Math.round(
    (dieStats.enemyDieHeroGameCount / fightProgress.totalCount) * 100,
  );
  fightResult.resultCount = resultCount; // 存储每场战斗的详细结果
  fightResult.visible = true;
  fightProgress.visible = false;
};

// 切磋功能处理 - 支持连续切磋
const handleDuel = async () => {
  if (!playerInfo.value) return;

  // 验证切磋次数
  validateFightCount(fightCount.value);
  if (!isFightCountValid.value) {
    message.error("请输入有效的切磋次数 (1-100)");
    return;
  }

  const totalCount = Number.parseInt(fightCount.value);
  message.info(`开始连续切磋: ${playerInfo.value.name}，共${totalCount}次`);

  if (!tokenStore.selectedToken) {
    message.warning("请先选择游戏角色");
    return;
  }

  const tokenId = tokenStore.selectedToken.id;

  // 检查WebSocket连接
  const wsStatus = tokenStore.getWebSocketStatus(tokenId);
  if (wsStatus !== "connected") {
    message.error("WebSocket未连接，无法发起切磋");
    return;
  }

  queryLoading.value = true;

  // 初始化切磋进度
  fightProgress.visible = true;
  fightProgress.totalCount = totalCount;
  fightProgress.completedCount = 0;
  fightProgress.remainingCount = totalCount;
  fightProgress.winCount = 0;
  fightProgress.lossCount = 0;
  fightProgress.percentage = 0;

  // 重置掉将统计
  dieStats.ourDieHeroGameCount = 0;
  dieStats.enemyDieHeroGameCount = 0;

  // 重置历史记录
  fightHistory.value = [];

  try {
    let winCount = 0;
    let lossCount = 0;
    const resultCount = []; // 存储每场战斗的详细结果

    // 重置掉将统计
    dieStats.ourDieHeroGameCount = 0;
    dieStats.enemyDieHeroGameCount = 0;

    // 执行连续切磋
    for (let i = 0; i < totalCount; i++) {
      message.info(`正在进行第 ${i + 1}/${totalCount} 场切磋`);

      // 调用实际的切磋API
      const result = await tokenStore.sendMessageWithPromise(
        tokenId,
        "fight_startpvp",
        {
          targetId: playerInfo.value.id,
        },
        10000,
      );

      console.log(`第 ${i + 1} 场切磋结果:`, result);

      if (result && result.battleData) {
        // 处理掉将情况
        let leftCount = 0;
        let rightCount = 0;

        // 检查我方掉将情况
        if (result.battleData.result?.sponsor?.teamInfo) {
          result.battleData.result.sponsor.teamInfo.forEach((item) => {
            if (isSameGameValue(item.hp, 0)) {
              leftCount++;
            }
          });
        }

        // 检查敌方掉将情况
        if (result.battleData.result?.accept?.teamInfo) {
          result.battleData.result.accept.teamInfo.forEach((item) => {
            if (isSameGameValue(item.hp, 0)) {
              rightCount++;
            }
          });
        }

        // 构建战斗结果对象
        const battleResult = {
          isWin: result.battleData.result?.isWin || false,
          leftName: result.battleData.leftTeam?.name || "未知",
          leftheadImg: result.battleData.leftTeam?.headImg || "",
          leftpower: formatPower(result.battleData.leftTeam?.power || 0),
          leftDieHero: leftCount,
          rightName: result.battleData.rightTeam?.name || "未知",
          rightheadImg: result.battleData.rightTeam?.headImg || "",
          rightpower: formatPower(result.battleData.rightTeam?.power || 0),
          rightDieHero: rightCount,
        };

        // 保存到结果数组
        resultCount.push(battleResult);

        // 更新掉将统计
        if (leftCount > 0) {
          dieStats.ourDieHeroGameCount++;
        }
        if (rightCount > 0) {
          dieStats.enemyDieHeroGameCount++;
        }

        // 更新胜负计数
        if (battleResult.isWin) {
          winCount++;
        } else {
          lossCount++;
        }

        // 更新切磋进度
        updateFightProgress(i + 1, winCount, lossCount);

        // 短暂延迟，避免请求过于频繁
        if (i < totalCount - 1) {
          await new Promise((resolve) => setTimeout(resolve, 500));
        }
      } else {
        // 单场切磋失败，继续下一场
        message.warning(
          `第 ${i + 1} 场切磋失败: ${result?.message || "未返回战斗数据"}`,
        );
        lossCount++;
        updateFightProgress(i + 1, winCount, lossCount);
      }
    }

    // 所有切磋完成，计算最终结果
    calculateFinalResult(winCount, lossCount, resultCount);

    message.success(`连续切磋完成，共${totalCount}场`);
  } catch (error) {
    console.error("连续切磋失败:", error);
    message.error(`连续切磋失败: ${error.message || "网络错误"}`);
    fightProgress.visible = false;
  } finally {
    queryLoading.value = false;
    // 不关闭模态框，让用户可以继续查看或再次切磋
  }
};

// 查询战绩
const fetchBattleRecords1 = async () => {
  if (!tokenStore.selectedToken) {
    message.warning("请先选择游戏角色");
    return;
  }

  const tokenId = tokenStore.selectedToken.id;

  // 检查WebSocket连接
  const wsStatus = tokenStore.getWebSocketStatus(tokenId);
  if (wsStatus !== "connected") {
    message.error("WebSocket未连接，无法查询战绩");
    return;
  }

  // 当前展示的名次跟随已查询的区间，切换选项不能重排旧数据。
  const requestedStartRank = ProcessingstartRank(selectedGroup.value);
  loading1.value = true;
  try {
    const result = await tokenStore.sendMessageWithPromise(
      tokenId,
      "legionwar_getgoldmonthwarrank",
      {
        startRank: ProcessingstartRank(selectedGroup.value),
        endRank: ProcessingendRank(selectedGroup.value),
      },
      10000,
    );

    if (!result?.legionList) {
      battleRecords1.value = null;
      message.warning("未查询到俱乐部数据");
      return;
    }

    const sortedLegionList = await fetchLegionDetails(
      result.legionList,
      tokenId,
    );

    loadedStartRank.value = requestedStartRank;
    battleRecords1.value = {
      ...result,
      legionRankList: sortedLegionList,
    };
    message.success("俱乐部数据加载成功");
  } catch (error) {
    console.error("查询失败:", error);
    message.error(`查询失败: ${error.message}`);
    battleRecords1.value = null;
  } finally {
    loading1.value = false;
  }
};

// 提取单个俱乐部详情查询逻辑
const fetchSingleLegionDetail = async (club, tokenId) => {
  try {
    const detail = await tokenStore.sendMessageWithPromise(
      tokenId,
      "legion_getinfobyid",
      { legionId: club.id },
      10000,
    );
    if (!detail) {
      return {
        ...club,
        redQuench: 0,
        power: 0,
        announcement: "未知",
        redno: 0,
        redno1: "0红",
        redno2: "0红",
        redno3: "0红",
        hb1: 0,
        hb2: 0,
        hb3: 0,
        topHeroes: [],
        level: 30,
      };
    }
    const topHeroes = [];
    const members = detail?.legionData?.members || {};

    for (const [roleId, memberData] of Object.entries(members)) {
      topHeroes.push({
        id: roleId,
        name: memberData.name || memberData.custom?.name || "未知",
        headImg: memberData.headImg || memberData.custom?.headImg || "",
        power: memberData?.power || 0,
        score: memberData?.score || 0,
        redQuench: memberData.custom?.red_quench_cnt || 0,
      });
    }

    // 按红淬数量降序排序，取前三
    topHeroes.sort((a, b) => b.redQuench - a.redQuench);
    const top3Heroes = topHeroes.slice(0, 3);

    // 提取红淬数量数组
    const redQuenchCounts = top3Heroes.map((hero) => `${hero.redQuench}红`);
    // 提取圣物数量数组
    const HolyBeastNum = top3Heroes.map((hero) => hero.holyBeast);

    return {
      ...club,
      redQuench: detail?.legionData?.quenchNum || 0,
      power: detail?.legionData?.power || 0,
      announcement: detail?.legionData?.announcement || 0,
      redno: redQuenchCounts || 0,
      redno1: redQuenchCounts[0] || "0红",
      redno2: redQuenchCounts[1] || "0红",
      redno3: redQuenchCounts[2] || "0红",
      hb1: HolyBeastNum[0] || 0,
      hb2: HolyBeastNum[1] || 0,
      hb3: HolyBeastNum[2] || 0,
      topHeroes: top3Heroes,
      level: 30,
      alliance: allianceincludes(detail?.legionData?.announcement || 0),
    };
  } catch (error) {
    console.error(`查询俱乐部${club.id}详情失败:`, error);
    return {
      ...club,
      redQuench: 0,
      power: 0,
      announcement: "未知",
      redno: 0,
      redno1: "0红",
      redno2: "0红",
      redno3: "0红",
      score: 0,
      hb1: 0,
      hb2: 0,
      hb3: 0,
      topHeroes: [],
      level: 30,
      alliance: "未知联盟",
    };
  }
};

// 提取的俱乐部详情查询函数（批量处理）
const fetchLegionDetails = async (legionList, tokenId) => {
  const detailPromises = legionList.map((club) =>
    fetchSingleLegionDetail(club, tokenId),
  );
  return await Promise.all(detailPromises);
};

// 刷新战绩
const handleRefresh1 = () => {
  fetchBattleRecords1();
};

// 导出战绩
const handleExport1 = async () => {
  if (!tokenStore.selectedToken) {
    message.warning("请先选择游戏角色");
    return;
  }

  const tokenId = tokenStore.selectedToken.id;

  try {
    if (exportmethod.value.includes("1")) {
      // 如果选择表格导出，导出1-500名数据
      const loadingBasicsMsg = message.loading("正在获取俱乐部列表...", {
        duration: 0,
      });

      const allLegionBasics = [];
      const groups = ["gold1", "gold2", "gold3", "gold4", "gold5"];

      // 1. 获取所有 500 个俱乐部基础信息
      for (const group of groups) {
        const startRank = ProcessingstartRank(group);
        const endRank = ProcessingendRank(group);

        const result = await tokenStore.sendMessageWithPromise(
          tokenId,
          "legionwar_getgoldmonthwarrank",
          {
            startRank,
            endRank,
          },
          10000,
        );

        if (result?.legionList) {
          allLegionBasics.push(...result.legionList);
        }
        // 基础列表获取很快，稍微延时一下即可
        await new Promise((resolve) => setTimeout(resolve, 500));
      }

      if (allLegionBasics.length === 0) {
        message.destroyAll();
        message.warning("没有可导出的数据");
        return;
      }

      // 获取完基础列表后，销毁第一个loading
      loadingBasicsMsg.destroy();

      // 2. 分批处理详情
      const allData = [];
      const BATCH_SIZE = exportBatchSize.value;
      const total = allLegionBasics.length;
      let processed = 0;

      const prepareMsg = message.loading(
        `准备导出 ${total} 个俱乐部数据，预计耗时 ${Math.ceil(total / BATCH_SIZE)} 分钟...`,
        { duration: 0 },
      );

      // 创建一个持久的 loading message
      const loadingMsg = message.loading(
        `正在导出... 进度 0/${total} (请勿关闭页面)`,
        { duration: 0 },
      );

      for (let i = 0; i < total; i += BATCH_SIZE) {
        const batchStartTime = Date.now();
        const batch = allLegionBasics.slice(i, i + BATCH_SIZE);

        // 处理当前批次
        // 为了防止瞬间并发60个请求，我们在批次内部也稍微做一下平滑处理
        // 使用 map 并发请求，但通过 Promise.all 统一等待
        // 如果服务器对并发有严格限制，可以考虑在这里改为串行或限制并发数
        // 鉴于用户要求是“每分钟60个”，这里我们直接并发处理这60个，因为总量控制住了
        const batchPromises = batch.map(async (club) => {
          const res = await fetchSingleLegionDetail(club, tokenId);
          processed++;
          // 实时更新进度
          loadingMsg.content = `正在导出... 进度 ${processed}/${total} (请勿关闭页面)`;
          return res;
        });

        const batchResults = await Promise.all(batchPromises);
        allData.push(...batchResults);

        // 如果还有剩余数据，需要等待，确保每分钟不超过60个
        if (processed < total) {
          const elapsed = Date.now() - batchStartTime;
          // 确保至少等待 60 秒（加一点缓冲 61秒）
          const waitTime = Math.max(0, 61000 - elapsed);

          if (waitTime > 0) {
            // 显示倒计时提示
            let remainingSeconds = Math.ceil(waitTime / 1000);
            const timer = setInterval(() => {
              remainingSeconds--;
              if (remainingSeconds <= 0) {
                clearInterval(timer);
              } else {
                loadingMsg.content = `正在导出... 进度 ${processed}/${total} (等待 ${remainingSeconds}秒 继续下一批)`;
              }
            }, 1000);

            // 等待
            await new Promise((resolve) => setTimeout(resolve, waitTime));
            clearInterval(timer);
          }
        }
      }

      loadingMsg.destroy(); // 完成后销毁
      prepareMsg.destroy(); // 销毁准备导出的提示

      formatWarrankRecordsForExport(
        goldExportRows(allData),
        formatTimestamp1(new Date()),
      );
      message.success("表格导出成功");
    }
    if (exportmethod.value.includes("2")) {
      // 图片导出保持原样，只导出当前显示的
      if (!battleRecords1.value || !battleRecords1.value.legionRankList) {
        message.warning("当前没有可导出的图片数据");
      } else {
        const date = inputDate1.value.replace("/", "年").replace("/", "月");
        await rankTable.value?.exportImage(`${date}日黄金积分俱乐部信息.png`);
      }
    }
  } catch (error) {
    message.destroyAll();
    console.error("导出失败:", error);
    message.error("导出失败，请重试");
  }
};

// 暴露方法给父组件
defineExpose({
  fetchBattleRecords1,
});
</script>

<style scoped lang="scss">
// 模态框样式
.player-info-content {
  padding: 20px;
}

.player-info-main {
  display: flex;
  align-items: center;
  gap: 16px;
  margin-bottom: 20px;
  padding-bottom: 15px;
  border-bottom: 1px solid var(--border-light);
}

.player-avatar {
  border: 2px solid var(--primary-color);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
}

.player-info-detail h3 {
  margin: 0 0 8px 0;
  font-size: var(--font-size-lg);
  font-weight: var(--font-weight-bold);
}

.player-info-detail p {
  margin: 0 0 4px 0;
  font-size: var(--font-size-sm);
  color: var(--text-secondary);
}

.action-section {
  margin: 15px 0;
  display: flex;
  justify-content: flex-start;
}

.fight-count-container {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-right: auto;
}

.fight-count-label {
  font-size: var(--font-size-sm);
  color: var(--text-primary);
  font-weight: var(--font-weight-medium);
  white-space: nowrap;
}

.fight-count-input {
  width: 100px;
}

.fight-count-hint {
  font-size: var(--font-size-xs);
  color: var(--text-secondary);
}

.fight-count-error {
  font-size: var(--font-size-xs);
  color: var(--error-color);
  margin-left: 4px;
}

.fight-progress {
  margin: 15px 0;
  padding: 15px;
  background: var(--bg-secondary);
  border-radius: var(--border-radius-sm);
  border: 1px solid var(--border-light);
}

.progress-info {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 10px;
}

.progress-title {
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-medium);
  color: var(--text-primary);
}

.progress-stats {
  display: flex;
  gap: 15px;
  font-size: var(--font-size-xs);
  color: var(--text-secondary);
}

.fight-result {
  margin: 15px 0;
  padding: 15px;
  background: var(--bg-secondary);
  border-radius: var(--border-radius-sm);
  border: 1px solid var(--border-light);
}

.fight-result h4 {
  margin: 0 0 12px 0;
  font-size: var(--font-size-base);
  font-weight: var(--font-weight-bold);
}

.result-stats {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));
  gap: 12px;
}

.result-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: var(--font-size-sm);
}

.result-label {
  color: var(--text-secondary);
}

.result-value {
  font-weight: var(--font-weight-medium);
  color: var(--text-primary);
}

.result-value.win {
  color: var(--success-color);
}

.result-value.loss {
  color: var(--error-color);
}

.result-actions {
  margin-top: 15px;
  display: flex;
  justify-content: flex-start;
  gap: 8px;
}

.modal-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 12px 20px;
  background: var(--bg-secondary);
  border-top: 1px solid var(--border-light);
}

/* 切磋结果显示样式 */
.fight-result {
  margin: 15px 0;
  padding: 15px;
  background: var(--bg-secondary);
  border-radius: var(--border-radius-sm);
  border: 1px solid var(--border-light);
}

.result-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 15px;
  padding-bottom: 10px;
  border-bottom: 1px solid var(--border-light);
}

.result-title {
  margin: 0;
  font-size: var(--font-size-base);
  font-weight: var(--font-weight-bold);
  color: var(--text-primary);
}

.result-summary {
  display: flex;
  gap: 15px;
  font-size: var(--font-size-sm);
  flex-wrap: wrap;
}

.summary-item {
  display: flex;
  align-items: center;
  gap: 4px;
}

.summary-label {
  color: var(--text-secondary);
}

.summary-value {
  font-weight: var(--font-weight-medium);
  color: var(--text-primary);
}

.summary-value.win {
  color: var(--success-color);
}

.summary-value.loss {
  color: var(--error-color);
}

.result-list {
  margin-bottom: 15px;
}

.battle-result-item {
  margin-bottom: 10px;
  padding: 12px;
  background: var(--bg-primary);
  border-radius: var(--border-radius-sm);
  border: 1px solid var(--border-light);
  border-left: 4px solid var(--border-light);
  transition: all var(--transition-fast);
}

.battle-result-item.win {
  border-left-color: var(--success-color);
  background: rgba(var(--success-color-rgb), 0.03);
}

.battle-result-item.loss {
  border-left-color: var(--error-color);
  background: rgba(var(--error-color-rgb), 0.03);
}

.battle-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 10px;
}

.battle-index {
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-medium);
  color: var(--text-primary);
}

.battle-details {
  display: flex;
  align-items: center;
  gap: 15px;
}

.battle-side {
  display: flex;
  align-items: center;
  gap: 10px;
  flex: 1;
}

.side-avatar {
  flex-shrink: 0;
}

.side-info {
  flex: 1;
  font-size: var(--font-size-sm);
}

.side-name {
  display: block;
  font-weight: var(--font-weight-medium);
  color: var(--text-primary);
  margin-bottom: 3px;
}

.side-power {
  display: block;
  color: var(--text-secondary);
  margin-bottom: 2px;
}

.side-die {
  display: block;
  color: var(--text-secondary);
  font-size: var(--font-size-xs);
}

.battle-vs {
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-bold);
  color: var(--text-secondary);
  margin: 0 10px;
}

/* 响应式设计 */
@media (max-width: 768px) {
  .result-header {
    flex-direction: column;
    align-items: flex-start;
    gap: 10px;
  }

  .result-summary {
    gap: 10px;
  }

  .battle-details {
    flex-direction: column;
    align-items: flex-start;
    gap: 10px;
  }

  .battle-side {
    width: 100%;
  }

  .battle-vs {
    align-self: center;
    margin: 5px 0;
    transform: rotate(90deg);
  }
}

.player-heroes {
  margin-top: 20px;
}

.player-heroes h4 {
  margin: 0 0 12px 0;
  font-size: var(--font-size-base);
  font-weight: var(--font-weight-bold);
}

.hero-list {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 12px;
}

.hero-item {
  display: flex;
  align-items: center;
  gap: 12px;
  background: var(--bg-secondary);
  padding: 12px 16px;
  border-radius: var(--border-radius-sm);
  border: 1px solid var(--border-light);
  transition: all var(--transition-fast);

  &:hover {
    transform: translateY(-2px);
    box-shadow: var(--shadow-sm);
    border-color: var(--primary-color);
  }
}

.hero-info {
  display: flex;
  flex-direction: column;
  gap: 4px;
  flex: 1;
}

.hero-name {
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-medium);
}

.hero-stats {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  font-size: var(--font-size-xs);
  color: var(--text-secondary);
}

.hero-stats span {
  padding: 2px 6px;
  background: var(--bg-primary);
  border-radius: var(--border-radius-full);
  border: 1px solid var(--border-light);
}

.hero-stats span.opened {
  background: rgba(var(--success-color-rgb), 0.1);
  color: var(--success-color);
  border-color: var(--success-color);
}

.hero-stats span.closed {
  background: rgba(var(--warning-color-rgb), 0.1);
  color: var(--warning-color);
  border-color: var(--warning-color);
}

.empty-heroes {
  background: var(--bg-secondary);
  padding: 30px;
  border-radius: var(--border-radius-sm);
  border: 1px solid var(--border-light);
  text-align: center;
  color: var(--text-secondary);
  font-size: var(--font-size-sm);
}

.modal-footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.player-id {
  font-size: var(--font-size-sm);
  color: var(--text-secondary);
}

// 主容器样式
.club-warrank-container {
  width: 100%;
  height: 100%;
  padding: 0;
  box-sizing: border-box;
  background: var(--bg-primary);
  color: var(--text-primary);
  overflow: hidden;
}

// 卡片样式
.club-warrank-card {
  width: 100%;
  height: 100%;
  background: var(--bg-primary);
  border-radius: 0;
  box-shadow: none;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

// 头部信息区
.header-section {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: var(--spacing-lg);
  background: var(--bg-primary);
  border-bottom: 1px solid var(--border-light);
  flex-shrink: 0;

  .header-left {
    display: flex;
    align-items: center;
    gap: var(--spacing-md);
  }

  .header-icon {
    width: 40px;
    height: 40px;
    object-fit: contain;
    border-radius: var(--border-radius-md);
    background: var(--bg-secondary);
    padding: var(--spacing-xs);
    box-sizing: border-box;
  }

  .header-title {
    h2 {
      margin: 0;
      font-size: var(--font-size-xl);
      font-weight: var(--font-weight-bold);
      color: var(--text-primary);
    }

    p {
      margin: var(--spacing-xs) 0 0 0;
      font-size: var(--font-size-sm);
      color: var(--text-secondary);
    }
  }

  // 数据统计区
  .stats-section {
    display: flex;
    gap: var(--spacing-lg);
    align-items: center;

    .stat-item {
      display: flex;
      align-items: center;
      gap: var(--spacing-sm);

      .stat-label {
        font-size: var(--font-size-sm);
        color: var(--text-secondary);
        font-weight: var(--font-weight-medium);
      }

      :deep(.n-tag) {
        font-size: var(--font-size-sm);
        padding: 4px 8px;
      }
    }
  }
}

// 功能操作区
.function-section {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: var(--spacing-md) var(--spacing-lg);
  background: var(--bg-secondary);
  border-bottom: 1px solid var(--border-light);
  flex-shrink: 0;

  .function-left {
    .export-options {
      display: flex;
      align-items: center;
      gap: var(--spacing-sm);

      :deep(.n-checkbox-group) {
        display: flex;
        gap: var(--spacing-md);

        .n-checkbox {
          font-size: var(--font-size-sm);
          color: var(--text-primary);
        }
      }
    }
  }

  .function-right {
    display: flex;
    align-items: center;
    gap: var(--spacing-sm);

    .action-btn {
      font-size: var(--font-size-sm);
      padding: 6px 12px;
      border-radius: var(--border-radius-sm);
      transition: all var(--transition-fast);

      &:hover {
        transform: translateY(-1px);
        box-shadow: var(--shadow-medium);
      }

      &.refresh-btn {
        background: var(--bg-primary);
        border: 1px solid var(--border-medium);
      }

      &.export-btn {
        background: var(--primary-color);
        color: var(--bg-primary);

        &:hover {
          background: var(--primary-color-hover);
        }
      }
    }
  }
}

// 按钮样式调整
:deep(.n-button) {
  font-size: var(--font-size-sm);
  padding: 6px 12px;
  border-radius: var(--border-radius-sm);

  &:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }
}

// 输入框样式调整
:deep(.n-input-wrapper) {
  font-size: var(--font-size-sm);
}

// 响应式设计
@media (max-width: 1200px) {
  .header-section {
    flex-direction: column;
    align-items: flex-start;
    gap: var(--spacing-md);

    .stats-section {
      width: 100%;
      justify-content: flex-start;
    }
  }

  .function-section {
    flex-direction: column;
    align-items: flex-start;
    gap: var(--spacing-md);

    .function-right {
      width: 100%;
      justify-content: flex-start;
      flex-wrap: wrap;
      gap: var(--spacing-sm);
    }
  }
}

@media (max-width: 768px) {
  .club-warrank-container {
    padding: var(--spacing-xs);
  }

  .header-section {
    padding: var(--spacing-md);
  }

  .function-section {
    padding: var(--spacing-xs) var(--spacing-md);
  }
}
</style>
