# 蟠桃活动（协议名 payload / 运镖）抓包记录

> 来源：2026-12-13 20:00 场次实测，日志 `render-backend/logs/frontend-2026-12-13.log`，
> 用 `tools/decode-frontend-ws.mjs` 解码。以下字段均为真实报文。

## 一、阶段与战场

```json
// 请求：legion_getpayloadbf  {}
// 回执：
{ "info": {
    "phase": "261213",
    "signupStartTime": 1797120000,
    "signupEndTime": 1797156000,
    "readyTime": 1797162900,
    "startTime": 1797163200,
    "endTime": 1797165000,
    "bfId": "261213:6195",
    "sid": "…"
} }
```

- `phase` = 当天日期（261213）
- `bfId` = `phase:xxx`，每场一个
- 时间线：报名窗口 → ready（进场布置） → start（开打） → end

## 二、进场与布阵

```json
// 进场
payload_enterbf  { "bfId": "261213:6195" }
// 回执 payload_enterbfresp 里的 bf：
//   id / state / mapId / readyTime / openTime / endTime
//   legions（各军团） / roles（场上角色） / roleIds（legionId_roleId → 0）
//   carMap / nextCarTimes / changeCarPathCDMap / itemMap / nextItemRefreshTime
//   battleMap / nextResurrectTime / noResurrect / refLegionId
```

```json
// 布阵（5 个位置 = 5 个 heroId）
payload_setbattleteam {
  "bfId": "261213:6195",
  "battleTeam": { "0": 116, "1": 107, "2": 112, "3": 104, "4": 106 },
  "lordWeaponId": 2,
  "petUId": "218-xp2"
}
// 回执：{"bf":{"roles":{"441059007":{"state":"idle","petUId":"35-zF7"}}},"roleId":441059007,…}
```

- `battleTeam` 的值是**角色（英雄）ID**，不是账号 ID
- 查询别人阵容：`payload_getteaminfo {bfId, roleId}` → `teamInfo.{0..4}.heroId / power / level …`

## 三、车（船）系统

```json
// 刷车推送
payload_gencarnotify {
  "bf": { "carMap": { "1": {
      "id": 1,
      "position": { "x": 20, "y": 15 },
      "pathId": 2,
      "progress": 0,
      "beginTime": 1797163215085, "endTime": 1797163227085,
      "memberMap": {},            // 车上的人：roleId → 上车时间戳（null 表示空位）
      "scoreSpeed": 0, "score": 0,
      "state": "normal",
      "belongLegionId": 0,        // 0 = 未归属；否则被某军团占据
      "carItemId": 0
  } } },
  "bfId": "261213:6195"
}
```

```json
// 车行进推送（约每 1s）
payload_carmovenotify { "bf": { "carMap": { "1": {
  "position": { "x": 21, "y": 15 },
  "beginTime": 1797163227086, "endTime": 1797163239086
} } }, "bfId": "…", "carId": 1, "itemId": 0 }
```

```json
// 车归属/积分同步
payload_synccarnotify {
  "bf": {
    "roles": { "207154196": { "robCarCnt": 1 }, … },       // robCarCnt = 抢了几次车
    "carMap": { "1": { "score": -60015, "scoreBeginTime": 1797163241307,
                       "belongLegionId": 394093 } }
  }, "bfId": "…" }
```

要点：

- 车**定期刷出**（`nextCarTimes` 给出下一次时间），位置与 `pathId` 不固定
- 车沿路径移动，`progress` 0→1
- **上车 = 走到车所在格**，车上的人在 `memberMap` 里
- `belongLegionId` 表示车当前归哪个军团计分

## 四、移动 / 上车

