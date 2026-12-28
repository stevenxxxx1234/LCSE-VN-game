# PRE-05/R1 — Female-only eligibility coverage audit

## Current authoritative use gates
- `domain/femaleOnlyRules.ts` defines strict explicit marker semantics: only `femaleOnly === true` is restricted; an old save with no marker retains its previous unrestricted behavior.
- `validateFemaleOnlyItemUse` is the shared gender eligibility rule.
- `domain/equipmentRules.ts` calls that rule from equip validation; `domain/itemTransaction.ts` carries the validation through `planEquipItem`, and `services/itemTransactionService.ts` is the transactional write path.
- Female-only ability learning/use remains independent under `domain/abilityRules.ts` and `services/abilityService.ts`; dual-only ability restrictions remain narrower and require the existing female-NPC dual flags.
- V411/V335 cover male equip rejection, female eligibility, legacy missing-marker compatibility, invalid marker fail-closed behavior, transfer preserving the marker, and the ability technique runtime gate.

## Ownership is not use
Transfer, gifting, trade/sale and ownership changes deliberately do not use the gender eligibility gate; moving ownership does not delete or relax the `femaleOnly` marker. This is a separate ownership authority, not a use-right transfer.

## No invented consumable action
The current inventory UI's consumable “使用” button is disabled and the repository has no generic item consumption execution service. Consequently there is no implemented consumable-use mutation path to test for female eligibility. This unit does not invent a potion/consumable behavior solely to complete an audit checklist. Any future executable item-use API must call the same `validateFemaleOnlyItemUse` rule before side effects.

## Status
The supported equip and ability-use paths have existing authoritative gates and regression tests. General consumable use remains an unimplemented gameplay feature (not a hidden, currently callable bypass). PRE-05 therefore remains partially implemented at the feature-scope level; no broader item ownership restrictions are introduced.

## PRE-05/R2 — Explicit female-only equipment-slot invariant (user clarification, 2026-12-29)

This section records a non-negotiable existing-gameplay constraint supplied by the project owner. It supplements this audit; it does not authorize changing the current dual-mode rules, character model, item ownership rules, or the existing female-NPC eligibility conditions.

### Required behavior

1. Female-only scope includes all dual-cultivation techniques/skills and their scene-specific interaction abilities, plus female-only items/equipment. A non-female character must not learn/use/equip/interact with them and must not be offered the corresponding interaction option. A disabled option is not an adequate substitute where the option itself must not exist.
2. `情爱内衣` and `情爱丝袜` are separate female-only equipment slots. **Slot existence is a character-schema/state invariant, not a visibility or button-enabled state.** Only a female character may have these two slot fields defined in that character's equipment state. For every non-female character—including a non-female protagonist—both keys must be structurally absent: they must not be created, initialized, persisted, restored, hydrated, imported, or injected by any write path. Hiding a rendered control, disabling a button, or storing a null-valued slot does not satisfy this invariant.
3. Preserve all independently established eligibility rules and do not infer them from UI visibility. The current code has an additional protagonist exclusion and a charm >= 70 equip gate; these are separate checks from the fundamental female-only slot-existence invariant. In particular, the protagonist exclusion must never be used to justify creating either slot for a non-female protagonist. Do not silently broaden or remove any existing protagonist/charm restriction while repairing the schema/state invariant; first trace its original game-design intent.
4. The restriction is about use/equip/interaction eligibility, not item ownership. Existing transfer, gifting, trade and sale semantics remain separate; moving an item must not erase or relax its `femaleOnly` marker.
5. The same character identity and unified relationship system remain authoritative across the two game modes. This PRE-05 rule must not split characters or relationship records.

### Current source evidence checked against the live feature branch

