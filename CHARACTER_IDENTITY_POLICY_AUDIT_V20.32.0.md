# V20.32.0 人物身份、人物总登记与政策边界审计

## 1. 规则矩阵

| 规则 | 权威实现 | 验证/保护 |
|---|---|---|
| 全名唯一 | `characterIdentityRules.ts` + ECS `nameIndex` + CharacterStore | NFKC/空白/大小写折叠；新建、改名、导入、快照和 ECS hydration 一致拒绝重名 |
| 正常死亡仍保留身份 | Character `lifeStatus` + ECS index | 已故姓名仍占用；不会因禁止死亡标记复活 |
| 永久删除后姓名可重用 | `purgeCharacterCompletely` + ECS remove | 删除旧 CharacterId 与索引；新身份使用新 ID；只在删除真正完成后释放 |
| 人物总登记 | `CharacterScreen` + registry selectors | 仅显示非 deceased；关系/姓名搜索、性别和修为最低阶过滤；按 CharacterId 导航 |
| 禁止死亡 | `characterPolicyService` + store write guards + `lifeCycleRules` | 设置需确认；寿命越界触发延寿/修行故事投影；任何正式更新不能将受保护活人改为 deceased |
| 主角专属 | `characterPolicyService` + relationship projection + AI proposal filter | 仅女性非主角；清理旧男性 NPC 关系边；关系投影、相识边和 AI 好感提案过滤 |
| 已关注/陌生互斥 | 原关注 store/service + detail action label | 由 `isFollowed` 决定“可关注/不再关注”；原女性情爱交互自动关注路径保持 |

## 2. 永久删除清理范围

本版在现有 media journal、关系对称清理、势力成员清理、人物容器/装备删除、故事引用清理基础上，新增幸存者引用净化：
- NPC goals、memories、currentIntent；
- serviceHistory；
- 角色和势力账本中的 counterparty/描述引用；
- designatedHeirCharacterId 与 inheritanceEstate beneficiary/owner；
- combatEffects.sourceCharacterId 与 combatSession 目标引用；
- currentActivity、lifeSupportHistory；
- worldEvents、journal goals/rumors 与结构化故事提及；
- 势力名册、角色负责人/拥有者/掌控者、镜像 ownedFactions。

删除路径仍禁止删除主角。图片/立绘采用既有可恢复 journal：提交前失败会回滚；删除提交后若资源清理失败，启动恢复流程最终完成清理，不复活旧人物。撤销快照只在永久删除及媒体 journal 提交后清空。

## 3. 迁移和拒绝策略

- 旧档中规范化后重名：拒绝自动载入/覆盖，先要求冲突修复；不随机重命名。
- 导入存档和 undo snapshot 在写入前执行相同姓名预检；预检失败不触碰当前实时状态。
- 旧角色缺 stable CharacterId 的永久删除请求拒绝；禁止按姓名猜测。
- 同名目标歧义时拒绝 purge；性别纠错可复用即将被永久删除的旧名字，但最终提交再次验证并发重名。
- 普通死亡身份和遗产仍保留；只有用户明确的清除因果/全维删除才释放姓名。

## 4. 不变契约

- `interactionEngine.ts`、`relationshipSync.ts`、`useRelationStore.ts`、双模式 validator、情色状态 protocol/panel 和相关规则、`types.ts` 等 14 个受保护文件均与 V20.31.0 字节一致。
- 女性情爱互动目标仍只面向女性 NPC；本版未调整按钮过滤逻辑。
- 关系互斥只对主角专属女性 NPC 的非主角男性关系边生效，不阻断她与其他女性的关系。

## 5. 明确风险/未结项

- AI 生成的自由文本无法由关系边过滤器完全证明“没有描述到某个男性”；完整场景级 NPC 社交意图需要 P1-E 动作提案/校验/执行闭环。
- 不同历史数据结构的所有引用已按当前已知字段清理；后续若新增含 CharacterId 的领域字段，必须将其加入 `characterPurgeRules` 与全维删除回归。
- 浏览器 IndexedDB、多标签并发和崩溃/配额恢复未在当前运行容器实测。