```json
payload_startmarch {
  "bfId": "261213:6195",
  "carId": 0,                       // 0 = 自由移动；>0 = 去上这辆车
  "path": [ {"x":22,"y":10}, {"x":21,"y":10}, {"x":20,"y":11},
            {"x":19,"y":11}, {"x":18,"y":12}, {"x":18,"y":13}, {"x":19,"y":13} ]
}
// 回执 payload_startmarchresp：{"bf":{"roles":{"89093640":{"state":"march"}}},"marchId":1,…}
```

- `path` 是**客户端寻路出来的完整格子序列**，前进方向允许 `(-1,0) (0,+1) (+1,0) (±1,±1)` 等组合
- 路上会持续推 `payload_endmarchnotify`（逐格位置 + tileDataMap 全量）

## 五、战斗

```json
// 主动攻击某人
payload_startbattle { "bfId": "261213:6195", "targetId": 207154196 }
// 回执 payload_startbattleresp：{"bf":{"roles":{"88983360":{"state":"combat","battleId":1}, …}},…}

// 战斗结算
payload_endbattlenotify {
  "bf": { "roles": {
      "88983360": { "state":"idle", "winCnt":1, "energy":95, "conKill":1, "mCK":1, "battleId":0 },
      "593655023": { "state":"die", "dieCnt":1, "energy":95, "battleId":0 } } },
  "leftRoleId": 88983360, "rightRoleId": 593655023, "winId": 88983360 }
```

## 六、其它

| 命令 | 用途 |
|---|---|
| `payload_ping {bfId}` | 心跳，约 10s 一次（无回执） |
| `payload_useitem {bfId, carId}` | 对某辆车使用道具（`itemMap` 里的 `itemId`） |
| `payload_itemrefreshnotify` | 地图刷道具：`itemMap: {"15_6": 5}` → 坐标 `15,6` 上刷了 5 号道具 |
| `legion_payloadsignup {}` | 报名 |
| `legion_claimpayloadtask {taskId}` | 运镖任务领奖 |
| `rob_getinfo {}` | 另一个玩法（夺宝/抢），字段与本活动无关 |

## 七、批量占船需要解决的两件事

1. **路径**：`startmarch` 要完整格子序列。当前样本是从 `(22,10)` 到车 `(20,15)` 的 7 格路径。
   批量需要知道地图地形（哪些格不能走）。目前只有 `tileDataMap`（只包含被占用的格），
   没有地形全量数据 —— 需要下一次实测「发一个 2 点 path 看服务器是否接受」。
2. **布阵**：`battleTeam` 是每个号自己的 5 个 heroId，批量时要逐个号读自身阵容
   （`payload_getteaminfo` 能否查自己还需验证），否则沿用服务器上次阵容。

## 八、下一步（待实测确认）

- 实测 A：`startmarch` 只传起点+终点两个点，服务器是否自动补全路径
- 实测 B：`payload_getteaminfo {bfId, roleId: 自己}` 是否返回自己的阵容
- 实测 C：不布阵直接 `startmarch`，是否使用上次阵容

---

# 玩法机制分析

## 1. 一局的完整流程

```
报名（signupStartTime ~ signupEndTime）
   ↓
准备（readyTime ~ startTime）：进战场 payload_enterbf、布阵 payload_setbattleteam
   ↓
开打（startTime ~ endTime）：
   车按 nextCarTimes 间隔刷出 → 各军团的人走格子上车 → 车按 pathId 沿路前进
   车上的人持续给所属军团累积 score；敌对军团可以发起 startbattle 把车上人打下去
   ↓
结算（endTime 之后）：军团积分排名 → 对应奖励
```

## 2. 计分模型（从报文推断）

- `carMap[id].score` 是**这辆车给所属军团贡献的积分**，随车行进按 `scoreSpeed` 变化
- `belongLegionId` 决定这辆车的分记在谁头上；0 表示还没被任何军团占据
- 观察到的样本：`score: -60015 → -62120`、`scoreSpeed: -4`，说明**积分可以为负**
  （被敌方占据、或车上人被打掉时倒扣），不是单纯累加
