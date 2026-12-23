# VN Simulator V20.73.72.2 — LCSE Archive Staging & Migration Integrity

## 版本定位

本版本基于 `V20.73.72.1 — LCSE Generation Archive & AB Root Repair`，不是重建游戏底层，也不改变双模式、叙事规则、NPC 决策优先级、WorldTick 节奏或既有领域规则。它继续收敛上一版发现的档案生命周期缺口：完整档案导入和 v1 单数组历史迁移仍可能产生一次性大 IndexedDB 写入；同时修复不可变追加页模型与 `pageCount` 校验之间的冲突。

## 本轮明确修复

### 1. 修正 append-only Generation 页数不变量

一个 Generation 的每次追加批次都生成不可变页，不会回写上一批的未满页。例如先追加 3 条，再追加 1 条，合法结构就是两页，而不是一页。旧校验要求 `pageCount === ceil(localCount / 16)`，会错误拒绝后续合法提交。

现在约束为：

- `localCount === 0` 当且仅当 `pageCount === 0`；
- `ceil(localCount / 16) <= pageCount <= localCount`；
- 仍校验尾页范围、页正文、序列索引和 Generation 游标的一致性。

这样校验与真实不可变追加语义一致，不需要为了满足校验而改写历史页。

### 2. 独立完整档案导入：分块暂存、回读、最终 CAS 发布

不再把所有正文页和所有二级索引集中到一次大型 `storageWrites` 中。

1. 读取当前 manifest 原始值，作为最终 compare-and-swap 的预期值。
2. 创建新的、尚不可达的 sealed Generation。
3. 每个正文页独立写入；该页索引分为每批最多 500 个键的 IndexedDB 事务。
4. 每页写完后从 IndexedDB 重新读取正文与序列/场景索引，并校验 ID 与内容 hash。
5. 所有页完成后，只把 Generation 状态变为 active，并在最终世界存档替换事务中提交活动 manifest 与全部游戏存档键。
6. 中途失败或最终 CAS 失败时，只清理本次创建、从未发布的 Generation；旧活动指针和历史槽位不动。

### 3. 旧版 v1 单数组历史迁移：同样采用分阶段写入

保留旧 v1 原始 manifest 作为迁移期间的唯一权威入口。迁移将历史逐页写入新 Generation、分批写索引、逐页回读。只有全部阶段成功后，才以旧 manifest 原始字节为 CAS 条件切换为 v2 manifest。失败时删除本次暂存 Generation，旧 v1 字节保持不变，可在下次启动重试。

旧 v1 原始值本身是单个 JSON 数组，因此首次迁移仍必须解析这份旧 JSON；但新页和索引不再合并成单个大写事务。

### 4. 清理边界和并发失败语义

新增 `idbDeleteManyUnmirrored()`，仅允许物理删除经过白名单确认的 IndexedDB-only 内部键，每批最多 500 个，不创建无意义的 tombstone。其用途严格限定于清理由本次失败导入/迁移生成的未发布数据；它不是通用历史 GC。任何可能被保存槽位、回合快照或备份引用的旧 Generation 均不自动删除。

### 5. 测试入口和版本登记

新增归档导入、旧版迁移两组集成测试，并加入 `npm test` 聚合流程。相关测试优先从项目依赖解析 TypeScript，保留当前测试环境兼容回退路径。

## 关键不变量

- 历史正文页不可变；正常追加不重写旧页。
- 活动世界只能通过 manifest CAS 选择一个完整 Generation。
- 暂存的完整档案在最终 CAS 前不可从活动指针读取。
- 失败的导入不能让旧世界指向半份档案。
- 旧版 v1 迁移失败不能覆盖唯一旧历史。
- 保存槽位只引用不可变 Generation；槽位引用和回合快照引用不因新一轮追加而漂移。
- NPC 常规 WorldTick 不加载完整历史正文；证据检索按 ID/角色/世界时间/来源引用进行有界读取。
- 故障清理仅触及本次未发布的 Generation，不做尚无完整引用图依据的全局 GC。

## L0–L7 现状边界

本版本不宣称完成完整八层 LCSE 架构：

- **L0**：已有共同命令边界，在 GameCommand 权威执行前/后检查结构合法性与结果对应；它是渐进落地的基础，不是完整通用元逻辑运算引擎。
- **L1**：已有部分 Character 身份、结构契约和版本化对象能力；尚未统一覆盖 Item、Location、Organization、Market 等所有结构对象。
- **L2**：已有命令、约束、证据和执行边界；完整统一 Structural Operator / P(S) / P_exec / P_task 内核未完成。
- **L3**：GoalContract、EventTask、TransitionSpecification、NPC ThinkGraph 等已有部分真实流程，但尚未形成所有领域共用的完整事态编译链。
- **L4**：已有 RuleProtocol、部分执行后检查/身份与风险边界；统一 SIR、独立 Checker、Permit 的全领域签核仍是后续工作。
- **L5**：Character、关系、战斗、经济、职业等原有领域服务继续保留为权威规则执行者。
- **L6**：GameCommand、DomainEvent、TurnTransaction、回读、持久化、恢复和本轮归档 Generation 的一致性已有较多实现，但未达到真实浏览器多标签端到端证明。
- **L7**：NPC WorldTick、自主行动、叙事和 UI 既有路径保留；完整持续世界模拟与所有投影仍在演进。

LCSE 中间件仍应通过游戏 Adapter 接入，不能把其尚未签核的通用字段直接解释为 VN Simulator 领域事实，也不得绕过领域权威服务写 Store。

## 明确未处理/运行边界

- 浏览器进程在暂存阶段被强制终止，可能留下从未发布的孤儿页/Generation 数据。由于目前尚未有覆盖所有世界槽位、回合快照、备份及恢复点的完整 reachability ledger，本版本不冒险执行全局 GC；活动世界仍只指向旧 manifest，不会读到半份暂存数据。未来需在建立完整引用图和有 fencing 的暂存租约后再做安全回收。
- 旧 v1 单数组迁移的原始 JSON 解析阶段仍需将旧 blob 读入内存；它只发生一次，后续运行不再重复迁移。
- 本地容器未安装 Vite 和完整应用依赖，故 `npm run build` 与全项目 `npm run typecheck` 无法在此环境完成；详见本版本验收报告。针对性 TypeScript 编译、TS/TSX 语法扫描及回归测试可用。
- 未在真实浏览器 IndexedDB、Windows 安装包和实际用户存档上完成 E2E。不得将测试桩通过描述为真实运行环境认证。

## 本轮没有改变的游戏机制

双模式分流、规则验证/提示语义、叙事修复边界、NPC 目标优先级、ThinkGraph、WorldTick 调度节奏、战斗数值/结算、修炼、工资、交易、物品所有权、关系和组织领域规则均不在本轮改动范围。归档新增的场景参与者、世界时间和来源引用仅用于历史索引与追溯，不会成为领域事实，也不会授权 NPC 或叙事绕开权威服务执行。
