# 下一轮优化计划 — V20.61.9

## 唯一基线

`VN-Simulator-V20.61.8-Relationship-World-Identity-Evidence-Candidate.zip`（以本轮正式交付 SHA-256 为准）。先独立核验 ZIP/CRC/文件清单/源码哈希，复跑本轮 88 项，再开始源码工作。

## 下一轮目标

继续留在 V20.61 Relation Graph 权威切换准备阶段。V20.61.8 已把身份、写入路径和 met 证据链整理到同一只读模块，但 WorldId/ResetEpoch 和 per-tag lifecycle 仍未建立。

1. 审计 Game Save、WorldStore、ECS、导入/导出、模板开局和 `world.initialize/reset` 的完整持久化时序，验证候选 WorldId/ResetEpoch 所需字段位置、事务创建、回滚、恢复和旧档兼容；不要先增加 schema。
2. 获取真实脱敏旧存档（如没有则继续 synthetic-only）；冻结原始 SHA、游戏版本、来源、脱敏说明及完整 Character/RelationEdge 快照。
3. 针对 `met=false + Character rows`、`met=true + no rows`、单侧 affinity、relationship-only、0 值双行、ORPHAN Edge 建立真实/合成差异表，追踪 UI、quick gift、NPC 交互与 reconcile 对这些状态的真实表现。
4. 继续审查 Character relationship row 的重复、方向、空白草稿、低层 Edge 空格、Unicode/name normalization 和两侧整组替换行为；保留原始数据，不以投影结果抹平差异。
5. 定义 TypedRelation 是否允许同类型多实例、何种行为触发新 episode、结束/暂停/恢复语义、validFrom/validTo 和事件来源；证据不足继续禁止 `tagCount -> relationCount`。
6. 定义 PairAggregate / TypedRelation / projection 的兼容读取矩阵和逐边 Readback proof，但先不连接 Store，不 mint ID。
7. 检查 V20.61.7/V20.61.8 新增只读审计模块是否保持无生产 import/写入，补充 fail-closed 与 replay/property tests。

## 保护边界

不修改 Story/Interaction/Cruise 双模式、好感公式、相识、婚姻多配偶、主角专属、quick gift/goodwill、角色死亡/继承/purge、主角新一轮、world reset、Faction 经济、物品、战斗、AI 提示词/成人内容。不得删除或接通 `relationshipSync.ts` / `migrateFromCharacters`。不得改 `RelationEdge` key、方向、tags、met、sources 或 save schema。继续不做 Vite 构建排查和浏览器 E2E 环境。

## 退出条件

- 关键身份来源与事务边界有源码证据；未知项明确列出。
- 关系标签当前集合语义与历史 episode 语义分离。
- `met` 冲突不被自动晋升/降级；0 值和行缺失不混淆。
- 所有原有 package test scripts 和新测试通过，独立 ZIP 解压回归通过。
- 原有生产 TS/TSX 保护审计零变化，完整 SHA/ZIP/CRC 记录。
