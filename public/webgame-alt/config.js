/**
 * 自建客户端运行时配置（放在 index.html 最前面加载）
 *
 * 改这里就能切换行为，不需要动业务脚本：
 *   skipH5Auth      是否跳过官方 H5 授权验证（本地没有官方后端时必须 true）
 *                   设为 false 会走原生 session-gate 流程，需要真实 /api/h5 后端
 *   groupSize       多开工作台「单标签页最多开几个窗口」（默认 3）
 *   autoHidePanel   游戏页账号面板登录成功后是否自动收起
 *
 * 还支持两种临时覆盖（不用改文件）：
 *   - URL：?auth=1 强制开启验证 / ?auth=0 强制跳过
 *   - 控制台：localStorage.setItem('alt_config_override', JSON.stringify({skipH5Auth:false}))
 */
(function initAltConfig(root) {
  "use strict";

  var defaults = {
    skipH5Auth: true,
    groupSize: 3,
    autoHidePanel: false,
  };

  var overrides = {};
  try {
    var raw = root.localStorage.getItem("alt_config_override");
    if (raw) overrides = JSON.parse(raw) || {};
  } catch (e) {
    overrides = {};
  }

  var params = new URLSearchParams(root.location.search);
  if (params.has("auth")) {
    overrides.skipH5Auth = params.get("auth") !== "1";
  }
  if (params.has("group")) {
    var groupSize = Number(params.get("group"));
    if (groupSize > 0) overrides.groupSize = groupSize;
  }

  root.ALT_CONFIG = Object.assign({}, defaults, overrides);
})(window);
