<template>
  <main class="dashboard">
    <div class="dashboard-body">
      <header>
        <div class="identity">
          <p>当前账号</p>
          <h1>{{ account?.name || "尚未选择账号" }}</h1>
          <div class="status">
            <span v-if="account?.server">{{ account.server }}</span
            ><span v-if="account" :class="{ online: connected }">{{
              connected ? "已连接" : "未连接"
            }}</span
            ><span>共 {{ tokenStore.gameTokens.length }} 个账号</span>
          </div>
        </div>
        <router-link to="/tokens" class="manage"
          >{{ account ? "管理账号" : "选择账号"
          }}<n-icon><ChevronForward /></n-icon
        ></router-link>
      </header>
      <h2>常用功能</h2>
      <div class="quick-links">
        <button
          type="button"
          class="shortcut"
          :disabled="!account"
          @click="openGame"
        >
          <n-icon><GameControllerOutline /></n-icon><strong>打开游戏</strong
          ><span>{{ account ? "使用当前账号进入游戏" : "请先选择账号" }}</span>
        </button>
        <router-link
          v-for="link in links"
          :key="link.name"
          :to="{ name: link.name }"
          class="shortcut"
          ><n-icon><component :is="link.icon" /></n-icon
          ><strong>{{ link.title }}</strong
          ><span>{{ link.description }}</span></router-link
        >
      </div>
      <footer>
        <router-link to="/admin/profile">个人设置</router-link
        ><router-link to="/changelog">更新日志</router-link
        ><router-link to="/websocket-test">WebSocket 测试</router-link>
      </footer>
    </div>
  </main>
</template>
<script setup>
import {
  ArchiveOutline,
  CalendarOutline,
  ChevronForward,
  CubeOutline,
  GameControllerOutline,
  GridOutline,
  LayersOutline,
} from "@vicons/ionicons5";
import lz4 from "lz4js";
import { useMessage } from "naive-ui";
import { computed, onMounted } from "vue";
import { useRouter } from "vue-router";
import useIndexedDB from "@/hooks/useIndexedDB";
import { useTokenStore } from "@/stores/tokenStore";

const router = useRouter();
const message = useMessage();
const tokenStore = useTokenStore();
const { getArrayBuffer } = useIndexedDB();

// ============ BIN 格式转换 ============

function extractKey(bytes) {
  return (
    (((bytes[2] >> 6) & 1) << 7) |
    (((bytes[2] >> 4) & 1) << 6) |
    (((bytes[2] >> 2) & 1) << 5) |
    ((bytes[2] & 1) << 4) |
    (((bytes[3] >> 6) & 1) << 3) |
    (((bytes[3] >> 4) & 1) << 2) |
    (((bytes[3] >> 2) & 1) << 1) |
    (bytes[3] & 1)
  );
}

function encodeKey(bytes, r) {
  bytes[2] =
    (bytes[2] & 0b10101010) |
    (((r >> 7) & 1) << 6) |
    (((r >> 6) & 1) << 4) |
    (((r >> 5) & 1) << 2) |
    ((r >> 4) & 1);
  bytes[3] =
    (bytes[3] & 0b10101010) |
    (((r >> 3) & 1) << 6) |
    (((r >> 2) & 1) << 4) |
    (((r >> 1) & 1) << 2) |
    (r & 1);
}

function xDecrypt(buf) {
  const e = new Uint8Array(buf);
  const t = extractKey(e);
  const out = new Uint8Array(e);
  for (let n = out.length; --n >= 4;) out[n] ^= t;
  return out.subarray(4);
}

function lxEncrypt(plain) {
  const compressed = lz4.compress(plain);
  const out = new Uint8Array(compressed.length);
  out.set(compressed);
  const r = 2 + ~~(Math.random() * 248);
  for (let n = Math.min(out.length, 100); --n >= 0;) out[n] ^= r;
  out[0] = 112;
  out[1] = 108;
  encodeKey(out, r);
  return out;
}

function convertBinToLx(buf) {
  const e = new Uint8Array(buf);
  if (e.length > 4 && e[0] === 112 && e[1] === 108) return e;
  if (e.length > 4 && e[0] === 112 && e[1] === 120) {
    const plain = xDecrypt(e);
    return lxEncrypt(plain);
  }
  return e;
}

