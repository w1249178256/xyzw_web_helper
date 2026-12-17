/**
 * 增强脚本注册桥（由 index.html 在 xh.js 之后加载）
 *
 * 作用：把内置的游戏增强脚本登记进「雪花」用户脚本管理器（xh.js），
 * 让每个脚本都以雪花原生面板的行显示出来，自带「开启 / 关闭」按钮
 * （即雪花列表里的 .script-toggle，显示为「运行中 / 已停止」）。
 *
 * ────────────────────────────────────────────────────────────────
 * 加新脚本只要两步（不用再动本文件）：
 *   1. 把 xxx.js 丢进 public/game/enhancements/
 *   2. 在同目录 manifest.json 的 scripts 里加一项（或跑 npm run sync:enhancements 自动补齐）
 * 文件名直接用中文即可，脚本 URL 会自动做 UTF-8 编码。
 * ────────────────────────────────────────────────────────────────
 *
 * 策略：
 *   1. index.html 不再静态 <script> 加载这些增强脚本；改由本桥按 manifest 注册。
 *   2. 首次注册时每个脚本 enabled=false（默认关闭，除非 manifest 写了 defaultEnabled:true）。
 *   3. 已存在（同一 id）则保留用户当前的开关状态，只在文件内容变化时刷新代码，
 *      绝不重复运行，也不覆盖用户对其它已导入脚本的开关。
 *   4. 开关的生效以「重新进入游戏」为准：雪花停用脚本后，只有 enabled=true 的脚本
 *      才会在下次进入时被 loadActiveScripts 自动运行。
 *
 * 依赖的雪花实现细节（public/game/xh.js，均为可读源码中的稳定成员）：
 *   window.scriptManager            // ScriptManager 单例
 *   scriptManager.scripts           // 当前脚本对象数组
 *   scriptManager.saveScripts()     // 持久化到 localStorage['userScripts']
 *   scriptManager.renderScriptList()// 重新渲染列表（含 .script-description）
 */
