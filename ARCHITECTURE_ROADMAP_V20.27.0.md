# V20.27.0 技术架构路线图

## 已落地的本轮架构约束

- 世界增量先通过纯领域规则 `mergeWorldGraphAdditions` 完成预检。
- CountryId 为身份，Country.name 为显示数据；同名不同 ID 可共存。
- 重放/冲突规则在任何 Store 写入前判定。
- Country/City/Faction 图谱合并完成后统一规范化；嵌套 ID 冲突整批拒绝。
- 最终状态依旧通过 `useWorldStore._internal_setCountries` → `world.countries.set` GameCommand → 父快照事务提交。

## 维持的长期结构目标

1. Game Domain Kernel 是唯一权威；React/Zustand 逐步降级为投影层。
2. AI 仅产生 ActionProposal/世界候选；程序负责身份、规则、数值和最终提交。
3. WorldContextSnapshot/EntityVersion 用于拒绝过期候选。
4. GameClock、NPC Scheduler、事件调度必须共享一个可验证时间基准。
5. 数据库状态、DomainEventJournal 和 Snapshot 保持可恢复一致；失败必须 rollback/compensate。

## 尚未达成的架构验收

- Character.location 尚为名称型 Location；需迁移 CountryId/CityId 并保持旧档读取兼容。
- 世界移动/势力归属/角色驻地及 NPC 日程尚未形成统一领域命令集合。
- P1-B 所有调用点 parent transaction provenance 尚未全量完成。
- 浏览器多标签/崩溃/配额和 Windows E2E 未验证。
- LCSE/AI Semantic Engine 完整接入、完整动态市场与 NPC 真实行动均未在本版宣称完成。