const openGame = async () => {
  const token = tokenStore.selectedToken;
  if (!token) {
    message.warning("请先选择一个Token");
    return;
  }
  const binData = await getArrayBuffer(token.id);
  if (!binData) {
    message.error("未找到该Token的BIN数据");
    return;
  }
  const converted = convertBinToLx(binData);
  const hex = Array.from(converted)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  localStorage.setItem(`bin_data_${token.id}`, hex);
  localStorage.setItem("current_bin_id", token.id);
  let binList = [];
  try {
    binList = JSON.parse(localStorage.getItem("bin_file_list") || "[]");
  } catch (e) {}
  if (!binList.find((i) => i.id === token.id)) {
    binList.push({
      id: token.id,
      name: token.name || "Token",
      byteLength: binData.byteLength,
      size: `${(binData.byteLength / 1024).toFixed(1)} KB`,
      order: binList.length,
    });
    localStorage.setItem("bin_file_list", JSON.stringify(binList));
  }
  router.push("/game");
};

const account = computed(() => tokenStore.selectedToken);
const connected = computed(
  () =>
    account.value &&
    tokenStore.getWebSocketStatus(account.value.id) === "connected",
);
const links = [
  {
    name: "GameFeatures",
    icon: CubeOutline,
    title: "游戏功能",
    description: "查看角色、活动和排行榜",
  },
  {
    name: "DailyTasks",
    icon: CalendarOutline,
    title: "日常任务",
    description: "查看当前账号的每日进度",
  },
  {
    name: "BatchDailyTasks",
    icon: LayersOutline,
    title: "批量日常",
    description: "管理分组、模板和定时任务",
  },
  {
    name: "GameMultiPlayer",
    icon: GridOutline,
    title: "批量游戏",
    description: "在多个窗口间切换",
  },
  {
    name: "BackupRestore",
    icon: ArchiveOutline,
    title: "备份恢复",
    description: "导出或恢复账号与配置",
  },
];
onMounted(() => tokenStore.initTokenStore());
</script>
<style scoped>
.dashboard {
  min-height: calc(100dvh - 65px);
  background: var(--bg-secondary);
  padding: clamp(20px, 4vw, 50px) 24px;
}
.dashboard-body {
  max-width: 1100px;
  margin: auto;
}
header,
.manage,
.status,
footer {
  display: flex;
  align-items: center;
  gap: 14px;
  flex-wrap: wrap;
}
header {
  background: linear-gradient(
    112deg,
    var(--bg-primary) 25%,
    var(--primary-color-light)
  );
  border: 1px solid var(--border-light);
  border-radius: 18px;
  padding: clamp(20px, 3.5vw, 40px);
  justify-content: space-between;
}
.identity {
  min-width: 0;
  max-width: 100%;
}
h1 {
  font-size: clamp(23px, 3vw, 32px);
  font-weight: 700;
  margin: 6px 0 10px;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.identity p,
.status,
.shortcut span,
footer {
  color: var(--text-secondary);
  font-size: 14px;
}
.status {
  overflow-wrap: anywhere;
}
.online {
  color: var(--success-color);
}
.manage {
  color: #fff;
  background: #405ad6;
  padding: 11px 16px;
  gap: 8px;
  border-radius: 10px;
  font-size: 15px;
  font-weight: 600;
}
.manage:hover {
  background: #3048c0;
}
h2 {
  font-size: 19px;
  font-weight: 650;
  margin: 32px 0 16px;
}
.quick-links {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
}
.shortcut {
  display: grid;
  gap: 6px;
  padding: 24px;
  border-radius: 15px;
  background: var(--bg-primary);
  border: 1px solid var(--border-light);
  color: var(--text-primary);
  text-align: left;
  font-size: 17px;
  align-content: start;
}
.shortcut .n-icon {
  display: grid;
  place-items: center;
  background: var(--primary-color-light);
  color: var(--primary-color);
  font-size: 23px;
  width: 44px;
  height: 44px;
  border-radius: 13px;
  margin-bottom: 10px;
}
.shortcut:hover:not(:disabled) {
  border-color: var(--primary-color);
  color: var(--primary-color);
}
.shortcut:disabled {
  opacity: 0.65;
  cursor: default;
}
footer {
  justify-content: center;
  gap: 20px;
  margin-top: 30px;
}
footer a {
  color: var(--text-secondary);
}
footer a:hover {
  color: var(--primary-color);
}
@media (max-width: 760px) {
  .dashboard {
    padding: 18px 14px;
  }
  .quick-links {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
  }
  .shortcut {
    padding: 16px;
    font-size: 16px;
  }
  .shortcut span {
    font-size: 13px;
  }
  .status {
    gap: 8px;
  }
  footer {
    gap: 12px;
    font-size: 13px;
  }
}
</style>
