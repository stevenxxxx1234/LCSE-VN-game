# PRE-V20.72.0 / PRE-08 — V509：初始势力快照中的角色股权身份捕获与重绑定

## 工程单元身份

- 编号：PRE-08 / V509
- 目标：补齐 V508 之后的初始世界模板边界：股权持有人虽已是实时 CharacterId 引用，但保存为 InitialFactionSnapshot 后，仍必须随快照捕获、导入和新世界身份重绑定。
- 不重建势力组织/股权系统，不更改持股比例、控制权、总部/分支语义。

## 审计发现

`createInitialFactionSnapshot` 原先只捕获成员、职位、申请、雇佣/入职、学员和 leader/owner/controller 等 CharacterId。组织结构中的 `equityHoldings[].holderKind='character'` 未纳入身份引用集合。

这导致一个非成员股东可能不在 `memberCharacterSnapshots` 中；模板应用时 `remapInitialFactionSnapshotReferences` 也不会改写其 holderId。新世界可能把旧世界 CharacterId 原样带入，从而产生悬空股权引用。

## 实现

- 快照创建时，将所有角色型 equity holder 的 holderId 纳入引用闭包；缺失或无法唯一解析的角色会使快照创建失败。
- 快照验证时，将角色股权持有人纳入 referenced CharacterId 集合；没有对应 memberCharacterSnapshot 的快照拒绝通过。
- 快照创建和验证均拒绝被引用角色出现同名但不同 CharacterId 的歧义，因为新世界模板重绑定沿用既有唯一姓名映射；不猜测股东身份。
- 模板重绑定时，股权持有人通过与成员/职位相同的唯一姓名映射重新绑定为新世界 CharacterId；缺少映射立即失败，不保留旧 ID。
- Faction 类型股权持有人不受此改动影响，FactionId 的引用规则仍由 V506 管理。
- 该改动复用既有快照哈希和身份映射，不新增第二套人物库，也不改变人物/关系权威数据源。

## 测试

新增 `tests/v509-initial-faction-snapshot-character-equity.test.mjs`，覆盖：
- 非成员股东被捕获为快照必要身份；
- 快照身份闭合校验通过；
- 新世界重绑定将 equity holder 指向新 CharacterId，并保留 shareBasisPoints；
- 缺失股东角色时快照创建 fail-closed；
- 成员与股东姓名重复时快照创建 fail-closed；
- 删除快照成员后哈希/身份闭合验证失败。

新增 npm script `test:v509-initial-faction-snapshot-character-equity` 并加入受保护 workflow。Run #1010（`51995378461`）已通过全仓 TypeScript、生产构建和此前 132 个回归步骤，但 V509 独立测试编译因未加载 factionIdentityRules 的模块增强而失败；已在快照规则中显式引入该类型增强，并把 factionIdentityRules 纳入 V509 编译入口。Run #1014（`51996502589`）包含修正后的 V509 与 V510，当前 pending。未通过前不标记 CI 验收通过。

## 不变量

- FactionId 与 CharacterId 身份不混用。
- 股权不自动推导运营/治理控制权。
- 组织股权持有人是 CharacterId 的真实入边；快照不能遗漏或沿用旧世界 ID。
- 不改变双模式、人物关系权威源、现有玩法和全局内容禁令。
