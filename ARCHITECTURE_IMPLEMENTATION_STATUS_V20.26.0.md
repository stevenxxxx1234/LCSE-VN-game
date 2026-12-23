# V20.26.0 架构实施状态

| 领域 | 当前状态 | V20.26 证据 / 限制 |
|---|---|---|
| GameCommand / 稳定身份 | 部分完成 | ECS 旧档确定性 ID；角色 upsert 按 CharacterId，不再姓名复用 |
| P1-A 旧档迁移 | 部分审计完成 | NPC 个人背包姓名键迁移、主人唯一性、所有权冲突检查、主角背包隔离、snapshot preflight；其它 Store/import/export 仍待覆盖 |
| P1-B Character | 部分完成 | 所有低层 CharacterStore 同步写入口要求 parent snapshot；手动和 AI 资料修改 CharacterId-first；仍需证明全部 call sites 的 parent transaction provenance |
| P1-B GameClock | 部分完成 | `_advanceTime`/`_initializeGameClock`/`_setLastNpcUpdate` guard；cursor 单调；仅 `advanceTimeAndWorldCore` 调用 `_advanceTime` |
| P1-B WorldGraph | 部分完成 | V20.25 已有 Country/City/Faction stable ID normalization；其它世界/位置写入口还需审计 |
| P1-C 物品/经济 | 部分完成 | 既有 itemTransaction/economy/professional/faction markets；跨 Store 原子性矩阵未完成 |
| P1-D 关系/事件 | 部分完成 | RelationEdge、turn snapshot；历史/目标/任务/记忆一致性仍需收口 |
| P1-E NPC 行为 | 部分完成 | ActionProposal/Agent/LOD/scheduler；真实行动执行仍不足 |
| P1-F 持久化 | 部分完成 | IndexedDB、turn snapshot、event journal、media recovery；多标签/crash/quota/browser E2E 未验收 |
| P3 | 待开发 | 地图/领地设计存在，但尚无实际空间地图和遗迹探索完整闭环 |
| P4 | 部分实现 | 当前基本物理回合可运行，AbilityId 驱动完整战斗尚未完成 |
| P5 | 部分实现 | 合同/岗位/工资基础存在，企业经营与完整招聘/股票撮合未完成 |
| P6 | 部分实现 | NPC 目标/记忆/日程基础存在，实际工作交易生产未完成 |
| P2 | 最后 | 继承 rules/service 基础存在，完整遗产流程未完成 |

## 本版验收边界

完整 `npm test` 和最终 ZIP 独立解压后的 `npm test` 通过；静态语法转译和异步上下文扫描通过。由于缺少 Vite 依赖/类型定义，生产 build 和全项目 typecheck 未通过；浏览器 IndexedDB、多标签、崩溃/配额和 Windows 实机 E2E 未验证。不得将本版标记为完整实机运行认证。
