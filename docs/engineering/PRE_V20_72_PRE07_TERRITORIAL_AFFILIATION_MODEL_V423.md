# PRE-07 V423：A 层领地身份历史模型与角色权威投影

## 1. 本单元解决的问题

阶段扩展第 35–36 页将“领地民众或军队”列为 A 层，并明确 A 层与组织总成员（B 层）、组织运营职能（C 层）是不同身份入口。当前游戏角色的 `Location` 只描述现实/世界中的当前位置，既不能证明国籍，也不能证明居民或军籍；`Faction.members`、`memberCharacterIds`、B 层 `membershipRecords` 和 C 层职位/雇佣同样不能代替领地身份。

V423 建立 A 层可验证历史数据契约，并接入角色重建/持久化投影，尚未创建国家入籍、迁居登记或军队征募 UI/业务入口。

## 2. 领域模型

新增 `domain/territorialAffiliationRules.ts`：

- `TerritorialAffiliationRecord` 使用稳定 `territoryId`、`territoryKind: country|city` 和名称快照引用领地；名称快照不是身份键。
- `kind` 当前区分 `resident`（领地居民）、`citizen`（国籍/公民）和 `military`（军籍/服役身份）。
- 军籍必须绑定明确 `militaryFactionId`；居民/公民不能携带军队组织字段，防止把三种身份压成一个枚举。
- 每条记录包含 `affiliationId`、开始世界时刻、来源 DomainEvent ID；退出必须写 `endedAtWorldHours` 和 `endedByEventId`。
- 已结束记录保留在数组中；重新获得身份必须创建新记录，不能重新激活/覆盖历史记录。
- 角色可以同时持有多个国家/领地公民身份；单一国籍假设不作为全局不变量。取消一项国籍只结束被明确选择的那条记录，不隐式取消其他领地身份。
- 同一角色、同一领地、同一身份类型（军籍还包含军队组织）不允许多条同时 active 记录；不同国家的多重国籍、同一领地的居民+公民、不同领地的居民身份可以并存。

集中规则覆盖输入验证、重复身份、历史结束、幂等退出、时间逆序、错误军籍引用和历史记录上限。

## 3. 角色存储与兼容

新增 `domain/v423ModelExtensions.ts`，以可选字段 `Character.territorialAffiliations` 扩展角色：

- 旧存档缺少该字段时仍保持 `undefined`，不迁移、不根据 `Location` 猜测公民身份/居民身份/军籍。
- `domain/characterRuntimeExtensions.ts` 将该字段纳入角色运行时扩展白名单，使用统一规则校验后复制到最终角色投影。
- 非身份字段更新、物理地点变更不会覆盖 A 层历史。
- 畸形身份数据不会在 sanitizer 中被静默删除；角色重建明确拒绝并报告 `CHARACTER_TERRITORIAL_AFFILIATIONS_INVALID`，避免把身份数据损失伪装成更新成功。

这单元不改写 `types.ts` 的现有核心 Character 字段，不改变 Location 的原意，也不改变 B/C 层 roster、membership 或 employment 规则。

## 4. 测试与门禁

新增 `tests/v423-territorial-affiliation-runtime-projection.test.mjs`，命令 `test:v423-territorial-affiliation-runtime-projection` 并进入 PRE-01/02 CI：

- 多重国籍、居民/公民并存、军籍显式绑定军队组织；
- 缺少军籍组织、非军籍携带军队组织、重复 active 身份、重复 ID 拒绝；
- 退出只结束被选中的记录，历史行保留，幂等重放不重复结束；
- 取消一个国籍不影响其他国家国籍；同一领地居民和公民身份可并存；
- 真正运行 CharacterStore 的 `sanitizeAndCalculateStats`、ECS 写入、内存读回与后续非身份更新，确认 A 层数据不会丢失；
- 物理 Location 改变不创建或删除领地身份；
- 旧角色只有 Location 时不会自动出现 territorialAffiliations；
- 畸形身份历史触发明确错误，不静默丢弃。

## 5. 设计边界与下一步

- V423 是 A 层数据合同和角色持久化基础，不宣称已经实现入籍、居留、退籍、迁居、征兵、军籍转籍或初始世界国籍分配。
- 仍须在后续单元中验证 `territoryId` 在实际 Country/City 图中唯一且有效，明确居民/公民/军籍操作的授权主体，基于已持久化父事务生成事件并进行权威回读。
- 当前 Country/City 没有可验证的 `governingFactionId`，不能根据哪个 Faction 先出现、leader 字段、城市注册顺序或职位来猜测统治者。治理归属须在后续独立工程单元中显式建模。
- 军籍目前只能保存对明确军队 Faction 的引用，尚无正式军队编制、军衔或退伍入口；不能虚构不存在的军队结构。
- 初始世界生成不自动赋予任何已有角色国籍/居民身份；后续只有世界模板明确提供、并通过世界内容政策与结构校验的初始数据才可写入。
- V423 单元的 CI 通过不代表 PRE-07 完成，也不替代浏览器 IndexedDB、既有旧档升级、长时模拟及 Windows 实机验收。