- `roles[roleId].robCarCnt` 记录该角色抢过几辆车；`winCnt / conKill / dieCnt` 是战斗统计
- `energy`（样本 95）在死亡后下降，推测与复活/行动次数相关（`nextResurrectTime`）

结论：**这玩法的核心不是"占位一次就完"，而是持续护车/抢车**。占上之后还要能守住，
否则分会被对方打回去。

## 3. 车与地图

- 车不是固定点，而是**按时间刷出（`nextCarTimes` 数组给未来几辆的时间点）**
- 每辆车有 `position` 和 `pathId`，沿预设路径移动，`progress` 从 0 到 1
- 地图是格子坐标（`"x_y"`），角色移动靠 `path` 数组（逐格）
- `tileDataMap` 只推送**被占用的格子**（谁站在哪、哪辆车在哪），不含地形全量
- 道具会刷新在格子上（`itemMap: {"15_6": 5}`），用 `payload_useitem {bfId, carId}` 作用于车

## 4. 为什么"布阵"必须在这活动里做

`battleTeam` 的 5 个位置对应 5 个出战英雄（heroId），而不是账号。
战场打架用的是这套阵容，且 `lordWeaponId / petUId` 也一起提交 ——
也就是说**进场时的阵容 = 打架时的阵容**，改布阵要在 `ready` 阶段完成。

## 5. 批量自动化的可行性评估

| 环节 | 可行性 | 依据 / 缺口 |
|---|---|---|
| 报名 | ✅ 高 | `legion_payloadsignup {}` 无参，幂等 |
| 进战场 | ✅ 高 | `payload_enterbf {bfId}`，一次成功即可 |
| 自动布阵 | ⚠️ 中 | 需要每个号自己的 5 个 heroId；`battleTeam` 结构已知，但"查自己阵容"的接口未验证 |
| 选车 | ✅ 高 | `gencarnotify / carmove / synccarnotify` 推送里带完整 `carMap`，本地累积即可 |
| 移动到车 | ⚠️ 中 | `path` 是完整格子序列；能否只发起点+终点未知（实测 A） |
| 攻击 | ✅ 高 | `payload_startbattle {bfId, targetId}` 参数极简 |
| 持续护车 | ❌ 低（本期不做） | 车会移动、人会死、分会变，需要实时决策循环 |

结论：**"批量上车"容易，"批量守住"很难**。
建议第一期只做「进战场 → 布阵 → 上车 → 记录结果」，不做实时对抗决策。

## 6. 风险点

- **死亡惩罚**：`state: die` + `energy` 下降，盲打可能把号打废，攻击逻辑要能关
- **负分**：积分可为负，上车不等于加分，被敌方占车反而扣分
- **路径校验**：如果服务器严格校验逐格相邻，错误的 `path` 会直接失败（甚至可能被判定异常）
- **心跳**：`payload_ping` 约 10s 一次，批量连接若不复用心跳可能被踢出战场
- **时间段强约束**：`signup / ready / start / end` 四个时间点错过就没有意义，
  批量任务必须先读 `legion_getpayloadbf` 再决定做什么

## 7. 后续开发清单（按依赖顺序）

1. 下一场实测 A/B/C 三个未知点（见上节"待实测确认"）
2. 若 A 成立（2 点 path 可用）→ 批量上车逻辑极简，直接实现
3. 若 A 不成立 → 需要地形数据：从 `endmarchnotify` 的 `tileDataMap` 逐步反推可走格，
   或抓一次完整路径做模板复用
4. 布阵：优先确认能否查自己阵容；不行就让用户预先在游戏里排好一次，批量沿用
5. 交互设计：批量面板只做「报名 / 进场 / 布阵 / 上车」四个开关 + 选车策略 + 攻击开关（默认关）
6. 结果汇总：每号记录 `进场状态 / 阵营 / 上车 carId / 是否成功 / 死亡次数`
