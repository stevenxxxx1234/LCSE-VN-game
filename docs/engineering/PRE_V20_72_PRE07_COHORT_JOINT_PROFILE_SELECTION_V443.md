# PRE-07 V443：MemberCohort / UnitCohort 联合个体画像索引与资格筛选

## 1. 目标与阶段对应

V441 建立了普通组织成员 MemberCohort 与军事 UnitTemplate / UnitCohort 的聚合数据结构；V442 将地理区域 Population 与组织/军队聚合统计分离。V443 补齐二者之间的精确查询层：

- 可按单个角色的联合属性画像筛选成员/士兵；
- 支持岗位、职业、技能、会员等级/状态、军阶、装备、补给等资格过滤；
- 不从年龄、性别、魅力、修为、资质和战斗属性等独立边际分布推断多条件交集；
- 已建立联合画像的人数与未建立联合画像的人数分开记录；
- 旧档缺少联合画像时，查询不虚构匹配个体、不自动生成 NPC/士兵。

V443 是个体化选择索引，不等于 V444 的“选定一名个体并原子转换为完整 Character”。

## 2. 联合个体画像结构

在 `domain/factionCohortRules.ts` 为 MemberCohortV1 / UnitCohortV1 增加可选：

- `individualizationProfiles`：联合画像记录。每条有 profileId、count、来源事件、创建世界时刻及同一群体子集的完整属性；
- `unprofiledIndividualizationCount`：仍未建立完整联合画像的人数。

联合画像保留真实 Character 属性语义：
- 性别、年龄 ageInDays、魅力值 charm；
- cultivation / spirit tiers；
- 11 项战斗属性 tier + subTier；
- 完整 14 项 aptitude，未知资质显式为 null；
- Skill 按现有 Character Skill 的 id/name/description/type/tier/subTier/currentEP 保存；分类、子类、qualityTier、proficiency 只作为 AbilityRecord 扩展字段；
- Profession 按现有 Character.Profession 的 id/name/description/type/tier/annualSalary/employerName 保存，未评估职业档案单独标记；
- MemberCohort 额外保存 B 层 membershipTier、membershipStatus（active/suspended）、joinedAtHours、C 层 positionId 快照和组织分支 FactionId；
- UnitCohort 额外保存军事军阶、装备套装与补给状态。

MemberCohort 的 terminated 记录不留在当前活动 cohort 人数中；人员退出历史继续使用既有 membership 终止流程。

## 3. 聚合边际一致性约束

联合画像不是另一个可随意独立维护的人数来源。validator 会验证：
- 联合画像各 count + unprofiledIndividualizationCount 必须等于 Cohort count；
- 每条 skill/profession 档案经过真实结构、范围、唯一 ID 与内容禁令校验；
- 联合画像的性别/年龄/魅力/修为/精神/战斗主子阶/资质/技能档案等桶是现有聚合边际桶的子集，不得比原有边际桶多；
- Member 联合画像的会员等级、状态、入会时刻、职位分布/未分配人数、组织分支引用必须保持一致；
- Unit 联合画像的军阶、装备套装、补给状态必须能由该 UnitCohort 边际汇总支持；
- malformed legacy array、重复 profileId/sourceEventId、未知 Faction/装备等错误必须返回校验错误，不得在读取/筛选时抛出不可恢复异常。

联合画像可以只覆盖 Cohort 的一部分；validator 不会假定未画像者与已画像者属性相同。

## 4. 筛选接口

### 4.1 MemberCohort

`selectMemberCohortIndividuals` 支持：
- 性别；
- ageInDays 最小/最大范围；
- Charm 数值总体范围，以及男性/女性分别的 charm 数值最小/最大门槛；
- 男性/女性分别的 Charm aptitude 门槛；
- cultivation / spirit 最低/最高等级；
- 14 项 aptitude 最低阶；
- 11 项 combat 属性 tier/subTier 最低门槛；
- SkillType、AbilityRecord 分类/子类、技能主/子阶；
- Profession ID、名称、类型、最低职业等级；
- B 层 memberKind / programKind / membershipTier / membershipStatus / joinedAtHours；
- C 层 positionId；
- 组织分支 FactionId。

