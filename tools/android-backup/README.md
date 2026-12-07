# 从 Android 备份生成 BIN

如果已有自己的咸鱼之王 Android 应用数据备份，可以在电脑上直接转换。脚本支持 ZIP 和已解压目录。多账号 ZIP 可以直接读取，无需先解压游戏资源。

## 使用

准备 Python 3.9+、Node.js 24 和 pnpm。下载完整项目，在项目根目录安装一次依赖。

```sh
pnpm install
```

以下命令任选一条。把输入路径换成自己的备份，输出路径指定一个新目录。Windows 可将 `python3` 换成 `py -3`。

```sh
# 多账号 ZIP
python3 tools/android-backup/convert.py backup.zip ./bins

# 已解压的备份，也可以直接指定其中一个账号目录
python3 tools/android-backup/convert.py ./backup ./bins

# 单账号指定内部 serverId
python3 tools/android-backup/convert.py ./backup/0 ./other-bins --server-id 12345
```

终端会列出每个配置文件对应的输出文件和服号。在网页的 Token 导入页面选择 BIN 导入，选中生成的 `account-0.bin`、`account-1.bin` 等文件。编号按配置路径排序，从 0 开始。

## 转换过程

1. 脚本在备份中查找 `shared_prefs/XY_SP_CONFIG_FILE.xml`。例如多开备份中的路径可能是 `app_split/com.hortor.games.xyzw/0/shared_prefs/XY_SP_CONFIG_FILE.xml`。
2. 从同一条 `userinfo` 记录读取 `encryptCombUser`、`timestamp` 和 `sign`。如果缺少字段，请重新导出已登录的应用数据。
3. 从同账号的 `databases/jsb.sqlite` 中读取 `data` 表的 `serverId`。缺少数据库或服号时填 `0`。一个账号有多个角色时，默认输出一份 BIN。要指定角色，可单独转换该账号并传入对应的内部服号。
4. 使用 `hortor / mix` 登录参数和项目的 `g_utils.encode(payload, "lx")` 生成 BIN。

安装依赖后可离线转换。备份和 BIN 都含登录凭据，请保存在本地，反馈问题时只提供脱敏后的目录结构和错误信息。

开发者可在项目根目录运行 `python3 tools/android-backup/test_convert.py`，用虚构数据检查生成结果能否被项目解析器读回。
