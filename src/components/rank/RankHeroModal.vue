<template>
  <NModal
    :show="!!hero"
    @update:show="onVisibilityChange"
    class="hero-detail-modal"
    preset="card"
    title="武将信息"
    size="large"
    :bordered="false"
    :segmented="{ content: 'soft', footer: 'soft' }"
    :style="{ width: '600px' }"
    :show-close="true"
  >
    <template #header-extra>
      <span class="hero-id">武将ID: {{ hero?.heroId }}</span>
    </template>

    <div v-if="hero" class="hero-modal-content">
      <div class="hero-modal-header">
        <div class="hero-modal-avatar">
          <img
            v-if="hero.heroAvate"
            :src="hero.heroAvate"
            :alt="hero.heroName"
          />
          <div v-else class="hero-placeholder">
            {{ hero.heroName?.substring(0, 2) || "?" }}
          </div>
        </div>
        <div class="hero-modal-basic">
          <h3 class="hero-modal-name">{{ hero.heroName }}</h3>
          <div class="hero-modal-stats">
            <span class="stat-item">{{ formatPower(hero.power) }}</span>
            <span class="stat-item">等级: {{ hero.level }}</span>
            <span class="stat-item">星级: {{ hero.star }}</span>
            <NTag :type="hero.HolyBeast ? 'success' : 'warning'">
              {{ hero.HolyBeast ? "已激活" : "未激活" }}
            </NTag>
          </div>
        </div>
      </div>

      <div class="hero-modal-details">
        <NDescriptions label-placement="left" :column="3" bordered>
          <NDescriptionsItem label="战力">
            {{ formatPower(hero.power) }}
          </NDescriptionsItem>
          <NDescriptionsItem label="等级">
            {{ hero.level }}
          </NDescriptionsItem>
          <NDescriptionsItem label="星级">
            {{ hero.star }}
          </NDescriptionsItem>
          <NDescriptionsItem label="开孔数">
            {{ hero.hole }}
          </NDescriptionsItem>
          <NDescriptionsItem label="红孔数">
            {{ hero.red }}
          </NDescriptionsItem>
          <NDescriptionsItem label="四圣状态">
            {{ hero.HolyBeast ? "已激活" : "未激活" }}
          </NDescriptionsItem>
          <NDescriptionsItem label="四圣等级" v-if="hero.HolyBeast">
            {{ hero.HBlevel }}
          </NDescriptionsItem>
          <NDescriptionsItem label="鱼灵">{{
            hero.PearlInfo?.FishInfo?.name ?? "无"
          }}</NDescriptionsItem>
          <NDescriptionsItem label="鱼珠技能">{{
            hero.PearlInfo?.PearlSkill?.name ?? "无"
          }}</NDescriptionsItem>
          <NDescriptionsItem label="鱼灵洗练">
            <div v-if="hero?.PearlInfo?.slotMap?.length > 0">
              <div
                v-for="item in hero.PearlInfo.slotMap"
                :key="item.id"
                class="ModalEquipment"
                :style="`background-color:${item.value}`"
              ></div>
            </div>
            <div v-else>无</div>
          </NDescriptionsItem>
        </NDescriptions>
      </div>

      <div class="hero-modal-equipment">
        <h4 class="section-title">装备详情</h4>
        <div class="equipment-grid">
          <div
            v-for="(name, index) in equipmentNames"
            :key="name"
            class="equipment-item"
          >
            <span class="equipment-label">{{ name }}:</span>
            <div class="equipment-slots">
              <div
                v-for="(red, slotIndex) in slots[index]"
                :key="slotIndex"
                class="equipment-slot"
                :class="{ 'red-slot': red }"
              ></div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <template #footer>
      <NButton @click="hero = null">关闭</NButton>
    </template>
  </NModal>
</template>

<script setup>
import {
  NButton,
  NDescriptions,
  NDescriptionsItem,
  NModal,
  NTag,
} from "naive-ui";
import { computed } from "vue";
import { equipmentSlots } from "./rankHeroView.js";
import { formatPower } from "./rankListView.js";

const hero = defineModel({ type: Object, default: null });
const equipmentNames = ["武器", "衣服", "头盔", "坐骑"];
const slots = computed(() => equipmentSlots(hero.value?.equipment));

function onVisibilityChange(show) {
  if (!show) hero.value = null;
}
</script>

<style scoped lang="scss">
/* 武将详情模态框样式 */
.hero-detail-modal {
  .hero-modal-content {
    padding: 20px 0;
  }

  .hero-modal-header {
    display: flex;
    align-items: center;
    gap: 20px;
    margin-bottom: 20px;
  }

  .hero-modal-avatar {
    width: 100px;
    height: 100px;
    border-radius: 50%;
    background: var(--bg-secondary);
    display: flex;
    align-items: center;
    justify-content: center;
    overflow: hidden;
    border: 2px solid var(--border-light);

    img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }

    .hero-placeholder {
      font-size: 36px;
      font-weight: var(--font-weight-bold);
      color: var(--text-secondary);
    }
  }

  .hero-modal-basic {
    flex: 1;
  }

  .hero-modal-name {
    margin: 0 0 10px 0;
    font-size: var(--font-size-lg);
    font-weight: var(--font-weight-bold);
  }

  .hero-modal-stats {
    display: flex;
    align-items: center;
    gap: 15px;
    font-size: var(--font-size-sm);
    color: var(--text-secondary);

    .stat-item {
      padding: 4px 8px;
      background: var(--bg-secondary);
      border-radius: var(--border-radius-sm);
      border: 1px solid var(--border-light);
    }
  }

  .hero-modal-details {
    margin-bottom: 20px;

    :deep(.n-descriptions) {
      font-size: var(--font-size-sm);

      .n-descriptions-item-label {
        font-weight: var(--font-weight-medium);
        color: var(--text-primary);
      }

      .n-descriptions-item-content {
        color: var(--text-secondary);
      }
    }
  }

  .hero-modal-equipment {
    margin-top: 20px;
  }

  .section-title {
    margin: 0 0 15px 0;
    font-size: var(--font-size-base);
    font-weight: var(--font-weight-bold);
  }

  .equipment-grid {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 15px;
  }

  .equipment-item {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .equipment-label {
    font-size: var(--font-size-sm);
    color: var(--text-primary);
    font-weight: var(--font-weight-medium);
    width: 60px;
  }

  .equipment-slots {
    display: flex;
    gap: 6px;
  }

  .equipment-slot {
    width: 20px;
    height: 20px;
    border: 1px solid var(--border-light);
    border-radius: var(--border-radius-sm);
    background: var(--bg-secondary);
  }

  .equipment-slot.red-slot {
    background: var(--error-color);
    border-color: var(--error-color);
  }

  /* 鱼灵洗练颜色块 */
  .ModalEquipment {
    width: 16px;
    height: 16px;
    border-radius: 50%;
    margin-right: 4px;
    display: inline-block;
    vertical-align: middle;
  }
}

/* 响应式设计 */
@media (max-width: 768px) {
  .hero-detail-modal {
    :deep(.n-modal-content) {
      padding: 0 !important;
    }

    .hero-modal-header {
      flex-direction: column;
      text-align: center;
    }

    .equipment-grid {
      grid-template-columns: 1fr;
    }
  }
}
</style>
