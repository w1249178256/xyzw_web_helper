/**
 * 本地引导层（在 session-gate.js / viewport-sync.js 之前加载）
 *
 * 新版 game 包自带一套 “H5 授权后端” 协议（/api/h5/sessions/*、
 * /api/h5/features/*），用于下发账号 BIN 与功能脚本；本仓库没有该后端。
 * 此脚本在页面本地补齐协议，从而跳过 opener 握手与服务端授权：
 *
 * 1. 拦截 /api/h5/ 开头的 fetch，返回本地构造的合法响应；
 * 2. 将账号 BIN（localStorage 中以 hex 存放）转成 base64 作为
 *    accountBase64，交给 runtime-patch/server-switch 提交 login/authuser；
 * 3. 预写 sessionStorage 会话，让 session-gate 直接命中缓存分支；
 * 4. 多账号（?scope=mg-xxx&bin_id=xxx）额外安装存储隔离桥
 *    （复用 multi-game-storage-bridge.js），并上报启动状态给父窗口。
 *
 * 单账号取不到 BIN 时保持原样（交给 session-gate 的原生失败提示）。
 */
(function initializeLocalH5Bridge(root) {
  "use strict";

  const SESSION_KEY = "xyfb_h5_session_v1";
  const SCOPE_PATTERN = /^mg-[a-f0-9]{32}$/;
  // 本地会话统一使用远超校验窗口（15 分钟）的过期时间。
  const FAR_FUTURE_MS = Date.now() + 3650 * 24 * 60 * 60 * 1000;

  const search = new URLSearchParams(root.location.search);
  const scopes = search.getAll("scope");
  const binIds = search.getAll("bin_id");
  const scope = scopes.length === 1 ? scopes[0] : "";
  const requestedBinId = binIds.length === 1 ? binIds[0] : "";
  // 带 scope 视为多账号帧；否则为单账号（直接打开 game/index.html）。
  const isMulti = Boolean(scope);

  function postToParent(type, code) {
    try {
      if (root.parent && root.parent !== root) {
        root.parent.postMessage(
          {
            channel: "multi-game",
            version: 1,
            type,
            scope,
            ...(code ? { code } : {}),
          },
          root.location.origin,
        );
      }
    } catch {
      // 独立打开（非 iframe）时忽略。
    }
  }

  function renderFatalText() {
    const render = () => {
      if (root.document?.body) {
        root.document.body.textContent = "游戏账号隔离初始化失败";
      }
    };
    if (root.document?.body) render();
    else
      root.document?.addEventListener("DOMContentLoaded", render, {
        once: true,
      });
  }

  function sceneReady() {
    try {
      const cc = root.cc;
      if (cc?.director?.getScene?.()) return true;
      return Boolean(cc?.renderer?.canvas);
    } catch {
      return false;
    }
  }

  function hexToBase64(value) {
    if (!/^(?:[0-9a-fA-F]{2})+$/.test(value)) throw new Error("invalid bin");
    let binary = "";
    for (let index = 0; index < value.length; index += 2) {
      binary += String.fromCharCode(
        parseInt(value.slice(index, index + 2), 16),
      );
    }
    return btoa(binary);
  }

  // 解析账号 BIN：多账号读带 scope 前缀的种子，单账号读原始键。
  function resolveBin() {
    if (isMulti) {
      if (!SCOPE_PATTERN.test(scope) || !requestedBinId) return null;
      const prefix = `multi-game:${scope}:`;
      const raw = root.localStorage;
      if (raw.getItem(`${prefix}current_bin_id`) !== requestedBinId) {
        return null;
      }
      const hex = raw.getItem(`${prefix}bin_data_${requestedBinId}`);
      return hex ? { binId: requestedBinId, hex } : null;
    }
    const binId = root.localStorage.getItem("current_bin_id");
    if (!binId) return null;
    const hex = root.localStorage.getItem(`bin_data_${binId}`);
    return hex ? { binId, hex } : null;
  }

  const bin = resolveBin();
  if (!bin) {
    // 多账号缺种子：立即上报 fatal，避免父窗口长时间超时。
    if (isMulti) {
      renderFatalText();
      postToParent("fatal", "bridge-install-failed");
    }
    return;
  }
  let accountBase64;
  try {
    accountBase64 = hexToBase64(bin.hex);
  } catch {
    if (isMulti) {
      renderFatalText();
      postToParent("fatal", "bridge-install-failed");
    }
    return;
  }

  // 1) 预写会话，使 session-gate 命中缓存分支，不再等待 opener 握手。
  //    session-gate 只读取固定键 xyfb_h5_session_v1，且会话内容与实际
  //    账号无关（账号通过每个 iframe 的 fetch 桩闭包下发），故统一写默认键。
  const cookieSeed = (isMulti ? scope.replace(/[^a-z0-9]/gi, "") : bin.binId)
    .padEnd(16, "0")
    .slice(0, 64);
  const session = {
    expiresAt: FAR_FUTURE_MS,
    cookieName: `XYFB_H5_${cookieSeed}`,
    heartbeatIntervalSeconds: 300,
    serverId: "",
  };
  try {
    root.sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    // sessionStorage 不可用时仍可依赖 fetch 拦截兜底。
  }

  // 2) 拦截 /api/h5/ 授权接口，返回本地构造的合法响应。
  const nativeFetch = root.fetch;
  root.fetch = function patchedFetch(input) {
    let url = "";
    try {
      url = String(typeof input === "string" ? input : input?.url || "");
    } catch {
      // 非 URL 形态的请求直接放行。
    }
    if (!url.startsWith("/api/h5/")) {
      return nativeFetch.apply(this, arguments);
    }
    const respond = (data) =>
      Promise.resolve({
        ok: true,
        status: 200,
        json: () => Promise.resolve({ success: true, data }),
      });
    if (url.startsWith("/api/h5/sessions/context")) {
      return respond({
        accountBase64,
        filename: `${bin.binId}.bin`,
        scripts: [],
      });
    }
    if (url.startsWith("/api/h5/sessions/heartbeat")) {
      return respond({ expiresAt: FAR_FUTURE_MS });
    }
    if (url.startsWith("/api/h5/features/")) {
      // 空功能脚本：游戏内工具面板不加载，游戏本体不受影响。
      return Promise.resolve({
        ok: true,
        status: 200,
        text: () => Promise.resolve("/* local: feature disabled */"),
      });
    }
    return respond({});
  };

  // 3) 多账号需要按 scope 隔离 localStorage；单账号直接使用原始存储。
  if (isMulti) {
    const bridge = root.MultiGameStorageBridge;
    try {
      if (!bridge?.install) throw new Error("storage bridge unavailable");
      bridge.install(root, scope);
      if (root.localStorage.getItem("current_bin_id") !== bin.binId) {
        throw new Error("account seed missing after install");
      }
    } catch {
      renderFatalText();
      postToParent("fatal", "bridge-install-failed");
      return;
    }
    root.__MULTI_GAME_BRIDGE_READY__ = { scope, binId: bin.binId };

    // 4) 轮询游戏场景，就绪后向父窗口上报 ready（等价旧版 boot 完成后上报）。
    const startedAt = Date.now();
    const pollReady = () => {
      if (sceneReady()) {
        postToParent("ready");
        return;
      }
      if (Date.now() - startedAt < 180_000) {
        root.setTimeout(pollReady, 1000);
      }
    };
    root.setTimeout(pollReady, 1000);
  }
})(globalThis);
