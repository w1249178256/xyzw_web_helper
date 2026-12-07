"""将本人的咸鱼之王 Android 备份离线转换为可导入的 BIN 文件。"""

import argparse
from contextlib import ExitStack, nullcontext
import json
import os
from pathlib import Path
import sqlite3
import subprocess
import tempfile
import xml.etree.ElementTree as ET
import zipfile

CONFIG = "shared_prefs/XY_SP_CONFIG_FILE.xml"
DATABASE = "databases/jsb.sqlite"
ENCODER = Path(__file__).with_name("encode-bin.mjs")


def read_member(archive, name):
    if archive.getinfo(name).file_size > 64 * 1024 * 1024:
        raise ValueError(f"配置或数据库超过 64 MiB，请单独检查 {name}")
    return archive.read(name)


def accounts(source, archive):
    """只读取配置和数据库。输出编号由本地生成，ZIP 中的路径只用于查找。"""
    if archive is not None:
        names = set(archive.namelist())
        configs = sorted(n for n in names if n == CONFIG or n.endswith("/" + CONFIG))
        for name in configs:
            db = name[: -len(CONFIG)] + DATABASE
            database = read_member(archive, db) if db in names else None
            yield name, read_member(archive, name), database
    else:
        for path in sorted(source.rglob("XY_SP_CONFIG_FILE.xml")):
            if path.parent.name != "shared_prefs":
                continue
            db = path.parent.parent / DATABASE
            database = db.read_bytes() if db.is_file() else None
            yield str(path.relative_to(source)), path.read_bytes(), database


def stored_server(database):
    if database is None:
        return 0
    with tempfile.TemporaryDirectory() as directory:
        path = Path(directory) / "jsb.sqlite"
        path.write_bytes(database)
        connection = sqlite3.connect(path.as_uri() + "?mode=ro&immutable=1", uri=True)
        try:
            connection.execute("PRAGMA trusted_schema=OFF")
            row = connection.execute(
                "SELECT value FROM data WHERE key = ?", ("serverId",)
            ).fetchone()
        finally:
            connection.close()
    return int(row[0]) if row and row[0] else 0


def login_info(xml):
    raw = ET.fromstring(xml).findtext("./string[@name='userinfo']")
    try:
        user = json.loads(raw)
        encrypted = user["encryptCombUser"]
        sign = user["sign"]
        timestamp = int(user["timestamp"])
        if not all(isinstance(v, str) and v.strip() for v in (encrypted, sign)):
            raise ValueError
        if not 0 < timestamp <= 0x7FFFFFFF:
            raise ValueError
    except (KeyError, TypeError, ValueError, OverflowError):
        raise ValueError(
            "userinfo 缺少有效的 encryptCombUser、timestamp 或 sign"
        ) from None
    return dict(encryptCombUser=encrypted, timestamp=timestamp, sign=sign)


def convert(source, output, override):
    if output.exists():
        raise ValueError("输出目录已存在，请指定新目录")
    results = []
    with nullcontext(None) if source.is_dir() else zipfile.ZipFile(source) as archive:
        for name, xml, database in accounts(source, archive):
            try:
                info = login_info(xml)
            except ValueError as error:
                raise ValueError(f"{name}: {error}") from None
            server = stored_server(database) if override is None else override
            if not 0 <= server <= 0x7FFFFFFF:
                raise ValueError("serverId 超出范围")
            payload = dict(
                platform="hortor",
                platformExt="mix",
                info=info,
                serverId=server,
                scene=0,
                referrerInfo="",
            )
            # 用标准输入传递登录信息，避免凭据出现在进程参数中。
            result = subprocess.run(
                ["node", str(ENCODER)],
                input=json.dumps(payload).encode(),
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
            )
            if result.returncode or not result.stdout.startswith(b"pl"):
                raise ValueError(
                    "BIN 编码失败，请检查 Node.js 并在项目根目录运行 pnpm install"
                )
            results.append((name, server, result.stdout))
    if not results:
        raise ValueError("未找到 " + CONFIG)
    if override is not None and len(results) != 1:
        raise ValueError("--server-id 仅适用于单账号备份，请指定对应账号目录")

    with ExitStack() as rollback:
        output.mkdir(mode=0o700, parents=True)
        rollback.callback(output.rmdir)
        for index, (_, _, data) in enumerate(results):
            path = output / f"account-{index}.bin"
            with open(
                path, "xb", opener=lambda p, flags: os.open(p, flags, 0o600)
            ) as stream:
                rollback.callback(path.unlink)
                stream.write(data)
        rollback.pop_all()
    for index, (name, server, _) in enumerate(results):
        path = output / f"account-{index}.bin"
        print(f"{name} -> {path} (serverId={server})")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path, help="ZIP 文件或已解压的目录")
    parser.add_argument("output", type=Path, help="新建的输出目录")
    parser.add_argument("--server-id", type=int, help="单账号指定内部 serverId")
    args = parser.parse_args()
    try:
        convert(args.source, args.output, args.server_id)
    except (
        OSError,
        ValueError,
        RuntimeError,
        sqlite3.Error,
        ET.ParseError,
        zipfile.BadZipFile,
    ) as error:
        parser.error(str(error))


if __name__ == "__main__":
    main()
