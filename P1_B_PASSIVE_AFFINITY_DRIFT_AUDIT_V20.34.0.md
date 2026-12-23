# P1-B 被动好感漂移审计 — V20.34.0

## 缺陷描述

原 `applyPassiveAffinityDrift` 对每一对异性关系逐个提交女性 NPC 的完整 `affinities` 数组。若一名女性同时关联多个男性，各次迭代读取的仍是传入 `characters` 快照中的同一份旧数组；最后一次写入会覆盖前次提交，出现“某些关系漂移丢失、结果取决于遍历顺序”的错误。

## 修复结构

- 领域层：`planPassiveAffinityDrift` 收集同一 `femaleCharacterId` 的所有目标漂移，按目标名称累计，再对每条已存在 normal-track 记录统一限幅。
- 应用服务：`applyPassiveAffinityDrift` 只为异性、双方都有稳定 ID 且已有女性侧 affinity link 的配对构造候选。
- 政策边界：候选进入聚合器前通过 `isRelationshipBlockedByProtagonistExclusive`。启用主角专属的女性 NPC 不会对其他男性 NPC 产生被动漂移，主角作为唯一例外保留。
- 写入：每名女性 NPC 每次模拟仅按稳定 `CharacterId` 写入一次；审计 origin 为 `world:passive-affinity-drift`。
- 兼容投影：领域规则只复制实际变化的关系记录；应用服务仅对这些变化记录重新映射状态，保持其余普通/情爱关系记录原样。

## 不变规则

- 不为陌生人物创建关系链接。
- 只计算 normal track，不改变 erotic track 数值。
- 保留原阈值文本规则：女性偏好描述含“强大”时阈值 70，否则阈值 50。
- 保留公式：`((maleCharm - threshold) / 20) * daysPassed * 0.1`。
- 保留小于等于 `0.01` 的漂移忽略条件、`[-100,100]` 数值范围、非正/非有限天数拒绝。
- 不触发故事文本，不修改情爱互动 UI 或成人内容槽位。

## 测试覆盖

`tests/v234-affinity-drift.test.mjs` 验证：

1. 多条关系链接均正确累积，不会相互覆盖。
2. erotic track 不发生数值漂移。
3. 无候选的陌生人不会被创建/改变关系。
4. 未改变记录保留原对象引用和状态投影。
5. 逆序候选产生相同结果；同名目标同时拥有 normal/erotic 双轨时，normal 轨正确漂移且 erotic 轨保持原值。
6. 边界值限幅至 +100。
7. 非正天数、NaN 天数、NaN 魅力不会产生更新。
8. 应用服务使用领域聚合、主角专属政策筛选、CharacterId 单次写入，并且删除旧的逐对旧快照写入模式。

执行命令：`npm run test:v234-affinity-drift`（通过）。
