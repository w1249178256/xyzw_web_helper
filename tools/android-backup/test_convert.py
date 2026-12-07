"""Exercise the CLI with synthetic Android backups and the project's BIN reader."""

import json
from pathlib import Path
import sqlite3
import subprocess
import sys
import tempfile
import unittest
import zipfile

HERE = Path(__file__).resolve().parent
CONFIG = "shared_prefs/XY_SP_CONFIG_FILE.xml"


def config(label):
    info = dict(encryptCombUser=label * 256, timestamp=1700000000, sign="test-sign")
    return f'<map><string name="userinfo">{json.dumps(info)}</string></map>'


def decode(path):
    script = """
        import { g_utils } from './src/utils/bonProtocol.js';
        import { readFileSync } from 'node:fs';
        const message = g_utils.parse(Uint8Array.from(readFileSync(0)).buffer);
        console.log(JSON.stringify(message.getData() || message._raw));
    """
    return json.loads(
        subprocess.check_output(
            ["node", "--input-type=module", "-e", script],
            cwd=HERE.parents[1],
            input=path.read_bytes(),
        )
    )


class BackupTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.output = self.root / "bins"

    def cli(self, source, *args, success=True):
        result = subprocess.run(
            [sys.executable, HERE / "convert.py", source, self.output, *args],
            capture_output=True,
        )
        self.assertEqual(result.returncode == 0, success, result.stderr)
        return result

    def test_zip_matches_each_database_to_its_own_account(self):
        db = self.root / "jsb.sqlite"
        conn = sqlite3.connect(db)
        conn.executescript(
            "CREATE TABLE data(key, value); INSERT INTO data VALUES ('serverId','12345');"
        )
        conn.close()
        archive = self.root / "backup.zip"
        with zipfile.ZipFile(archive, "w", zipfile.ZIP_DEFLATED) as z:
            z.writestr("app/1/" + CONFIG, config("b"))
            z.write(db, "app/1/databases/jsb.sqlite")
            z.writestr("app/0/" + CONFIG, config("a"))
        self.cli(archive, "--server-id", "42", success=False)
        self.assertFalse(self.output.exists())
        result = self.cli(archive)
        self.assertNotIn(b"test-sign", result.stdout + result.stderr)
        for index, (label, server) in enumerate([("a", 0), ("b", 12345)]):
            payload = decode(self.output / f"account-{index}.bin")
            self.assertEqual(
                payload,
                dict(
                    platform="hortor",
                    platformExt="mix",
                    serverId=server,
                    scene=0,
                    referrerInfo="",
                    info=dict(
                        encryptCombUser=label * 256,
                        timestamp=1700000000,
                        sign="test-sign",
                    ),
                ),
            )

    def test_directory_override_and_no_overwrite(self):
        path = self.root / CONFIG
        path.parent.mkdir()
        path.write_text(config("x"), encoding="utf-8")
        self.cli(self.root, "--server-id", "42")
        self.cli(self.root, success=False)
        self.assertEqual(decode(self.output / "account-0.bin")["serverId"], 42)

    def test_invalid_second_account_leaves_no_partial_output(self):
        archive = self.root / "backup.zip"
        with zipfile.ZipFile(archive, "w") as z:
            z.writestr("0/" + CONFIG, config("x"))
            z.writestr("1/" + CONFIG, "<map/>")
        self.cli(archive, success=False)
        self.assertFalse(self.output.exists())


if __name__ == "__main__":
    unittest.main()