(function () {
  "use strict";

  if (window.__XYZW_REGISTRY_DONE__) return;
  window.__XYZW_REGISTRY_DONE__ = true;

  // registry.js 与增强脚本同目录，均相对 index.html（游戏根目录）解析。
  var BASE = "./enhancements/";
  var MANIFEST_URL = BASE + "manifest.json";
  var TAG = "[enhancements]";
  // manifest.categories 里的分组顺序，注册时交给雪花面板使用
  var CATEGORY_ORDER = [];

  function toUrl(fileName) {
    // 中文文件名必须编码成 UTF-8 百分号形式；顺带处理空格等特殊字符。
    return BASE + encodeURIComponent(fileName);
  }

  function fetchText(url) {
    // no-cache = 每次都向服务器校验（命中 304 时几乎零开销），避免改了脚本还跑旧内容。
    return fetch(url, { credentials: "same-origin", cache: "no-cache" }).then(function (res) {
      if (!res.ok) throw new Error("HTTP " + res.status + " " + url);
      return res.text();
    });
  }

  // 等待雪花 ScriptManager 就绪（它在 DOMContentLoaded 时创建）。
  function waitForManager(timeoutMs) {
    return new Promise(function (resolve, reject) {
      var start = Date.now();
      (function tick() {
        if (window.scriptManager && Array.isArray(window.scriptManager.scripts)) {
          resolve(window.scriptManager);
          return;
        }
        if (Date.now() - start > (timeoutMs || 20000)) {
          reject(new Error("scriptManager 未就绪（雪花未加载？）"));
          return;
        }
        setTimeout(tick, 200);
      })();
    });
  }

  var POPUP_SCRIPT_ID = "xyzw-block-login-popup";
  var POPUP_FLAG_KEY = "__block_login_popup_enabled";
  var POPUP_WS_KEY = "__ws_block_login_popup";

  /**
   * 按工作台窗口设置同步「屏蔽登录弹窗」脚本的启停。
   * - __ws_block_login_popup === "1"：启用并立即运行（首次加载时被禁用的也能跑起来）
   * - __ws_block_login_popup === "0"：停用（脚本自身也会在下一拍发现 flag=0 后清掉定时器）
   * - 没有该键：返回 0，不动（雪花面板手动开关优先）
   * @param {any} manager ScriptManager
   * @returns {number} 实际改动数（用于触发保存/重渲染）
   */
  function applyWindowSwitchOverrides(manager) {
    var flag = null;
    try {
      flag = localStorage.getItem(POPUP_WS_KEY);
    } catch (e) {}
    if (flag !== "1" && flag !== "0") return 0;

    var script = null;
    for (var i = 0; i < manager.scripts.length; i++) {
      if (manager.scripts[i] && manager.scripts[i].id === POPUP_SCRIPT_ID) {
        script = manager.scripts[i];
        break;
      }
    }
    if (!script) return 0;

    var want = flag === "1";
    var changed = 0;
    if (script.enabled !== want) {
      script.enabled = want;
      changed += 1;
    }
    try {
      localStorage.setItem(POPUP_FLAG_KEY, want ? "1" : "0");
    } catch (e) {}

    var active =
      manager.activeScripts && typeof manager.activeScripts.has === "function"
        ? manager.activeScripts.has(script.id)
        : false;

    if (want) {
      if (!active) {
        try {
          manager.runScript(script);
          if (manager.activeScripts && manager.activeScripts.add) {
            manager.activeScripts.add(script.id);
          }
          changed += 1;
          console.log(TAG, "窗口设置要求启用:", script.name);
        } catch (e) {
          console.warn(TAG, "启用屏蔽登录弹窗失败:", e);
        }
      }
    } else if (active) {
      try {
        manager.stopScript(script);
      } catch (e) {}
      try {
        if (manager.activeScripts && manager.activeScripts.delete) {
          manager.activeScripts.delete(script.id);
        }
      } catch (e) {}
      changed += 1;
      console.log(TAG, "窗口设置要求停用:", script.name);
    }
    return changed;
  }

  function applyToManager(manager, entries) {
    var nowIso = new Date().toISOString();
    // 分类展示顺序以 manifest.categories 为准（雪花 renderScriptList 会读这个字段）
    if (CATEGORY_ORDER.length) manager.enhancementCategories = CATEGORY_ORDER.slice();
    var added = 0;
    var refreshed = 0;
    var metaChanged = 0;

    entries.forEach(function (b) {
      var existing = null;
      for (var i = 0; i < manager.scripts.length; i++) {
        if (manager.scripts[i] && manager.scripts[i].id === b.id) {
          existing = manager.scripts[i];
          break;
        }
      }

      if (existing) {
        // 已登记：保留用户的开关状态；仅在脚本文件内容变化时刷新代码，不重复运行。
        if (b.code && existing.code !== b.code) {
          existing.code = b.code;
          existing.codeSize = b.code.length;
          refreshed++;
          console.log(TAG, "已更新脚本代码:", b.name);
        }
        // 名称 / 分类 / 描述以 manifest 为准，方便改文案后立刻看到
        if (b.name && existing.name !== b.name) {
          existing.name = b.name;
          metaChanged++;
        }
        if (b.category && existing.category !== b.category) {
          existing.category = b.category;
          metaChanged++;
        }
        if (b.description && existing.description !== b.description) {
          existing.description = b.description;
          existing.metadata = { name: b.name, description: b.description };
          metaChanged++;
        }
        return;
      }

      manager.scripts.push({
        id: b.id,
        name: b.name,
        category: b.category || "其他",
        version: b.version || "",
        author: "内置",
        fileName: b.file,
        code: b.code || "",
        enabled: b.defaultEnabled === true,
        description: b.description || "",
        metadata: { name: b.name, description: b.description || "" },
        createdAt: nowIso,
        iconHidden: false,
        codeSize: (b.code || "").length,
      });
      added++;
      console.log(TAG, "已注册（默认关闭）:", b.name);
    });

    // 多开工作台「窗口设置 → 屏蔽登录弹窗」：靠 __ws_block_login_popup=1/0 强制开/关本脚本；
    // 没有这个键时一律不动（保留雪花面板里的手动开关状态）。
    metaChanged += applyWindowSwitchOverrides(manager);

    if (!added && !refreshed && !metaChanged) return;

    try {
      if (typeof manager.saveScripts === "function") manager.saveScripts();
    } catch (e) {
      console.warn(TAG, "保存脚本失败:", e);
    }
    try {
      if (typeof manager.renderScriptList === "function") manager.renderScriptList();
    } catch (e) {
      console.warn(TAG, "渲染列表失败:", e);
    }
    console.log(
      TAG,
      "完成：新增 " + added + " 个，代码更新 " + refreshed + " 个，文案/分类更新 " + metaChanged + " 处"
    );
  }

  // 读取清单
  fetchText(MANIFEST_URL)
    .then(function (raw) {
      var data = JSON.parse(raw);
      var list = (data && data.scripts) || [];
      if (!list.length) throw new Error("manifest.json 里没有 scripts 条目");
      if (data && Array.isArray(data.categories)) {
        CATEGORY_ORDER = data.categories.filter(function (c) {
          return typeof c === "string" && c.trim();
        });
      }
      return list;
    })
    .then(function (list) {
      // 逐条拉取脚本源码；单个失败不影响其它，失败项仍注册（代码为空，避免列表缺项）。
      return Promise.all(
        list.map(function (b) {
          if (!b || !b.file) return Promise.resolve(null);
          var entry = {
            id: b.id || "xyzw-" + b.file.replace(/\.js$/i, ""),
            file: b.file.replace(/^.*[\\/]/, ""),
            name: b.name || b.file.replace(/\.js$/i, ""),
            category: b.category || "其他",
            description: b.description || "",
            version: b.version || "",
            defaultEnabled: b.defaultEnabled === true,
            code: "",
          };
          return fetchText(toUrl(entry.file))
            .then(function (code) {
              entry.code = code;
              return entry;
            })
            .catch(function (err) {
              console.warn(TAG, "读取脚本失败:", entry.file, err);
              return entry;
            });
        })
      );
    })
    .then(function (entries) {
      var valid = entries.filter(Boolean);
      return waitForManager(20000).then(function (manager) {
        applyToManager(manager, valid);
        // 调试用：控制台可看当前清单
        window.__XYZW_ENHANCEMENTS__ = valid;
      });
    })
    .catch(function (err) {
      console.warn(TAG, "初始化未完成:", err);
    });
})();
