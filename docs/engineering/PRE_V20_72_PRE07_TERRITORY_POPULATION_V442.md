# PRE-07 V442：TerritoryPopulation 区域人口画像与 Member/Unit Cohort 独立统计

## 1. 阶段要求和边界

阶段扩展文档 pp109–120 明确区分区域人口、普通组织成员 Cohort、军事 UnitCohort 和 individual Character。V441 建立了成员/军事聚合模型，但它们属于组织/军队维度，不是地理区域全部人口。

V442 建立独立的 Country/City `TerritoryPopulation` 人口状态：
- 区域 Population 总数和人口画像由 TerritoryPopulation 独立持有；
- MemberCohort 是组织成员/学员维度；
- UnitCohort 是军事编制维度；
- Character 是个体角色维度。

这四类数据不得相互求和或互相自动生成。组织成员可能居住在其他地区；士兵可跨区域驻扎；没有被分配到 Cohort 或 Character 的普通人口仍属于 Territory Population。

## 2. 数据结构

新增 `domain/territoryPopulationRules.ts` 与 `domain/v442ModelExtensions.ts`，Country / City 增加可选 `territoryPopulation`。

`TerritoryPopulationStateV1` 保存：
- territoryId / territoryKind、schemaVersion / rulesetId、revision；
- totalPopulationCount；
- 性别人数分布（男性/女性/未知）；
- 精确 ageInDays 分布与 unassessedAgeCount；
- Character charm 数值分布与 unassessedCharmCount。Charm 数值不等于 charmAptitude；
- 修为与精神技能 0–12 阶分布；
- 11 项战斗属性主阶/子阶联合分布；
- 完整 14 项 AptitudeStat 分布（cultivation、spirit、enlightenment、strength、agility、constitution、charm、金/木/水/火/土/风/雷 affinity）；
- skillProfileDistribution：按现有 Character Skill 的 id/name/description/type/tier/subTier/currentEP 及 AbilityRecord 可选 category/subCategory/qualityTier/proficiency 技能集合形成互斥画像桶，保留未评估人数；
- 更新时间、Actor、sourceEventId、append-only transition history。

人口画像允许属性尚未评估，但未评估人数必须单独保留；未知不等于零能力，也不能从世界生成文本推断。

## 3. 规则与校验

TERRITORY_POPULATION_RULESET_V1 集中限制人口、年龄、魅力和画像桶最大值。

- 性别分布必须总计等于 totalPopulationCount；
- 年龄/魅力数值桶 + 对应未评估人数必须等于总人口；技能档案按 Character Skill/AbilityRecord 的真实字段（包括稳定 SkillId 与说明）校验，并拒绝被全局内容禁令禁止的技能名称/分类；
- 修为/精神等级分布必须总计等于总人口；
- 11 项 combatStats 每项都以 `tier:subTier` 为联合桶键，合法主阶 0–12、子阶 0–4，所有桶人数总和相等；
- 14 项 aptitude 分布逐项校验 0–5 阶，0 表示尚未评估；
- skillProfileDistribution 中每个档案含 SkillType、分类/子类、技能主阶/子阶；画像档案人数 + 未评估技能画像人数必须等于总人口；
- 所有来源 transition ID 唯一，revision 连续递增，Actor、世界时刻和 sourceEventId 完整；
- 全图 validator 检查 Country / City 的 PopulationState 目标 ID / kind；
- City 有既有 population 数值字段，City TerritoryPopulation.totalPopulationCount 必须与该 City.population 同步；不一致会失败，而不是静默任选一个值。Country 类型没有旧 population 标量，因此 Country 初始化必须由根治理主体显式提供普查总数，不从城市列表、成员 Cohort 或其他来源猜测；
- getTerritoryPopulationSnapshot 返回脱离原 WorldStore 对象的只读快照。

## 4. 初始化和变更语义

`createInitialTerritoryPopulationState` 初始化时将整个总人数放在未知性别、未评估年龄/魅力、未评估技能画像、修为/精神/战斗属性 0 桶和资质 0 桶：
- 初始化不创建人物；
- 不推断年龄、性别、魅力、技能/资质；
- 不从 `members[]`、MemberCohort、UnitCohort 自动迁移；
- 不覆盖原 Character、relationships / affinities、NPC world-memory 或 Location。

`applyTerritoryPopulationPatch` 要求提交完整协调的替代分布：总人口变化必须同时提供相符的各分布/未评估人数，不接受“只改总数”造成隐藏人口差；no-op 不产出伪 transition。

V442 当前已提供根治理章程 Controller 授权的初始化、普查替换和仅画像更新命令，使用既有 executeAuthoritativeMutation、WorldStore 写入和提交后回读。Country 总人数首次初始化必须显式提供；City 可使用其既有 population 数值。画像更新不允许改变总人口，普查调整必须提交完整协调的全部分布。迁入迁出/出生死亡事务留待后续单元按源/目标双账本和来源证据接入。

## 5. 测试与 CI

新增 `tests/v442-territory-population-model.test.mjs`、`test:v442-territory-population-model` 和独立 GitHub Actions 步骤，覆盖：
- 全未知人口初始化；
- 性别、ageInDays、charm、修为、精神、战斗属性、14 项 aptitudes 和 skill-profile 的一致人口总数；
- 多维完整画像更新与 revision history；
- WorldStore Country / City 绑定与旧 scalar population 对账；
- 快照脱离存储引用；
- 年龄/魅力越界、战斗主/子阶桶越界、总人数不一致、no-op patch 拒绝；
- legacy Country/City 只有旧 population scalar 时仍未建模，不生成画像；
- 静态守卫：该人口领域模块不调用 CharacterStore，不自动生成个体。

## 6. 尚未完成项

- V442 不实现 Census 官员权限、区域人口增减命令、迁入迁出、出生/死亡、难民/临时人口、人口自然增长或移民机制；
- 不从 MemberCohort / UnitCohort 推断 territory population，也不把 CohortCount 加入人口总数；
- 不生成 NPC 或士兵 Character，不实现“选中一个成员从 Cohort 原子转成单一 Character”的业务命令；
- 不实现人口对劳动力、消费市场、住房、治安、学校、税基、粮食/医疗需求的经济影响；
- 不处理跨区域迁移的源/目标双账本原子事务、人口政策/户籍/家庭关系和个体身份延续；
- 旧 City.population 与新 TerritoryPopulation 的初始化为显式授权命令；Country 旧档没有 population scalar，不自动从 City 列表推断根总人口；旧画像不自动回填；
- V442 不代表 PRE-07、V20.77 或 V20.72.0 前所有预备工程完成。

## 7. CI 状态

领域代码、Country/City 可选扩展、权威 Census/画像服务、专项测试、独立 npm 脚本、workflow path filters 和 CI 步骤已提交到 `feature/pre-01-02-technique-progression`。必须以最新 HEAD 的完整 GitHub Actions 成功作为 CI_VERIFIED 判据；当前阶段仍需继续完成可授权的 Census 事务、人口迁移与旧档升级保护。