- `components/CharacterScreen.tsx`: `canWearEroticAttire = !isProtagonist && isFemaleSex(character.gender)` currently gates rendering of the two controls. This proves only a presentation condition; it does not prove whether the underlying character equipment state has or lacks the two slot keys. The current extra protagonist exclusion is a separate existing rule requiring intent-aware preservation/review.
- `domain/equipmentRules.ts`: `canCharacterUseEroticAttireSlots` rejects equip requests unless the target has a stable character ID, is not the protagonist, is female, and has finite charm >= 70. This is an equip-eligibility gate, not a slot-definition/schema gate. `validateEquipRequest` also applies the shared female-only item gate.
- `domain/itemTransaction.ts`: `planEquipItem` applies the same slot eligibility check before locating/removing the item from the character's bag, then applies `validateFemaleOnlyItemUse` before changing equipment. Failed plans preserve the source state.
- `domain/femaleOnlyRules.ts`: only the explicit boolean `femaleOnly === true` activates the item restriction; legacy records without the marker retain their previous semantics. Malformed explicit markers are rejected by inventory normalization.
- `domain/abilityRules.ts` and `services/abilityService.ts`: learning and dual-cultivation access checks enforce female-only/female-NPC-only flags; dual-cultivation abilities are treated as female-only and female-NPC-only. Generic direct use of dual-cultivation abilities requires the dedicated dual-scene context.
- `components/InventoryScreen.tsx`: the equipment picker is opened from the character equipment slot control and filters by the selected slot's item type. It does not independently create a lingerie/stockings slot.

### Important remaining verification gap — do not mark PRE-05 closed yet

The UI and normal equip planner enforce the existing eligibility contract, but the generic type `Character.equipment: Partial<Record<EquipmentSlot, Item | null>>` can represent every enum slot for every character. The inspected `useCharacterStore.sanitizeAndCalculateStats` path sanitizes equipment entries but does not visibly reject or normalize `LINGERIE`/`STOCKINGS` keys based on character identity/gender/protagonist status. The SaveBundle/restore/import/runtime-snapshot paths therefore still require a targeted end-to-end audit for an invalid or legacy payload that already contains one of these keys. The current V411 test covers item-use/equip eligibility and transfer-marker preservation, but does not prove that forbidden slot keys are absent after hydration, import, undo, save/restore, or character-store readback.

PRE-05 closure must add evidence (and only then code if a real bypass is confirmed) for:
- female NPC with charm >= 70: both slots exist; eligible item can be equipped;
- female NPC below 70: preserve the established slot-definition rule; the existing equip request is rejected without mutation due to the charm gate;
- every non-female character, including male NPCs and a non-female protagonist: both slot keys are structurally absent from canonical character equipment state (not merely hidden, disabled, or set to null), across initialization, writes, hydration, import, undo, snapshots, and save/restore;
- a crafted/legacy SaveBundle, runtime snapshot, import, undo/readback, or direct character update cannot inject either forbidden slot into a non-eligible character;
- female-only item/ability gates cover all actual learning/use/scene-option entry points, while transfer/trade/sale and legacy-marker compatibility remain unchanged;
- existing dual-mode, character identity, unified relationship, equipment ownership, and content-policy regression suites remain green.

Do not implement a broad equipment schema rewrite or delete any equipped item as a shortcut. If a forbidden persisted slot is found, first trace its source and define a lossless, transaction-safe rejection or migration that preserves item ownership and save compatibility. This requirement is now part of PRE-05 acceptance and must be carried into the live PRE crosswalk when the unit is closed.


## PRE-05/R3 — Corrected terminology: slot existence, not UI visibility (2026-12-29)

The project owner's correction is authoritative for PRE-05 acceptance. Earlier wording that described the rule as "the two slots are displayed only for female NPCs" was imprecise and must not be used as the engineering invariant.

### Normative invariant

- The two dedicated equipment slots `LINGERIE` (情爱内衣) and `STOCKINGS` (情爱丝袜) are female-only **slot definitions**.
- Only female characters may have these slot fields defined in their character-specific equipment state.
- For every non-female character, including a non-female protagonist, both slot keys must be structurally absent. They must never be initialized, created, persisted, restored, hydrated, imported, or injected through direct store writes, Undo, or runtime snapshots.
- "Hidden in UI", "button disabled", and "key exists with null value" are all insufficient. The invariant concerns whether the slot exists in the character's state/schema instance at all.
- Slot existence, item equip eligibility, charm qualification, and protagonist-specific restrictions are distinct predicates. Keep them separate in code and tests. Do not use a UI predicate as proof of canonical state validity.
- The current UI and equip rule include an additional protagonist exclusion and a charm >= 70 equip condition. Preserve these existing rules while tracing their original intent; neither permits a non-female protagonist to possess the two slot fields.

