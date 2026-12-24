# PRE-07 V441：普通成员 MemberCohort 与军事 UnitTemplate / UnitCohort 聚合模型

## 1. 对照阶段扩展要求

《VN Simulator V20.72.0—V20.80.0 阶段详细内容扩展》要求：
- Territory Population（区域人口）、普通组织 Member Cohort、Military Cohort 和 individual Character 分开统计；
- 普通成员群体保存数量、性别、成员等级、修为/精神修炼等级、悟性/精神/魅力等资质分布、组织职位分布与贡献统计；
- 军事编制使用 UnitTemplate 和 UnitCohort，不为每名士兵创建完整 NPC Character；
- 单位模板明确类别、战斗职责、招募资格、性别/修为/精神/资质门槛、装备、功法、丹药/医疗补给、移动能力、招募/训练/薪资/维护成本；
- 军事 Cohort 记录数量、军阶、性别、修为/精神、资质、装备配置、补给、士气、训练、经验和可追溯贡献；
- B 层成员五阶与 C 层组织职位五阶分离；军事单位军阶是第三个独立维度。

V441 仅建立数据契约、领域校验与只读聚合计数，不做自动招募、NPC 生成、武器物品扣除或军饷扣款。

## 2. 新增模型

新增 domain/factionCohortRules.ts 与 domain/v441ModelExtensions.ts，Faction 可选持有：
- memberCohorts：普通成员/正式会员聚合群体；
- unitTemplates：该 Faction 的军事单位招募模板；
- unitCohorts：按模板组织的军事编制群体。

旧 Faction 不含这些数组时保持未建模，不从 members[] 姓名列表或旧 Character 自动推断、批量复制、迁移或补齐 cohort。

### 2.1 MemberCohortV1

每条记录保存：
- 稳定 cohortId、宿主 factionId、可选组织分支 factionId；
- membership programKind 与 memberKind；
- count；
- 性别分布；
- ageInDays 与 Character charm 数值的精确分布，并分别记录未评估人数（不把未知值等同于真实零岁/零魅力，也不把年龄折算或魅力值阈值凭空猜成固定分段）；
- B 层 membershipTierDistribution（1–5）、membershipStatusDistribution（active/suspended）和 joinedAtHoursDistribution（含未评估数量）；
- cultivation / spirit skill tiers（0 表示未评估，1–12 为已评估修行/精神技能）；
- 11 项战斗属性（enlightenment、strength、agility、constitution、gold/wood/water/fire/earth/wind/thunder control）的主阶 + 子阶联合分布，使用 tier:subTier 组合桶，保留原 Character TieredStat 的两级结构；
- 按相同技能集合聚合的 skillProfileDistribution，遵循现有 Character Skill 字段 name/type/tier/subTier/currentEP；对 AbilityRecord 扩展仅额外保存 category/subCategory/qualityTier/proficiency，不向基础 Skill 虚构分类字段；画像组 + 未评估组人数必须等于 cohort count；
- 14 项 Character AptitudeStat（cultivation、spirit、enlightenment、strength、agility、constitution、charm、gold/wood/water/fire/earth/wind/thunder affinity）分布（0 未评估，1–5 资质阶）；
- C 层 organization position 分布快照与未分配职位人数；
- contributionPointsTotal + append-only event-backed receipts；
- 建立/更新时间、执行者、来源事件和 revision。

programKind 到 memberKind 有集中映射；例如 school-student→student、sect-member→sect-disciple、generic-member→ordinary。非法交叉组合拒绝保存。

成员五阶是 B 层会员/学员等级；职位分布是 C 层职位快照；技能 1–12、资质 1–5 是个人能力聚合，三者不得混写。

### 2.2 UnitTemplateV1

单位模板独立描述：
- unit category / combat role；
- requiredGender；
- requiredCultivationTier、requiredSpiritTier；
- requiredAptitudes，包含 charm；
- requiredSkills（SkillType、最低技能主阶/子阶）；
- equipmentItemIds、techniqueItemIds、medicineSupply；
- movementCapabilities（land/water/air/space）；
- recruitmentCostPerMember、trainingCostPerMember、salaryPerMemberPerWorldDay、maintenanceCostPerMemberPerWorldDay；
- active 状态、创建者、创建时刻、sourceEventId、revision。

模板只声明资格/标准与成本参数，不表示已招募或已自动扣除任何物品、货币、药物。

### 2.3 UnitCohortV1

军事单位 Cohort 保存：
- unitTemplateId、FactionId、count；
- 军事等级 1–5 分布（不等同于 B 层会员或 C 层职位）；
- 性别、修为/精神等级、四类资质分布；
- equipmentSetDistribution + 未配装备人数；
- supplied / undersupplied / critical 三类补给状态；
- moraleBasisPoints、trainingBasisPoints、experienceTotalPoints；
- battle/mission/defense/medical-support 等可核验贡献事件收据；
- 建立/更新时间、更新者、sourceEventId、revision。

UnitCohort 是聚合编制；单条 100 人的 UnitCohort 不会在数据层生成 100 个 Character。

## 3. 集中校验

FACTION_COHORT_RULESET_V1 设定 count、collection、distribution、receipt、贡献积分与单人每日货币成本上限。

