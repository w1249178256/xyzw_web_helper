import { toRaw } from "vue";
import { ApexAction, runApexAction } from "@/utils/apexRateLimit";
import { runWithDailyTaskLock } from "@/utils/dailyTaskState";

// One progress counter can unlock several distinct milestones.
const milestones = [
  { confId: 1, type: 1, need: 1 },
  { confId: 2, type: 1, need: 2 },
  { confId: 3, type: 1, need: 4 },
  { confId: 4, type: 2, need: 50 },
  { confId: 5, type: 2, need: 100 },
  { confId: 6, type: 3, need: 1 },
  { confId: 7, type: 4, need: 1 },
];

async function appoint(send) {
  const result = await send("pkroom_getfightroominfo");
  const room = result?.roomInfo ?? result;
  if (!room?.roomId) throw new Error("未找到当前赛事");
  try {
    await send("pkroom_appoint");
  } catch (error) {
    const text = String(error.message || error).replace(
      /^服务器错误:\s*\d+\s*-\s*/,
      "",
    );
    if (
      !/^(?:感谢您预约本场比赛(?:，开赛后可领取奖励)?|(?:本场比赛)?已经?预约)[。！!]?$/.test(
        text,
      )
    )
      throw error;
  }
  return `已预约 ${room.roomName || room.roomId}`;
}

async function claim(send) {
  const request = (cmd, params) =>
    runApexAction(ApexAction.READ, () => send(cmd, params), { maxRetry: 0 });
  const response = await request("apex_getroleinfo");
  const info = response?.apexRoleInfo;
  if (!info?.taskProgress) throw new Error("未获取到赛事任务进度");
  let count = 0;
  for (const { confId, type, need } of milestones) {
    const progress = Number(info.taskProgress[type]);
    if (
      info.taskClaimedMap?.[confId] ||
      !Number.isFinite(progress) ||
      progress < need
    )
      continue;
    const receipt = await request("apex_taskclaim", { confId });
    if (
      !receipt?.reward?.length &&
      !receipt?.apexRoleInfo?.taskClaimedMap?.[confId]
    )
      throw new Error(`任务 ${confId} 领奖结果未确认`);
    count++;
  }
  return count ? `已领取 ${count} 项赛事奖励` : "暂无可领取的赛事奖励";
}

export function createEventTasks(deps) {
  const {
    selectedTokens,
    tokens,
    tokenStatus,
    isRunning,
    shouldStop,
    waitForConnectionSlot,
    releaseConnectionSlot,
    tokenStore,
    addLog,
    message,
  } = deps;
  async function run(label, action) {
    if (isRunning.value || !selectedTokens.value.length) return;
    const ids = [...new Set(selectedTokens.value)];
    isRunning.value = true;
    shouldStop.value = false;
    const status = tokenStatus.value;
    for (const id of ids) status[id] = "waiting";
    try {
      for (const id of ids) {
        if (shouldStop.value) {
          status[id] = "stopped";
          continue;
        }
        const token = tokens.value.find((t) => t.id === id);
        const log = (text, type) =>
          addLog({
            time: new Date().toLocaleTimeString(),
            message: `${token?.name || "已删除账号"} · ${text}`,
            type,
          });
        status[id] = "running";
        try {
          if (!token) throw new Error("账号已移除");
          const result = await runWithDailyTaskLock(id, async () => {
            let connection = tokenStore.wsConnections[id];
            let owned = false;
            let slot = false;
            const check = () => {
              if (shouldStop.value) throw new Error("已停止");
              if (!tokens.value.some((t) => t.id === id))
                throw new Error("账号已移除");
            };
            try {
              check();
              if (
                !connection ||
                ["disconnected", "error"].includes(connection.status)
              ) {
                await waitForConnectionSlot();
                slot = true;
                check();
                if (tokenStore.wsConnections[id] !== connection)
                  throw new Error("连接已变更");
                const client = await tokenStore.createWebSocketConnection(
                  id,
                  token.token,
                  token.wsUrl,
                  connection ?? null,
                );
                connection = tokenStore.wsConnections[id];
                if (
                  !client ||
                  !connection ||
                  toRaw(connection.client) !== client
                )
                  throw new Error("未能建立连接");
                owned = true;
              }
              const started = Date.now();
              while (!connection.authenticated) {
                check();
                if (
                  tokenStore.wsConnections[id] !== connection ||
                  !["connecting", "connected"].includes(connection.status) ||
                  Date.now() - started >= 21000
                )
                  throw new Error("登录未完成");
                await new Promise((resolve) => setTimeout(resolve, 100));
              }
              const send = async (cmd, params = {}) => {
                const verify = () => {
                  check();
                  if (
                    tokenStore.wsConnections[id] !== connection ||
                    connection.status !== "connected" ||
                    !connection.authenticated
                  )
                    throw new Error("连接已变更");
                };
                verify();
                const response = await tokenStore.sendMessageWithPromise(
                  id,
                  cmd,
                  params,
                  10000,
                );
                verify();
                return response;
              };
              return await action(send);
            } finally {
              try {
                if (owned && connection === tokenStore.wsConnections[id])
                  await tokenStore.closeWebSocketConnection(id, connection);
              } finally {
                if (slot) releaseConnectionSlot();
              }
            }
          });
          status[id] = "completed";
          log(result, "success");
        } catch (error) {
          status[id] = shouldStop.value ? "stopped" : "failed";
          log(error.message || label, shouldStop.value ? "warning" : "error");
        }
      }
    } finally {
      isRunning.value = false;
    }
    const completed = ids.filter((id) => status[id] === "completed").length;
    const summary = `${label}完成 ${completed}/${ids.length} 个账号`;
    if (completed === ids.length) message.success(summary);
    else message.warning(summary);
  }
  return {
    batchAppointPkRoom: () => run("赛事预约", appoint),
    batchApexClaimTasks: () => run("赛事领奖", claim),
  };
}
