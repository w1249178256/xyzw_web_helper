# XYZW Web Helper 开发约定

在仓库根目录工作。前端使用 Vue 3、Pinia 和 Vite，开发服务器默认监听 3000 端口。Node.js 版本见 `.nvmrc`，pnpm 版本见 `package.json` 的 `packageManager` 字段。首次安装和完整验收命令见 [README 快速开始](README.md#-快速开始)。

## 从任务到验证

1. 把需求写成可观察的结果。对于缺陷，先用现有测试或最短的页面操作复现，并记录输入和预期结果。
2. 从下表找到入口，阅读实际调用方和已有测试。修改对应模块，通过最接近该行为的测试缩短反馈周期。例如运行 `node --test test/fullBackup.test.js` 单独验证备份恢复。
3. 行为有变化时，用回归用例覆盖这个变化。协议和状态逻辑放在 `test/*.test.js`，可复用 `test/helpers/loadModule.js` 隔离浏览器或网络依赖。跨页面操作放在 `e2e/*.spec.js`，使用独立浏览器上下文和本地数据。
4. 交付前运行 `pnpm run harness:check`。失败时查看第一个失败步骤，修复后重跑该步骤和完整检查。浏览器失败时可用 `pnpm exec playwright show-trace <trace.zip>` 查看操作和页面快照。
5. 用 `git status --short` 和 `git diff` 核对改动。交付说明中写明行为变化、实际执行的检查及结果，对仍需真实账号验证的路径单独说明。

## 按改动定位

| 改动 | 实现入口 | 验证入口 |
| --- | --- | --- |
| 页面、路由与 Token 导入 | `src/router/index.js`、`src/views/TokenImport/`、`src/stores/tokenStore.ts` | `e2e/token-import.spec.js` |
| 本地备份与恢复 | `src/utils/fullBackup.js` | `test/fullBackup.test.js` |
| 协议编解码、连接和重连 | `src/utils/bonProtocol.js`、`src/utils/xyzwWebSocket.js` | `test/bonProtocol.test.js`、`test/webSocketLifecycle.test.js` |
| 日常任务与批量执行 | `src/utils/dailyTaskRunner.js`、`src/utils/dailyTaskState.js` | `test/dailyTaskRunner.test.js`、`test/batchDailyRun.test.js` |
| 游戏多开与存储隔离 | `src/utils/gameLauncher.js`、`public/game/multi-game-storage-bridge.js` | `test/gameLauncher.test.js`、`test/multiGameStorageBridge.test.js` |

更详细的模块说明见 [CLAUDE.md](CLAUDE.md)。`render-backend/` 是独立服务。默认验收覆盖本地前端和根目录的测试套件。请使用合成测试数据，真实游戏 Token、BIN 文件和账号备份应保留在本机。Vite 会生成路由、组件和自动导入的类型声明，出现差异时检查对应源文件。

## 安卓互通版 APK 参考样本

研究游戏接口或扩展网页版功能时，可对照《咸鱼之王》官方 Android 互通版，核对同一功能的字段含义、响应格式和错误处理。记录观察结果时注明 APK 版本，并用合成数据将已确认的行为写成网页版回归测试。

- 样本版本为 `0.36.0`（versionCode `186`），包名为 `com.hortor.games.xyzw`。[官方下载页](https://www.hortorcx.com/web-page/#/home?gameId=xyzwprod) · [该版本 APK 直链](https://xxz-xyzw-res.hortorgames.com/xyzw_android/20260924172834-android_0.36.0_Release_1278ee41.apk)
- 云工作区路径为 `/workspace/shared/downloads/xyzw-android-0.36.0.apk`。可用 `sha256sum` 核对样本，预期值为 `3629eac645790e71539acc1e98d9065651dd2a3ff69bd8f14b7e0b693578b920`。
