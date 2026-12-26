# PRE-V20.72.0 / PRE-08 — V508：Character 股权持有人身份引用闭合

## 工程单元身份

- 编号：PRE-08 / V508
- 目标：将组织股权记录中 `holderKind='character'` 的 `holderId` 从“仅结构合法”提升为对权威 CharacterId 图的真实引用，并在人物删除、组织编辑、完整存档导入、Undo 历史导入和运行时 Undo 恢复中保持闭合。
- 这是 V506 FactionId 引用闭合的补充，不重建组织树、控制权、股权计算或 A/B/C 成员体系。

## 审计发现

V506 的 `validateFactionOrganizationReferenceClosure` 已覆盖 FactionId 的 parent、controller、equity-holder、headquarters、diplomacy 五类引用；但 `FactionOrganizationStructureV1.equityHoldings` 同时允许 `holderKind='character'`。旧验证器只检查 holderKind/holderId 格式，不确认该 CharacterId 是否存在。

因此可能出现：
- 组织股权账本引用一个不存在的人物 ID；
- 人物被删除后留下股权悬空引用；
- SaveBundle 或 Undo 快照携带悬空人物股权引用，旧 V506 FactionId 检查无法发现。

## 实现

1. `domain/factionOrganizationStructureRules.ts`
   - `validateFactionOrganizationReferenceClosure(worldCountries, worldCharacters?)` 增加可选的权威 CharacterId 集合。
   - 当调用方提供 Character 图时，所有 `holderKind='character'` 必须指向存在的 CharacterId；不存在时返回 `FACTION_ORGANIZATION_EQUITY_CHARACTER_HOLDER_NOT_FOUND`。
   - 新增 `findCharacterOrganizationReferenceBlockers`，定位人物删除时的组织股权入边。
   - 旧的仅 FactionId 调用签名仍兼容；关键生产边界已更新为提供人物图。

2. 组织编辑与人物删除
   - `services/factionIdentityService.ts` 在提交组织/股权编辑前，将 `useCharacterStore.getState().getAllCharacters()` 传给统一闭合验证器。
   - `stores/useCharacterStore.ts::_internal_removeCharacter` 在删除 ECS 实体前检查所有组织股权入边；即使 `forcePurge` 也不能绕过身份引用保护。该参数仍仅影响原有物品清理语义，不授权留下悬空股权。

3. SaveBundle 与 Undo
   - `domain/saveBundlePreflight.ts` 的 ownership preflight 返回已迁移的 CharacterId 集合。
   - 主存档组织图和 Undo 历史组织图均在确定性 legacy CharacterId 迁移后，使用同一批角色 ID 验证 character equity holder。
   - `services/turnTransaction.ts::applySnapshot` 先按 ECSManager 相同算法归一化快照角色 ID，再做组织股权引用验证，验证成功后才允许任何 live store mutation。

## 测试

- 扩展 `tests/v228-save-preflight.test.mjs`：主存档与 Undo 历史分别覆盖合法角色股权引用、缺失 CharacterId 拒绝；同时更新运行时 Undo 验证顺序断言。
- 新增 `tests/v508-character-equity-reference-closure.test.mjs`：覆盖权威 CharacterId 集合、缺失引用错误、人物删除阻断器、组织编辑传递权威人物图、SaveBundle/Undo/运行时恢复的验证顺序。
- 新增 npm script `test:v508-character-equity-reference-closure` 并加入受保护 workflow。
- CI 历史：Run #980 因 V507 Gemini 提示词未转义反引号导致 TypeScript 解析失败；Run #981/#983 的全仓 TypeScript/生产构建通过，但 V431 旧源码断言仍要求旧版单参数验证器调用，导致该测试失败。已同步 V431 断言。Run #985 当前 in progress，包含修订后的 V431 与 V508；Run #990 为包含最新 V508/V509 代码的后续完整验证。V508 只有在最终完整 workflow 的 V228、V508 专项、全仓 TypeScript、生产构建及 PRE-08/身份/存档回归全部通过后，才标记 CI 验收完成。

## 保持的不变量

- FactionId 与 CharacterId 仍是两类独立身份；股权不转化为控制权。
- 股权持有人必须使用 CharacterId，不以显示姓名猜测或绑定。
- 不改变人物/关系权威数据源、组织层级语义、双模式和任何既有游戏玩法。
- 不影响 A/B/C 领地身份、组织成员、雇佣分离。
- 不允许人物删除造成组织股权悬空；需要先转让/清除股权记录。
