# PRE-V20.72.0 / PRE-03 — V510：初始势力快照携带不可变功法定义

## 工程单元身份

- 编号：PRE-03 / V510
- 目标：保证被捕获到 InitialFactionSnapshot 的人物功法实例，其不可变 TechniqueDefinition 版本在新世界模板应用后仍可解析；不只保存人物技能投影。
- 与 V507 分工：V507 约束 AI 新 NPC 生成入口；V510 约束模板快照/导入入口。两者不重复。

## 审计发现

初始势力快照会保存成员 Character 快照，其中包含技能/功法实例；但快照原先没有携带这些实例引用的 TechniqueDefinition 历史。新世界初始化时 WorldStore 会使用空的世界态功法库，因此即使人物技能快照本身保留 definitionId/version，也可能成为无法解析的悬空引用。

## 实现

1. 快照契约与捕获
   - `InitialFactionSnapshotV1.techniqueDefinitions` 增加可选的不可变定义版本包；旧快照没有该字段时仍兼容。
   - `createInitialFactionSnapshot` 接收当前权威 techniqueLibrary，识别成员中有引用的功法定义，并携带这些 definitionId 的完整版本历史。
   - 只有旧式无引用技能才走兼容路径；半截 ID/version、非功法技能挂功法定义、引用不存在或快照值与定义不符均 fail-closed。
   - 快照哈希包含新字段；验证时重新校验每个定义版本，并检查成员技能引用能在 bundle 内闭合。

2. 世界模板应用
   - `templateApplier` 在任何 WorldStore/CharacterStore 写入前验证全部 faction snapshots，合并目标世界已有库与快照定义包，并规范化/水合所有成员快照技能。
   - 旧快照没有定义包时，只有目标世界当前库仍可解析其 definitionId/version 才能导入；否则拒绝，不静默留下悬空技能。
   - `WorldStore.importTechniqueDefinitionSnapshots` 使用新增的权威 world command 原子导入；幂等导入不重复追加，已有同版本内容冲突或同一 definitionId 版本历史不完整时拒绝，绝不覆盖既有不可变版本。
   - 定义包先于国家/势力/人物写入导入，整个流程仍处于现有模板初始化事务中。

3. 兼容与边界
   - 旧版无 definitionId/version 的技能继续按原 CharacterStore 兼容归一，不强行伪造库引用。
   - 旧快照有引用但缺库时拒绝；不会根据名称推断定义，也不会生成默认数值。
   - 不改人物/关系权威源，不改双模式、玩法、组织股权或内容禁令。

## 测试

新增 `tests/v510-faction-snapshot-technique-definition-bundle.test.mjs`，覆盖：
- 快照携带引用定义、快照哈希与定义引用验证；
- 定义包导入幂等；
- 同版本内容冲突拒绝；
- 同 definitionId 不完整版本历史拒绝；
- 旧式无引用技能兼容；
- 缺库引用和半截引用拒绝；
- 模板应用在国家写入前完成定义库预检/导入和技能水合；
- FactionScreen 捕获时传入权威 techniqueLibrary，WorldStore import action 使用专用 typed command。

新增 npm script `test:v510-faction-snapshot-technique-definition-bundle` 和受保护 workflow step。Run #1010（`51995378461`）的全仓 TypeScript、生产构建及 V507/V508 等先行步骤通过，但在 V509 独立测试编译阶段失败，V510 定向 step 尚未执行。Run #1014（`51996502589`）包含修正后的 V509/V510 与完整 PRE 回归，当前 pending；只有完整 workflow 通过后，V510 才标记 CI 验收完成。

## 交付不变量

- 技能实例引用的定义版本必须随快照一同保存，或在目标世界既有库中可精确解析。
- 技能名称不是定义身份；禁止按名称匹配。
- 定义版本不可覆盖；导入只追加缺失的完整版本历史。
- 新旧快照兼容不等于允许未知边界被猜测填充。
