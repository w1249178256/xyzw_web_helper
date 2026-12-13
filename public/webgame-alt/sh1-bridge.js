/**
 * 上号器数据桥接（在 sh1.js 之前加载）
 *
 * 上号器面板的账号列表来自 localStorage 的 bin_file_list / bin_data_{id}，
 * 但主应用只在"打开游戏"时为当前选中的 Token 播种一条；其余账号的 BIN
 * 一直存放在 IndexedDB（库 xyzw / 表 tokens，keyPath=id）里，导致上号器
 * 显示"未加载 BIN 文件"。本脚本在单账号游戏帧内把 IndexedDB 中的全部
 * 账号 BIN 同步进上号器读取的 localStorage 键，并自动触发一次面板刷新。
 *
 * 数据流（与 Dashboard.openGame 的转换保持一致）：
 *   IndexedDB xyzw/tokens (ArrayBuffer, px/pl 格式)
 *     → px 转 lx（window.XXL.encryptLX + window.lz4js，页面已加载）
 *     → localStorage: bin_data_{id}(hex) + bin_file_list(元数据) + current_bin_id
 *     → 同步完成后才动态加载 sh1.js，面板首渲染即有完整列表
 *
 * 注意：上号器的 #refreshBtn 点击是 location.reload()（整页重载），
 * 绝不能自动点击它——会导致 reload 死循环、游戏打不开。因此改为
 * “先播种后加载”：index.html 不再静态引入 sh1.js，由本脚本在所有
 * 退出路径上恰好加载一次。
 *
 * 多账号（?scope=）帧只透传加载 sh1.js，不做播种：其 localStorage
 * 被隔离桥前缀化，读不到主应用 gameTokens 名称映射，
 * 账号列表由 gameLauncher 负责播种。
 *
 * 另外补一段“切换生效”看护：上号器点 ⚡ 只写 current_bin_id 并 hook
 * LoginService，暴风引擎的 stateMachine.transition("SwitchRole") 不会真的
 * 重走登录握手，导致必须手动刷新页面才切成功。本脚本在检测到选中账号
 * 变更后，若一段时间内没有任何登录请求发出，就自动重载一次页面。
 */
