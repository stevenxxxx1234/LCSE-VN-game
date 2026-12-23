# VN Simulator 技术架构路线图 — V20.26.0

本路线图严格遵循两份原始方案中“唯一权威 Game Domain、AI 只提出候选、稳定 ID、GameCommand/DomainEvent、GameClock 统一管理、事务快照与崩溃恢复”的技术原则，并与内容优化表的 P1→P3→P4→P5→P6→P2 顺序对齐。

## 当前执行

- P1-A：已完成 Character/ECS 和 NPC personal inventory 的部分旧档迁移审计；继续检查所有 store/import/export migrations。
- P1-B：推进 CharacterId-first mutation、父事务 guard、GameClock 内部 setter 约束；下一步做全部调用点的事务来源证明与 world graph/position 写入收口。
- P1-C：物品/装备/背包/资金/资产/合同的 transaction matrix。
- P1-D：RelationEdge、记忆、目标、任务、事件、story history 的统一恢复与投影一致性。
- P1-E：ActionProposal 到 Kernel 执行的唯一闭环，NPC schedule 不能直接改权威状态。
- P1-F：IndexedDB 快照、event journal、schema migrations、multi-tab/crash/quota/browser E2E。

## P1 结项门槛

每个权威字段必须知道唯一权威源、稳定 ID、允许写入的命令、expectedVersion、idempotencyKey、父事务、事件日志、失败回滚/补偿、旧档迁移规则和正反例测试。涉及浏览器存储的路径还必须通过真实 IndexedDB、进程中断、多标签与配额测试。完成后才进入 P3。

## 后续架构演进

P3 建立跨现代/修仙/星际背景统一的空间图谱与遗迹/市场交互；P4 把 AbilityId 和 ability-defined combat channel 接入确定性回合引擎；P5 建立企业生产、库存、现金流、招聘/面试/Offer 和证券撮合；P6 将 NPC 工作/交易/生产/组织行动变成可验证世界命令；P2 最后处理死亡、遗产、债务、股权及组织职位继承。
