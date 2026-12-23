# VN Simulator V20.5.0 — 架构实施状态

## 1. 本版定位

V20.5.0 以 V20.4.0 为唯一代码基线，针对《游戏内容完整优化表》的 P5 财富/经济部分，先完成现有被动收益和物品出售的确定性结算与事务保护。没有重构无关系统，也没有宣称经济模块整体完成。

## 2. 本轮实际实现

| 功能 | V20.5.0 状态 | 实际范围 |
|---|---|---|
| 被动资产收益 | 完成本轮闭环 | 小时级连续应计、完整货币单位入账、小数结余持久保留；时间切片不改变累计收益 |
| 背包物品出售 | 完成本轮闭环 | 物品唯一背包持有、装备重复引用、估值与余额检查；75% 原比例；事务失败回退 |
| GameCommand | 经济命令接入 | 新增 `economy.item.sell`、`economy.income.settle` |
| DomainEvent | 使用 V20.4 机制 | 新经济命令通过既有提交观察器进入事件日志；回合提交/回退状态同步 |
| 存档兼容 | 向后兼容 | `incomeAccrualRemainder` 为可选字段；旧档缺失货币余额时按 0 结算；主角识别兼容稳定 ID/旧姓名指针；schema 21 不变 |
| UI | 完成出售交互保护 | 防止出售请求执行期间重复提交；失败不关闭详情页 |

## 3. 经济结算数据流

```text
Game time advance
       ↓
settlePassiveIncome(assets, elapsedHours)
       ↓
credited whole currency + fractional remainder
       ↓
economy.income.settle GameCommand
       ↓
CharacterStore update + DomainEventJournal
       ↓
Turn snapshot commit / rollback
```

```text
Sell button
     ↓
beginTurnTransaction
     ↓
validate protagonist / inventory ownership / no equipped duplicate
     ↓
calculateItemSaleSettlement (existing 75% policy)
     ↓
economy.item.sell GameCommand
     ├─ update protagonist currency
     └─ remove inventory item
     ↓
commit snapshot and DomainEvent status
     ↓
UI closes only on success
```

所有写入仍基于 V20.4 的多 Store + GameCommand + 回合快照架构，不代表所有 Store 已成为单一物理 ACID 数据库。出售事务发生异常时由既有完整回合快照恢复参与 Store。

## 4. 本版明确不涉及的领域

- 没有修改 Character.affinities、RelationEdge、关系同步/计算/映射；
- 没有修改剧情与情爱模式规则、提示词、验证器、状态卡和交互面板；
- 没有新增两套关系数据；
- 没有把股票持仓、工资、企业经营、商店购买、房地产交易或市场波动伪装成已完成；
- 没有修改战斗公式、技能/功法、NPC 调度规则或世界事件处理。

## 5. 验收状态

- 五组 `npm test` 通过；
- V20.5 纯领域经济模块严格类型检查通过；
- 93 个非声明 TS/TSX 源文件语法转译无诊断；
- 13 个关系/双模式/成人域保护文件相对 V20.4.0 SHA-256 全部一致；
- 安装 ZIP 通过完整性检查，干净解压后测试通过；
- 完整类型检查、Vite 构建、Windows/browser/AI E2E 未通过/未验证：npm registry DNS `EAI_AGAIN` 导致依赖无法安装，当前环境没有 Vite/React/Zustand 依赖树。

## 6. 下一轮建议

1. 首先获得 npm 依赖访问并完成完整 typecheck/build/Windows/browser 验收；
2. 将经济交易、资产所有权与交易流水扩展为购买、出售、工资与周期收益；
3. 继续严格推进技能书学习、技能掌握、功法学习/激活和完整回合战斗；
4. 将 NPC 周日程从当前时点投影扩展为跨时间段事件补算，再增加可验证的职业/势力/经济自主行动。
