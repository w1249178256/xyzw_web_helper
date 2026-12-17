<script setup>
import { NButton, NSpace } from "naive-ui";
import { ref } from "vue";

const props = defineProps({
  /** 静态页面地址（public 下的 HTML） */
  src: { type: String, required: true },
  /** 顶部标题 */
  label: { type: String, default: "在线游戏" },
  /** iframe 的 title */
  frameTitle: { type: String, default: "在线游戏" },
});

const frameRef = ref(null);

/** 重新加载 iframe（游戏卡住时用） */
const reload = () => {
  if (!frameRef.value) return;
  // 加时间戳绕开浏览器对静态 HTML 的缓存（multi.html 发版后要立刻拿到新版）
  const sep = props.src.includes("?") ? "&" : "?";
  frameRef.value.src = `${props.src}${sep}t=${Date.now()}`;
};

/** 新标签页打开（游戏需要更大画面时用） */
const openInNewTab = () => {
  window.open(props.src, "_blank", "noopener");
};
</script>

<template>
  <div class="game-shell">
    <div class="game-shell__bar">
      <span class="game-shell__title">{{ label }}</span>
      <NSpace :size="8">
        <NButton size="tiny" secondary @click="reload">重新加载</NButton>
        <NButton size="tiny" secondary @click="openInNewTab">
          新窗口打开
        </NButton>
      </NSpace>
    </div>
    <div class="game-shell__frame">
      <iframe
        ref="frameRef"
        :src="src"
        :title="frameTitle"
        allow="clipboard-read; clipboard-write; fullscreen"
      ></iframe>
    </div>
  </div>
</template>

<style scoped>
.game-shell {
  display: flex;
  flex-direction: column;
  height: calc(100vh - 32px);
  gap: 8px;
}

.game-shell__bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 4px;
}

.game-shell__title {
  font-size: 14px;
  font-weight: 600;
  color: var(--n-text-color, #333);
}

.game-shell__frame {
  flex: 1;
  min-height: 0;
  border-radius: 8px;
  overflow: hidden;
  background: #000;
  box-shadow: 0 2px 12px rgb(0 0 0 / 12%);
}

.game-shell__frame iframe {
  display: block;
  width: 100%;
  height: 100%;
  border: 0;
}
</style>
