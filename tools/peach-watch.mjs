/**
 * 蟠桃活动抓包观察器
 *
 * 用法（活动期间开着，边操作边看）：
 *   node tools/peach-watch.mjs                 # 盯今天的日志，只打印"新命令/可疑命令"
 *   node tools/peach-watch.mjs --all           # 所有帧都打印
 *   node tools/peach-watch.mjs --file render-backend/logs/frontend-2026-12-13.log
 *   node tools/peach-watch.mjs --kw 蟠桃,船,阵  # 自定义关键词
 *
 * 输出每帧：时间 方向 命令 关键字段摘要
 * 用途：活动里点「进入蟠桃页面 / 布阵 / 占船」时，立刻能看出对应的是哪条命令、带什么参数。
 */
import fs from "node:fs";
import path from "node:path";
import { g_utils } from "../src/utils/bonProtocol.js";

const args = process.argv.slice(2);
const take = (flag) => {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : null;
};

const showAll = args.includes("--all");
const fileArg = take("--file");
const kwArg = take("--kw");
const keywords = kwArg
  ? kwArg.split(",").map((s) => s.trim()).filter(Boolean)
  : ["peach", "tao", "boat", "ship", "form", "seat", "line", "阵", "船", "蟠桃"];

const LOG_DIR = path.resolve(process.cwd(), "render-backend", "logs");
const today = () => {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};
const file = fileArg
  ? path.resolve(process.cwd(), fileArg)
  : path.join(LOG_DIR, `frontend-${today()}.log`);

if (!fs.existsSync(file)) {
  console.error(`找不到日志文件: ${file}`);
  process.exit(1);
}

/** 历史上出现过的常规命令（这些默认不打印，避免刷屏） */
const COMMON = new Set(
  [
    "_sys/ack",
    "role_getroleinfo",
    "role_getroleinforesp",
    "syncresp",
    "system_newchatmessagenotify",
    "system_getservertimestamp",
    "system_getservertimestampresp",
    "mail_getlist",
    "mail_getlistresp",
    "matchteam_getroleteaminfo",
    "matchteam_getroleteaminforesp",
    "activity_get",
    "activity_getresp",
    "activity_warorderget",
    "activity_warordergetresp",
    "activity_warordertaskclaim",
    "activity_warorderclaimresp",
    "activity_claimsignreward",
    "activity_rewardresp",
    "role_getroleinfo",
    "equipment_quench",
    "equipment_quenchresp",
    "item_openpack",
    "item_openpackresp",
    "item_openboxresp",
    "beginnerbox_getinfo",
    "beginnerbox_getinforesp",
    "nmext_getinfo",
    "nmext_getinforesp",
    "nightmare_getroleinfo",
    "nightmare_getroleinforesp",
    "fight_startlevel",
    "fight_startlevelresp",
    "legion_getbattlefield",
    "legion_getbattlefieldresp",
    "apex_getroleinfo",
    "apex_getroleinforesp",
    "queue_getinfo",
    "queue_getinforesp",
  ].map((s) => s.replace(/resp$/, "")),
);

const seen = new Set();

function decodeLine(line) {
  let entry;
  try {
    entry = JSON.parse(line);
  } catch {
    return null;
  }
  const meta = entry?.meta;
  if (!meta || meta.kind !== "bin" || !meta.b64) return null;

  let msg;
  try {
    const silence = console.log;
    console.log = () => {};
    msg = g_utils.parse(new Uint8Array(Buffer.from(meta.b64, "base64")), "auto");
    console.log = silence;
  } catch {
    return null;
  }
  if (!msg) return null;

  let cmd = "";
  try {
    cmd = msg.cmd || msg.resp || "";
  } catch {
    cmd = "";
  }
  if (!cmd) {
    cmd = meta.dir === "in" ? "?" : "?";
  }

  let body = "";
  try {
    body = JSON.stringify(msg.rawData ?? {});
  } catch {
    body = "";
  }
  return {
    ts: String(entry.ts || "").slice(11, 19),
    dir: meta.dir || "?",
    cmd,
    body,
  };
}

function summarize(body, cmd) {
  if (!body || body === "{}") return "";
  // 只保留前 180 字符，够判断参数结构
  const text = body.length > 180 ? `${body.slice(0, 180)}…` : body;
  return text;
}

function matchesKeyword(cmd, body) {
  const hay = `${cmd} ${body}`.toLowerCase();
  return keywords.some((kw) => hay.includes(kw.toLowerCase()));
}

function report(frame) {
  const base = frame.cmd.replace(/resp$/, "");
  const known = COMMON.has(base) || COMMON.has(frame.cmd);
  const hit = matchesKeyword(frame.cmd, frame.body);
  if (!showAll && known && !hit) return;
  const flag = hit ? "★" : "·";
  const arrow = frame.dir === "out" ? "→" : "←";
  console.log(
    `${frame.ts} ${arrow} ${flag} ${frame.cmd}  ${summarize(frame.body, frame.cmd)}`,
  );
}

// 先扫一遍历史，把已出现过的命令记为 seen（避免重复刷"新命令"）
let offset = 0;
const size = fs.statSync(file).size;
const head = fs.readFileSync(file, { encoding: "utf8" });
for (const line of head.split("\n")) {
  if (!line.trim()) continue;
  const frame = decodeLine(line);
  if (frame) seen.add(frame.cmd.replace(/resp$/, ""));
}
offset = size;

console.log(`观察文件: ${file}`);
console.log(`关键词: ${keywords.join(", ")}`);
console.log(`已扫描历史帧, 已知命令 ${seen.size} 个；从现在开始监听……\n`);

fs.watchFile(file, { interval: 800 }, () => {
  let stat;
  try {
    stat = fs.statSync(file);
  } catch {
    return;
  }
  if (stat.size <= offset) return;
  const fd = fs.openSync(file, "r");
  const length = stat.size - offset;
  const buffer = Buffer.alloc(length);
  fs.readSync(fd, buffer, 0, length, offset);
  fs.closeSync(fd);
  offset = stat.size;
  for (const line of buffer.toString("utf8").split("\n")) {
    if (!line.trim()) continue;
    const frame = decodeLine(line);
    if (!frame) continue;
    const base = frame.cmd.replace(/resp$/, "");
    if (!seen.has(base)) {
      seen.add(base);
      console.log(`\n=== 新命令: ${frame.cmd} ===`);
    }
    report(frame);
  }
});
