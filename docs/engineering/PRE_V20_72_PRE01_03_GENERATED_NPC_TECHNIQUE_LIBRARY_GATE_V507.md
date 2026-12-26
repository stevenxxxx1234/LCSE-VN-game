# PRE-V20.72.0 / PRE-01+PRE-03 — V507：世界模拟新 NPC 功法权威库引用门禁

## 工程单元身份

- 工程编号：PRE-01+PRE-03 / V507
- 目标：封闭世界模拟 AI 返回 `newNpcs` 后，直接写入 CharacterStore 前缺少 canonical TechniqueDefinition 引用校验的入口。
- 所属范围：只覆盖 `processSimulationAction` 生成的新 NPC 批次；不替代 V335/V387—V410/V401 已有的能力运行、功法库和引用覆盖机制。
- 明确非目标：不重建功法库、不改变玩家学习/修炼/传授、不改变 NPC book-study/insight/practice、不改变普通剧情人物锻造、不改变初始模板角色导入，不创建 AI 技法定义，不修改双模式和关系服务。

## 源码依据与问题

`services/aiService.ts::simulateWorldAction` 返回 `newNpcs: Character[]`。此前 `services/actionHandler.ts::processSimulationAction` 在应用主角更新、世界更新后，直接对每个 `newNpcs` 执行 `sanitizeAndCalculateStats(npc, {})` 与 `_internal_addOrUpdateCharacter`。CharacterStore 的标准化会规范 AbilityRecord 形状并执行全局文本策略，但它不读取 WorldStore 的 TechniqueDefinitionLibrary，也不校验技能快照是否对应唯一不可变定义。因此模拟器生成的 NPC 技法可能绕过既有功法库引用约束。

对照确认：
- 普通剧情 NPC 锻造 `genesisEngine.forgeCharacterWithRelationshipCandidates` 的 CharacterSpark 不含技能字段，本单元不改该机制。
- NPC 研修/悟道/修炼和书籍获得路径已经有 canonical definition reference 校验；本单元不重复实现这些路径。
- 已有 `resolveAndValidateTechniqueAbilityReference` 能校验 definitionId/version 唯一性及定义快照内容一致性，直接复用，不另建第二套比对规则。

## 实现

- 新增 `domain/generatedNpcTechniqueRules.ts`。
- 对模拟器返回的整个 NPC 批次逐一检查技能：
  - 非 technique / spirit_technique / secret_art 技能保留现有兼容行为；
  - 每个功法类 AbilityRecord 必须有完整 definitionId + definitionVersion；
  - 必须在当前 WorldStore 技法库中解析到唯一版本；
  - 只接受唯一且存在的 definitionId + definitionVersion；
  - AI 返回的名称、说明、数值、效果参数不作为权威值；系统从不可变定义中水合完整快照，再用既有 resolver 复核；
  - 缺少引用、引用不存在/歧义、功法类别却挂非功法定义等情况均产生错误。
- `aiService.simulateWorldAction` 向 Gemini 提供当前 active 技法目录；提示词与结构化 schema 只允许模型选择已有定义引用，不允许创作新定义。
- `processSimulationAction` 在主角更新、WorldStore 更新及任何新 NPC 写入之前对整个批次进行规范化、引用解析和权威定义水合；任一错误即拒绝该次模拟写入，交由既有父事务处理失败。不会出现先写主角/世界再发现 NPC 功法非法的部分提交。
- 规则只验证，不生成定义、不补造数值、不自动删除或替换 AI 技能，也不将 UNKNOWN 当作有效值。

## 测试与 CI

新增 `tests/v507-generated-npc-technique-library-gate.test.mjs`，覆盖：
- 正确且完整引用通过；
- 无 definition reference 拒绝；
- 引用快照被改写拒绝；
- 非功法技能保持现有兼容；
- 混合 NPC 批次有一项无效则整批返回错误；
- actionHandler 在任何主角/世界/NPC写入之前执行整批校验的顺序守卫。

新增 npm script：`test:v507-generated-npc-technique-library-gate`。
新增受保护 workflow step，并加入 push paths。

当前代码/测试/CI 文件已分别提交到指定 feature 分支。CI 历史：Run #980 首次执行因 Gemini 提示词模板中的未转义反引号导致 TypeScript 解析失败；已修复。Run #981/#983 的全仓 TypeScript 和生产构建通过，但被既有 V431 测试中的旧单参数调用断言拦截；该断言已按新增 CharacterId 参数同步。Run #985 当前 in progress，Run #990 为包含最新 V507/V508/V509 代码和 V507-R5 workflow 的最终排队验证。只有最终对应的完整 workflow 通过定向 V507、全仓 TypeScript、生产构建和现有 PRE-01/02/NPC/双模式/持久化回归，才能将 V507 标记为 CI 验收完成。

## 不变量

- 不改玩家与 NPC 的既有能力学习/修炼/传授规则。
- 不改双模式入口、场景行为、人物主体或关系权威数据。
- 不改 A/B/C 领地身份、组织成员、雇佣分层。
- 不改女性专属、双修、功法数值和现有模板语义。
- 不放宽全局内容禁令；新 NPC 仍由 CharacterStore 既有全字段文本策略校验。
- 不将 AI 输出提升为世界规则权威；AI 只能引用已存在的不可变定义。