### Required acceptance proof

Tests must inspect the canonical character state and serialized/restored representations, not merely query rendered controls:
1. Female character: the two dedicated slot definitions are available according to the existing game rules; existing protagonist/charm-specific equip restrictions are separately preserved until their original intent is verified.
2. Every non-female character, explicitly including the non-female protagonist: neither `LINGERIE` nor `STOCKINGS` is an own key in its equipment state; neither key is serialized or reintroduced by hydration, legacy migration, SaveBundle restore, import, Undo, runtime snapshot, or direct store mutation.
3. A null-valued key is still a violation for a non-female character.
4. The test must assert structural absence (for example, own-key/property-existence checks) and readback after every authoritative write boundary. UI tests are supplementary only.
5. Existing item ownership/transfer semantics, female-only item-use gates, dual-mode behavior, unified character identity/relationship state, and charm/protagonist rules must remain unchanged.

No code change is authorized by this documentation correction alone. First trace the complete equipment-state lifecycle and verify whether any existing path actually creates forbidden keys. Only then implement the smallest transaction-safe correction with regression tests.


## PRE-05/R4 — 结构性装备栏门禁落地（V525-01，2026-12-29）

**历史阶段记录：** 本节编写时 V525-01 仍处于 CI_PENDING；该状态已由后续 PRE-05/R6 的全生命周期验收闭合取代。当前状态以 R6 为准。

已完成第一项针对真实缺口的最小工程单元：`PRE-05/STRUCT-SLOT-01`（版本标识 V525-01）。详见 `PRE_V20_72_PRE05_STRUCTURAL_SLOT_INVARIANT_V525_01.md`。

- 新增单一权威结构规则 `domain/characterEquipmentSlotRules.ts`：非女性角色的 `LINGERIE`、`STOCKINGS` own key 必须不存在，`null` 也拒绝；女性角色的结构定义不受魅力或主角资格门槛影响。
- 角色归一化入口 `sanitizeAndCalculateStats` 现在拒绝非法键；ECS 的 `addEntity`、`updateComponent`、`toJSON`、`fromJSON` 同样执行规则。由此覆盖普通角色初始化/更新、直接 ECS 写入、角色存档水合、Undo 的 ECS 重建和序列化出口。
- SaveBundle 的 `visualNovelCharacterState_v10.ecsState` 预检和 `GameTurnSnapshot.characters.ecsState` 结构验证已增加嵌套字段检查，非法数据在导入/恢复前被拒绝。
- 不自动删除装备物品、不将槽位置为 null、不改写物品所有权；对已有非法旧档或恶意载荷 fail-closed，避免静默丢失物品或破坏所有权账本。
- 原有女性 NPC、魅力 >= 70、非主角的装备执行门槛保持不变；本次仅把槽位结构存在性与装备资格分离，没有放宽女性主角或低魅力角色的装备权利。
- 新增 V525-01 专项测试并接入 `npm test` 与 PRE 工程 CI 工作流。当前测试覆盖纯规则、ECS 写入/恢复/序列化负例和女性角色正例；**该单元状态为 IMPLEMENTED / CI_PENDING，尚未声称测试通过或闭合**。
- 仍需补足生产 Store 水合、SaveBundle 在存储变更前拒绝、Undo 集成读回和所有导入入口的集成测试；女性专属能力/双修场景选项全入口验收亦未闭合。PRE-05 继续 OPEN。
- 去重边界：V411 继续负责女性专属物品标记、装备/使用资格和所有权转移；V525-01 仅负责角色装备栏字段存在性与 ECS/存档/Undo 边界。不得为同一结构不变量另建平行工程单元。

V525-01 实现提交链（均已推送至本分支）：`fd595dc`、`64e80f7`、`891486e`、`e393dbe`、`c2508ef`、`86fe97b`、`e255905`、`beff06c`、`29f727c`、`fedf3f0`、`8ca714e`、`2c46732`、`3bc1670`。其中 V523 临时测试路径已删除并统一为 V525-01，避免与 PRE-09 既有 V523 单元编号冲突。


## PRE-05/R5 — 角色水合集成与能力传授者门禁（2026-12-29）

**历史阶段记录：** 本节编写时 V525-01/V526-01 最新 HEAD 尚待 CI；后续 Run #1342 已在闭合 HEAD 完成全部相关验证，R6 是当前权威状态。

