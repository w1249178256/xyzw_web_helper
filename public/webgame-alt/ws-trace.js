/**
 * webgame 页面的 WebSocket 埋点。
 *
 * 这份是 pages.dev 那个 H5 客户端（实时拉官方 bundle），挂到本地后
 * 用本脚本包一层 WebSocket，把收发帧按 base64 上报到 /frontend-log，
 * 之后用 tools/decode-frontend-ws.mjs 就能解码（和主项目同一套）。
 */
(function () {
  const ENDPOINT = "/frontend-log";
  const PAGE = "/webgame";
  const MAX_B64 = 256 * 1024; // 单帧超过 256KB 直接跳过，避免日志爆炸
  const OriginalWebSocket = window.WebSocket;
  if (!OriginalWebSocket) return;

  function toBase64(bytes) {
    let binary = "";
    const CHUNK = 0x8000;
    for (let i = 0; i < bytes.length; i += CHUNK) {
      binary += String.fromCharCode.apply(
        null,
        bytes.subarray(i, i + CHUNK),
      );
    }
    return btoa(binary);
  }

  /** 手动打点：Ctrl+Shift+P，日志里留下 webgame-mark，便于切分抓包窗口 */
  function postMark(label) {
    try {
      fetch(ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          logs: [
            {
              ts: new Date().toISOString(),
              level: "info",
              message: "webgame-mark",
              page: PAGE,
              meta: { kind: "mark", label: label || "mark" },
            },
          ],
        }),
        keepalive: true,
      });
    } catch (e) {
      /* ignore */
    }
  }

  window.__markTrace = postMark;
  document.addEventListener("keydown", function (event) {
    if (event.ctrlKey && event.shiftKey && event.key.toLowerCase() === "p") {
      event.preventDefault();
      postMark("mark");
      console.log("[ws-trace] 已打点 webgame-mark");
    }
  });

  /**
   * 同时转给父窗口（「功能调试」页实时解码用；其它页面的父窗口收到后忽略即可）。
   * 只发给同源父窗口，不改变原有 /frontend-log 上报行为。
   */
  function notifyParent(dir, b64, ts) {
    try {
      if (window.parent && window.parent !== window) {
        window.parent.postMessage(
          { source: "xyzw-ws-trace", dir, b64, ts },
          window.location.origin,
        );
      }
    } catch (e) {
      /* 父窗口不可达不影响游戏 */
    }
  }

  function report(dir, b64) {
    const ts = new Date().toISOString();
    notifyParent(dir, b64, ts);
    fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        logs: [
          {
            ts,
            level: "debug",
            message: `webgame-ws:${dir}`,
            page: PAGE,
            meta: { dir, kind: "bin", b64, ws: "webgame" },
          },
        ],
      }),
    }).catch(() => {});
  }

  function trace(dir, data) {
    try {
      if (typeof data === "string") {
        const bytes = new TextEncoder().encode(data);
        if (bytes.length <= MAX_B64) report(dir, toBase64(bytes));
        return;
      }
      if (data instanceof ArrayBuffer) {
        const bytes = new Uint8Array(data);
        if (bytes.length <= MAX_B64) report(dir, toBase64(bytes));
        return;
      }
      if (ArrayBuffer.isView(data)) {
        const bytes = new Uint8Array(
          data.buffer,
          data.byteOffset,
          data.byteLength,
        );
        if (bytes.length <= MAX_B64) report(dir, toBase64(bytes));
        return;
      }
      if (typeof Blob !== "undefined" && data instanceof Blob) {
        if (data.size > MAX_B64) return;
        data
          .arrayBuffer()
          .then((buf) => report(dir, toBase64(new Uint8Array(buf))))
          .catch(() => {});
      }
    } catch {
      /* 埋点失败不能影响游戏 */
    }
  }

  function TracedWebSocket(url, protocols) {
    const socket = protocols
      ? new OriginalWebSocket(url, protocols)
      : new OriginalWebSocket(url);

    const rawSend = socket.send.bind(socket);
    socket.send = function (data) {
      trace("out", data);
      return rawSend(data);
    };

    socket.addEventListener("message", (event) => {
      trace("in", event.data);
    });

    return socket;
  }

  // 保留标准常量，避免部分库通过 WebSocket.OPEN 判断状态
  for (const key of [
    "CONNECTING",
    "OPEN",
    "CLOSING",
    "CLOSED",
  ]) {
    TracedWebSocket[key] = OriginalWebSocket[key];
  }
  TracedWebSocket.prototype = OriginalWebSocket.prototype;

  window.WebSocket = TracedWebSocket;
  try {
    console.info("[webgame] WebSocket 埋点已启用 → /frontend-log");
  } catch {
    /* ignore */
  }
})();
