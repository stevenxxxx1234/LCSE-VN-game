# 双模式数值语义与人物身份专项审计 — V20.18.0

## 双模式

- 正式称谓：左侧情爱交互模式（内部 `erotic`）；右侧剧情互动模式（内部 `story`）。
- 同一个 Character 实体集合、同一对角色一条 RelationEdge、同一关系历史。
- `track` 是单向好感记录的语义字段；共享边仅将方向字段投影到同一条边。
- `updateAffinitiesFromStory` 依照 AI 结构化增量 `change` 更新现有值，track 不选择增量公式，仅影响状态映射。
- `applyPassiveAffinityDrift` 仍只对 normal 轨道应用原有被动漂移。
- `erotic` 与 `story` 分别路由到原有模式上下文；本版不改原提示词、裁决规则或互动引擎。
- 当前数值增量由 AI 返回，不是确定性模式公式；若未来要保证约会大于聊天，须先找到并确认原始规则定义，再另行实施，不得用 track 代替公式。

## 性别与人物替换

- `changeCharacterGender` 只抛出明确错误，拒绝原地修改人物性别。
- UI 的性别选择仍触发 `vn-gender-replace`，打开原临时新人物面板。
- `replaceCharacterWithGenderForm` 调用 `createCharacterFromTempForm`，传入 `replaceExistingCharacterName`。
- 生成器先生成并校验新人物数据；之后完整清理旧人物，再将全新人物实体写入。
- 允许复用显示姓名，但旧 Character 已删除，新 Character 重新生成身份，不复制旧人的关系/好感/状态卡。
- 新人物生成失败、姓名被第三方占用、旧人物因物品/装备无法删除时均拒绝完成替换。

## 回归

`tests/v218-identity-and-track-regression.test.mjs` 锁定以上行为，并验证 14 个受保护关系/双模式文件与 V20.17.0 基线字节一致。