查询仅在联合画像记录上作同一人全条件匹配（AND）；单个 profile count 表示符合条件的群体人数，不会对每人创建 Character。

### 4.2 UnitCohort

`selectUnitCohortIndividuals` 支持：
- 性别、年龄、魅力及性别化魅力门槛；
- 修为、精神、14 项 aptitude、11 项战斗 tier/subTier；
- 技能/职业画像；
- 军事军阶；
- UnitTemplate ID/类别/战斗职责；
- 装备套装与补给状态。

涉及 unit category / combat role 的筛选必须提供同一 Faction 的有效 active UnitTemplate；不能只根据模板 ID 文本推断单位职责。

## 5. 查询结果与未画像处理

所有查询返回：
- `matchedCount`：已建联合画像且全部条件匹配的人数；
- `matchedProfiles`：相应 profile rows；
- `unprofiledCount`：未建完整联合画像的人数；
- `selectionIndexComplete`：仅当未画像人数为 0 时为 true。

无联合画像的旧档：
- matchedCount 恒为 0；
- unprofiledCount 返回整个 Cohort count；
- selectionIndexComplete=false；
- 不允许用独立边际统计求交集，不假定“未知”是零岁、零魅力、零修为、零资质或不符合条件。

这样可以安全地报告“已知匹配人数”和“尚不能判定人数”，不会把不完整信息包装成确定的资格结果。

## 6. 测试和 CI

新增 `tests/v443-cohort-individualization-selector.test.mjs`、`test:v443-cohort-individualization-selector` 和独立 workflow gate。该门禁同时运行 V441 真实模型/联合画像功能回归，再验证 V443 selector API 和所覆盖的筛选维度。

V441 功能测试覆盖：
- 同一人多条件筛选与精确 matchedCount；
- 未知年龄不按 0 岁参与筛选；
- 14 项资质与 combat 主/子阶查询；
- 性别化 Charm 与 Charm aptitude 门槛；
- Skill/AbilityRecord 真实字段和 Profession snapshot 资格；
- B 层 membership status / join time / tier；
- C 层 position、组织分支；
- 军事 rank、UnitTemplate category、equipment、supply；
- 缺少 UnitTemplate 时拒绝按 category/role 推断；
- 未画像 legacy cohort 保持 matchedCount=0 且完整返回 unprofiledCount；
- 联合画像边际超过聚合事实时拒绝。

V443 独立门禁对筛选器 API、必要维度、边际验证器、未画像结果和功能测试引用做显式断言。

## 7. 未完成项

- 尚未提供用户可见的 Cohort 查询/名册 UI、地图人口/军队画像展示与权限可见性。
- 尚未实现“从 matchedProfiles 中选定一个明确 profile + 个体位置 → 从该 profile count 和所有对应边际分布中减 1 → 创建一个唯一 Character → 更新 B/A/C 或 Unit 状态 → 一个 DomainEvent/事务 → WorldStore/CharacterStore 原子提交与回读”的完整 V444 操作。
- 尚未实现多个世界/组织间 Cohort 的转移、拆分、合并和并发冲突解决；不能复制 count 代替真实迁移。
- 尚未把 profession snapshots 转成实时 C 层合同；筛选快照只是资格信息，不能自动聘用、改薪、终止合同或改变职业关系。
- 尚未把 military cohort filters 转为招募或战斗编组命令；不扣除武器、装备、功法、丹药或货币，也不生成士兵 Character。
- V443 不代表 PRE-07、V20.77 或整个 V20.72.0 前预备工程完成。

## 8. 不变式

V443 不修改双模式入口和玩法、不创建重复 NPC、不改变 shared CharacterId、relationships/affinities SSOT、不重写现有 A/B/C 事务；不把成员/军队人数写入 TerritoryPopulation；不改变 Character.Location、年龄、性别、资质、职位或军事身份。既有禁用内容规则继续在技能、职业、职位和查询参数等文本入口被校验。
