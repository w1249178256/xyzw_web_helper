<template>
  <div class="rank-container">
    <span v-if="medal" class="rank-medal" :class="medal">{{ rank }}</span>
    <span v-else class="rank-number">{{ rank }}</span>
  </div>
</template>

<script setup>
import { computed } from "vue";
const props = defineProps({ rank: { type: [Number, String], required: true } });
const medal = computed(
  () => ["gold", "silver", "bronze"][Number(props.rank) - 1],
);
</script>

<style scoped lang="scss">
.rank-container {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  padding: 4px 0;
}

.rank-medal {
  position: relative;
  width: 36px;
  height: 36px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: bold;
  font-size: var(--font-size-base);
  color: #111827;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.2);
  margin: 0 6px;

  &.gold {
    background: linear-gradient(135deg, #ffd700 0%, #ffa500 100%);
  }

  &.silver {
    background: linear-gradient(135deg, #c0c0c0 0%, #a9a9a9 100%);
  }

  &.bronze {
    background: linear-gradient(135deg, #cd7f32 0%, #b87333 100%);
  }
}

.rank-number {
  font-size: var(--font-size-base);
  font-weight: var(--font-weight-bold);
  color: var(--text-primary);
  margin: 0 6px;
}
</style>