- V525-01 新增真实 Zustand 自定义持久化适配器集成覆盖：从模拟 IndexedDB 返回包含男性角色 `LINGERIE: null` 的角色存档，实际调用 `storage.getItem` 水合入口；确认拒绝载荷且既有 ECS 实体映射保持不变。该用例并入 `test:v525-pre05-female-only-slot-structural-invariant`。
- 新审计发现 `teachAbility` 先前只校验接收者是否满足学习资格，没有校验授课者自身是否有资格使用该女性专属能力；旧档/导入注入的男性能力记录可能被用于发起传授。V526-01 在授课前置检查及命令 mutate 内对授课者分别执行 `assertDualCultivationAccess`，接收者的 `validateAbilityLearning` 与既有关系/时间/命令语义保持不变。
- V526-01 专项源契约测试 `tests/v526-pre05-female-only-ability-teaching-gate.test.mjs` 已接入 `npm test` 和 PRE CI。
- 历史时点状态：V525-01 的真实水合集成和 V526-01 的授课者门禁当时尚待最新 HEAD 对应的 GitHub Actions 运行；Undo 与 SaveBundle 集成缺口随后由 Run #1342 闭合。不得将此旧状态视为当前开放项。
- 单元去重：V411=物品女性专属标记/装备/使用/转移；V525-01=角色装备栏结构与持久化边界；V526-01=女性专属能力传授的授课者访问门禁。三者边界互斥，不再建立重复单元。


## PRE-05/R6 — 全生命周期验收闭合（2026-12-29）

**状态：CLOSED（R6 闭合时审计范围内）。** 闭合时源代码/测试 HEAD 为 `034cc837694f8988a179e3aeb93138dcf78d6d5b1e5b2da9c171d40e24cdb459`；该 SHA 是闭合时历史检查点，不代表当前分支 HEAD。GitHub Actions Run #1342（52348719305）在该 HEAD 上 169/169 步骤完成，零失败、零取消，完整 TypeScript 检查和生产构建通过。

闭合证据：
- V525-01：规范规则对女性角色允许两槽字段；非女性角色（含非女性主角）任何一个 own key 即拒绝，null 亦拒绝。ECS add/update/fromJSON/toJSON、Store 归一化、SaveBundle 预检、TurnSnapshot 校验均接入。
- V367：实际 CharacterStore IndexedDB 持久化适配器水合测试使用规范枚举值“情爱内衣”，对男性角色拒绝并验证原 ECS 实体映射未被替换。修正了之前测试误用枚举标识符 LINGERIE（实际持久化键为中文枚举值）造成的假阴性。
- SaveBundle：非法 ECS 状态在 canonicalization 阶段拒绝；importFullSave 的校验顺序被回归断言固定在 save barrier、备份读取及替换提交之前。
- V372：实际 TurnTransaction Undo 回滚路径使用规范枚举值“情爱内衣/情爱丝袜”，验证非法快照在 ECS/GameStore/WorldStore 替换前拒绝；保留 restoring 检查点与锁，修复快照后可重试成功。
- V526-01：授课者和接收者资格、男性主角/男性 NPC 悟道双修分支隐藏、战斗技能选项过滤与旧选择清理、女性专属物品 Equip 操作隐藏均通过；转移和主角出售路径保持独立。
- 既有 V411/V335、V336—V342、V496—V498 等女性专属物品/能力/场景回归门禁在同一完整工作流通过。

闭合单元唯一登记：
1. V411：femaleOnly 物品标记、使用/装备资格、所有权转移语义。
2. PRE-05/STRUCT-SLOT-01（V525-01）：角色装备栏结构存在性与持久化/恢复边界。
3. PRE-05/ABILITY-INTERACTION-01（V526-01）：女性专属能力授课者/接收者资格及 UI 交互入口。
三者边界互斥，均已闭合；禁止为相同目标另建重复单元。

未实现的通用消耗品执行服务不是 PRE-05 遗漏；当前仓库没有该执行机制，本轮没有擅自发明消耗品玩法。既有双修场景中男性主角作为场景对手方/发起方的设定保持，不把“场景参与”误判成男性角色拥有或使用女性专属能力。