### Member Cohort 校验
- count 与各项性别/会员等级/修为/精神/资质分布总人数必须相等；
- programKind/memberKind 必须匹配；
- 组织单位 factionId 必须真实存在；
- C 层职位快照 count + unassignedPositionCount 必须等于 cohort count；
- 职位名称通过全局内容禁令；
- 贡献积分总数必须与 receipt 明细之和相等，事件 ID/receiptId 不能重复，时间单调；
- 必须有稳定 source/provenance/revision。

### Unit Template 校验
- 所属 Faction、templateId、名字和说明合法且唯一；
- 类别、战斗职责、性别、修为/精神/资质、SkillType/技能主子阶范围有效；
- 装备/功法/医疗物资引用格式正确且不重复；
- 至少一个移动能力；
- 招募、训练、薪资、维护成本均为非负安全整数；
- 创建 Actor、来源事件、时间与 revision 完整。

### Unit Cohort 校验
- 真实 host Faction + 有效 active UnitTemplate；
- count 与军阶、性别、修为、精神、资质、装备数量和补给状态分布总人数一致；
- 士气/训练 basis points 在 0–10,000；
- 军事贡献只接受 verified battle/mission/defense/medical-support 类型事件；
- contributionPointsTotal 必须与收据相加一致，事件来源与时间完整；
- 单个 UnitCohort 不允许脱离有效 UnitTemplate 单独存在。

validateFactionCohortWorldGraph 遍历完整 Faction Graph，拒绝重复 FactionId、重复 cohortId/templateId、错误引用和集合越界；旧组织不含 cohort 字段时保持合法。

## 4. 与既有游戏系统的守恒边界

- B 层会员 membershipRecords 仍是当前正式成员/学员身份事实；MemberCohort 是聚合统计/后续批量模拟结构，不替代个人记录、不自动创建 Character；
- C 层 roleAssignments、职位 1–5、职业合同/工资仍是现有组织职位与职业服务；成员 cohort 职位分布只是聚合投影，不据此发放任命；
- Territory Population 与 Country/City population 不因 Cohort 创建而增加/减少；
- 军事 UnitCohort 不写入 NPC Character、关系/好感、WorldStore NPC 日程或 CharacterStore；不创建“每名士兵”；
- UnitTemplate 的装备、功法、丹药和薪酬字段仅是模板需求，不自动创建物品、扣库存、扣钱或发工资；
- 旧版 members[] 姓名兼容字段不迁移成 cohorts，不与 MemberCohort 双计数；
- V441 不改动玩家/剧情双模式或已有战斗/修行/职业/关系/内容规则。

## 5. 测试与 CI

新增 tests/v441-member-military-cohort-models.test.mjs、独立 test:v441-member-military-cohort-models npm 脚本、workflow path filters 与 CI 步骤。

覆盖：
- 合法 MemberCohort 与 UnitTemplate/UnitCohort；
- 性别、年龄及未评估人数、魅力值及未评估人数、B 五阶、Skill/AbilityRecord 技能档案、11 项战斗属性主/子阶、完整 14 项资质、职位、装备、补给各分布总数；
- skillProfile 含有效 SkillType、技能分类/子类和主/子阶，并且所有技能档案组 + 未评估组人数等于 Cohort 总数；
- programKind 与 memberKind 映射；
- 组织岗位分布与分支 Faction 引用；
- 贡献积分/来源事件收据总数一致；
- prohibited content、非法技能/资质等级、非法成本、未知模板/组织引用；
- 军事收据只接收可核验战斗/任务/防御/医疗支援来源；
- 世界 Cohort 图谱中 template/cohort IDs 唯一；
- 旧组织仍保持可玩、不生成 cohort；
- aggregate counts 与 Character 列表、成员姓名、Country/City population 分离；
- 100 人的单位 Cohort 不产生 100 个 Character。

## 6. 尚未完成项

- V441 还没有招募申请、资格审核、训练流程、招募成本扣款或 UnitCohort 创建命令；
- 尚未提供 Cohort 人员/军队模板编辑 UI、组织名册和 TerritoryState 人口/军事分布图；
- 尚未实现“从 Cohort 明确选出 1 人 → 原子创建唯一 Character → 从 Cohort count/对应分布减 1 → 回读/事件审计”的个体化操作；
- 尚未把 Cohort contribution 与 V436/V428 的真实工作贡献收据统一为按 Cohort/个体拆账的不可重复事务；
- 尚未实现军饷批量结算、训练/装备/丹药库存消耗、战损/补充、士气/补给压力与实际战争事件的联动；
- Territory Population 仍需要独立的区域人口模型和来源统计，不能简单把 MemberCohort + UnitCohort 当成全部人口；
- V441 不代表 PRE-07、V20.77 或整个 V20.72.0 前预备工程完成。

## 7. CI 状态

V441 领域模型、Faction 可选扩展、测试、npm script、workflow path filter、独立 CI 步骤和本报告已提交到 feature/pre-01-02-technique-progression。必须以最新 HEAD 的完整 GitHub Actions 成功作为 CI_VERIFIED 判据；此前 V431 曾暴露 organizationStructure 未持久化的真实生产缺口，现已补入服务，并同步将测试检查调整为 nextCountries 全图校验后保存。