(function seedSh1Accounts(root) {
  "use strict";

  const LS = root.localStorage;

  // ---------- GameBridge 与上号器选中账号同步 ----------
  // server-switch.js 在 XHR 层用 GameBridge.getBinData()（会话开场账号的
  // BIN）强制替换 login/serverlist 请求体；runtime-patch.js 用
  // GameBridge.getTargetServerId()（会话持久化的区服）覆写包内 serverId。
  // 两者都早于/高于上号器在 JS 层的 authUser hook，导致切换账号后仍
  // 进入开场账号的区（串区）。这里把两个取值改为跟随 current_bin_id。
  function hexToBase64(hex) {
    let bin = "";
    for (let i = 0; i < hex.length; i += 2) {
      bin += String.fromCharCode(parseInt(hex.substr(i, 2), 16));
    }
    return root.btoa(bin);
  }

  function currentBinBase64() {
    try {
      const id = LS.getItem("current_bin_id");
      const hex = id ? LS.getItem(`bin_data_${id}`) : "";
      if (hex && /^[0-9a-fA-F]+$/.test(hex)) return hexToBase64(hex);
    } catch {
      // 读不到时退回会话逻辑
    }
    return "";
  }

  function installGameBridgeSync() {
    const gb = root.GameBridge;
    if (!gb || gb.__sh1Sync) return;
    gb.__sh1Sync = true;

    const origGetBinData =
      typeof gb.getBinData === "function" ? gb.getBinData.bind(gb) : () => "";
    gb.getBinData = function () {
      // serverlist 请求体改用当前选中账号的 BIN
      return currentBinBase64() || origGetBinData();
    };

    const origGetTargetServerId =
      typeof gb.getTargetServerId === "function"
        ? gb.getTargetServerId.bind(gb)
        : () => "";
    gb.getTargetServerId = function () {
      try {
        const cur = currentBinBase64();
        // 上号器已切到与开场会话不同的账号：不再强制覆写区服，
        // 让账号 BIN 自带的 serverId 生效（authUser 链路上 server-switch
        // 的 onServerIdChange 会把目标区服自纠正为新账号的）
        if (cur && cur !== origGetBinData()) return "";
      } catch {
        // 异常时保持原行为
      }
      return origGetTargetServerId();
    };

    // 同步一次会话目标区服：若开场就选中了非会话账号，立即解除覆写
    try {
      const cur = currentBinBase64();
      if (cur && cur !== origGetBinData() && typeof gb.onServerIdChange === "function") {
        gb.onServerIdChange("");
      }
    } catch {
      // 忽略
    }
  }

  // session-gate.js 在 head 同步定义 GameBridge，先立即装一次；
  // 轻量重试防脚本顺序变动（最长 5 秒）。
  installGameBridgeSync();
  let gbAttempts = 0;
  const gbTimer = root.setInterval(() => {
    gbAttempts += 1;
    if (root.GameBridge) {
      installGameBridgeSync();
      root.clearInterval(gbTimer);
    } else if (gbAttempts >= 25) {
      root.clearInterval(gbTimer);
    }
  }, 200);

  // ---------- 切换生效看护：引擎内 SwitchRole 空转时补一次重载 ----------
  // 判定“引擎确实重新登录了”的依据是登录后重新发出 serverlist/authuser
  // 请求（XHR 或 fetch），若切换后一直没有，说明状态机没接管，就替用户
  // 完成他原本手动的“刷新页面”。只在 current_bin_id 发生变更的那一次布防，
  // 重载后不再有变更事件，因此不会形成 reload 循环。
  const LOGIN_URL = /login\/serverlist|login\/authuser|authuser/i;
  let lastLoginRequestAt = 0;

  function markLoginRequest(url) {
    if (typeof url === "string" && LOGIN_URL.test(url)) {
      lastLoginRequestAt = Date.now();
    }
  }

  function installLoginRequestProbe() {
    const xhrOpen = root.XMLHttpRequest?.prototype?.open;
    if (typeof xhrOpen === "function" && !xhrOpen.__sh1SwitchProbe) {
      const wrapped = function (method, url, ...rest) {
        markLoginRequest(url);
        return xhrOpen.call(this, method, url, ...rest);
      };
      wrapped.__sh1SwitchProbe = true;
      root.XMLHttpRequest.prototype.open = wrapped;
    }

    const origFetch = root.fetch;
    if (typeof origFetch === "function" && !origFetch.__sh1SwitchProbe) {
      const wrappedFetch = function (input, init) {
        try {
          markLoginRequest(typeof input === "string" ? input : input?.url);
        } catch {
          // 探测失败不影响请求
        }
        return origFetch.call(this, input, init);
      };
      wrappedFetch.__sh1SwitchProbe = true;
      root.fetch = wrappedFetch;
    }
  }

  let switchTimer = 0;
  let switchArmedAt = 0;

  function armSwitchWatchdog(binId) {
    installLoginRequestProbe();
    switchArmedAt = Date.now();
    if (switchTimer) root.clearTimeout(switchTimer);
    switchTimer = root.setTimeout(() => {
      switchTimer = 0;
      // 实测：引擎内 SwitchRole 经常“看起来重登了”（有 authuser 请求）但实际
      // 仍用旧 BIN 建连，导致切号不生效。BIN 变更本质上必须整页重载才能让
      // local-bootstrap 重新播种，这里改为无条件重载，逻辑简单且确定。
      console.log(`[sh1-bridge] 账号已切换，重载页面生效: ${binId}`);
      root.location.reload();
    }, 800);
  }

  let switchHooked = false;
  function installSwitchWatchdog() {
    if (switchHooked || typeof LS.setItem !== "function") return;
    switchHooked = true;
    const origSetItem = LS.setItem.bind(LS);
    LS.setItem = function (key, value) {
      const previous = LS.getItem(key);
      origSetItem(key, value);
      const next = value == null ? "" : String(value);
      // 播种阶段结束后才会装本钩子，因此这里只会捕获上号器面板的切换
      if (key === "current_bin_id" && next && next !== previous) {
        armSwitchWatchdog(next);
      }
    };
  }

  // 上号器面板由本脚本在数据就绪后加载（所有退出路径必须调用且幂等）
  let sh1Loaded = false;
  function loadSh1() {
    if (sh1Loaded) return;
    sh1Loaded = true;
    // 播种已完成，此后对 current_bin_id 的写入都来自上号器点击切换
    installSwitchWatchdog();
    const script = root.document.createElement("script");
    script.id = "sh1-script";
    script.src = "./sh1.js?v=20260810140000";
    script.charset = "utf-8";
    (root.document.body || root.document.documentElement).appendChild(script);
  }

  try {
    const search = new URLSearchParams(root.location.search);
    if (search.get("scope")) {
      loadSh1(); // 多账号隔离帧：不桥接，只透传加载
      return;
    }
    if (root.__MULTI_GAME_STORAGE_SCOPE__) {
      loadSh1();
      return;
    }
  } catch {
    loadSh1();
    return;
  }

  // ---------- BIN 格式转换（复刻 Dashboard 的 convertBinToLx） ----------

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

  function xDecrypt(bytes) {
    const t = extractKey(bytes);
    const out = new Uint8Array(bytes);
    for (let n = out.length; --n >= 4; ) out[n] ^= t;
    return out.subarray(4);
  }

  function lxEncrypt(plain) {
    const lz4 = root.lz4js;
    if (!lz4?.compress) throw new Error("lz4js 未就绪");
    const compressed = lz4.compress(plain);
    const out = new Uint8Array(
      compressed instanceof Uint8Array
        ? compressed
        : new Uint8Array(compressed),
    );
    const r = 2 + ~~(Math.random() * 248);
    for (let n = Math.min(out.length, 100); --n >= 0; ) out[n] ^= r;
    if (out.length >= 4) {
      out[0] = 0x70; // p
      out[1] = 0x6c; // l
      encodeKey(out, r);
    }
    return out;
  }

  /** px 格式转 lx；pl（已是 lx）与其它格式原样返回。 */
  function convertToLx(bytes) {
    if (bytes.length > 4 && bytes[0] === 0x70 && bytes[1] === 0x6c) {
      return bytes;
    }
    if (bytes.length > 4 && bytes[0] === 0x70 && bytes[1] === 0x78) {
      try {
        return lxEncrypt(xDecrypt(bytes));
      } catch (error) {
        console.warn("[sh1-bridge] px→lx 转换失败，按原样写入:", error);
      }
    }
    return bytes;
  }

  function bytesToHex(bytes) {
    let hex = "";
    for (let i = 0; i < bytes.length; i += 1) {
      hex += bytes[i].toString(16).padStart(2, "0");
    }
    return hex;
  }

  function formatSize(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  // ---------- localStorage 读写（上号器使用的键） ----------

  function loadList() {
    try {
      const list = JSON.parse(LS.getItem("bin_file_list") || "[]");
      return Array.isArray(list) ? list : [];
    } catch {
      return [];
    }
  }

  function loadTokenNames() {
    const names = new Map();
    try {
      const tokens = JSON.parse(LS.getItem("gameTokens") || "[]");
      if (Array.isArray(tokens)) {
        tokens.forEach((token) => {
          if (token && token.id) names.set(String(token.id), token.name || "");
        });
      }
    } catch {
      // gameTokens 不存在时退化为用 IndexedDB 键做名称
    }
    return names;
  }

  // ---------- IndexedDB（主应用 useIndexedDB：库 xyzw / 表 tokens） ----------

  function openXyzwDb() {
    return new Promise((resolve) => {
      try {
        const request = indexedDB.open("xyzw", 1);
        request.onupgradeneeded = () => {
          // 库不存在说明从未导入过 Token：不要建空库，直接放弃。
          request.transaction?.abort?.();
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => resolve(null);
        request.onblocked = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }

  function getAllTokenRecords(db) {
    return new Promise((resolve) => {
      try {
        const tx = db.transaction("tokens", "readonly");
        const request = tx.objectStore("tokens").getAll();
        request.onsuccess = () => resolve(request.result || []);
        request.onerror = () => resolve([]);
        tx.onabort = () => resolve([]);
      } catch {
        resolve([]);
      }
    });
  }

  // ---------- 主流程 ----------

  async function seed() {
    const db = await openXyzwDb();
    if (!db) return;
    let records;
    try {
      records = await getAllTokenRecords(db);
    } finally {
      try {
        db.close();
      } catch {
        // 忽略
      }
    }
    if (!records.length) return;

    const names = loadTokenNames();
    const list = loadList();
    let changed = false;

    records.forEach((record) => {
      const id = String(record?.id ?? "");
      const data = record?.data;
      if (!id || !(data instanceof ArrayBuffer) || data.byteLength < 5) return;

      const hex = bytesToHex(convertToLx(new Uint8Array(data)));
      if (!hex) return;
      if (LS.getItem(`bin_data_${id}`) !== hex) {
        LS.setItem(`bin_data_${id}`, hex);
        changed = true;
      }

      // 名称优先取记录自带备注（手机上号器 m.html 写在 metadata.name），
      // 再退回主应用的 gameTokens 名称映射，最后才用 id 兜底
      const metaName = record?.metadata?.name || "";
      if (!list.find((item) => item && item.id === id)) {
        list.push({
          id,
          name: metaName || names.get(id) || id,
          byteLength: data.byteLength,
          size: formatSize(data.byteLength),
          order: list.length,
        });
        changed = true;
      }
    });

    if (changed) {
      LS.setItem("bin_file_list", JSON.stringify(list));
      console.log(`[sh1-bridge] 已同步 ${list.length} 个账号到上号器列表`);
    }

    // 当前登录账号兜底：URL bin_id > 主应用 selectedTokenId > 首个账号
    if (!LS.getItem("current_bin_id")) {
      const urlBinId = new URLSearchParams(root.location.search).get("bin_id");
      let selectedId = "";
      try {
        selectedId = JSON.parse(LS.getItem("selectedTokenId") || '""') || "";
      } catch {
        selectedId = LS.getItem("selectedTokenId") || "";
      }
      const fallback = urlBinId || selectedId || list[0]?.id || "";
      if (fallback) LS.setItem("current_bin_id", fallback);
    }
  }

  try {
    seed()
      .catch((error) =>
        console.warn("[sh1-bridge] 同步失败（不影响游戏）:", error),
      )
      .then(loadSh1); // 无论同步成败，都要把上号器加载起来
  } catch (error) {
    console.warn("[sh1-bridge] 初始化异常:", error);
    loadSh1();
  }
})(globalThis);
