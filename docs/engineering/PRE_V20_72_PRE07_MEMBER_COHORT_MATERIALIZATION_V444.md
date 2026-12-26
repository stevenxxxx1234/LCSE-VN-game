# PRE-V20.72.0 / PRE-07 — V444：MemberCohort 单成员原子个体化与完整 Character 还原

## 阶段边界

V444 接续 V441（MemberCohort / UnitCohort 聚合模型）、V442（独立 TerritoryPopulation 人口普查）及 V443（联合画像筛选）。V444 只负责从已经明确选择、画像人数恰为 1 的 MemberCohort 联合画像中，原子地生成一个独立 Character，并把同一人的 B 层会员账本和 C 层任命恢复到现有正式模型。

它不创建或改写 UnitCohort 军事人员，不根据区域人口或边际统计自动生成 NPC，不将职业资格当成在职合同，也不把 Location 推断为公民/居住身份。

## 可转换前置条件（fail-closed）

只有同时满足以下条件才允许提交：
- 调用者是世界中存在且存活的该 Faction Owner / Controller；
- Faction 的 B 层 MembershipPolicy 有效，Cohort、Faction、组织分支、职位及所有关联资料通过完整领域校验；
- 被选中的联合画像 count === 1，有稳定 profile/event ID；
- 性别已知、年龄已评估、身高/体型符合性别枚举、魅力值已评估；
- 修为与精神等阶/子阶均已评估；11 项战斗属性及 14 项资质均完整；
- Skill/AbilityRecord 与 Profession 画像已评估；B 层 membership tier/status/join time、完整会员账本快照及来源凭证存在且能由原规则校验；
- 若有 C 层职位，必须有完整原职位类型、职称、任命时间、任命来源和等级/贡献记录快照；
- 完整 Character 额外值快照通过文本内容禁令、结构、ID、资产/装备/物品所有权及运行时引用验证；
- 每条 AbilityRecord 必须能被现有 normalizeAbilityList 原样还原；若规范化会增删/改动字段，拒绝转换，不静默降级为基础 Skill。

多人共享的画像行永远不能直接转换为多个 Character。V444 当前只接受单人画像；不从共同贡献收据复制多份账本。

## Character 值与现有规则

不对已有系统重造公式：
- 修为、精神、资质、战斗属性和 Skill/AbilityRecord 直接承接联合个体画像中的实际记录；
- Charm 由 CharacterStore 的既有 Charm 公式重新计算，并在写入前/写入后与画像预期值核对；
- 总寿命由现有 calculateLifespan / 数值规则包计算，快照只保存真实 lifespanBonusDays 和 lifeSupportHistory，不允许手动指定总寿命；
- Character 的 description、personalityTraitsText、motivation、preferences、height、location、assets、equipment、inventoryItems 等由调用界面明确给出的快照提供；默认空值仅代表明确空集合，不生成虚构人物经历；
- Profession 资格写入独立的 professionQualifications；不能把资格当成在职合同。V444 还要求 employmentContractsAssessed=true 并保存完整 employmentContracts：显式空数组表示无合同；非空则按 Character.professions 恢复雇主、岗位、合同状态、薪资结算游标/小数余数及排班。未评估时拒绝转换，避免把实际雇佣关系或薪资进度清空；
- activeCultivationMethodId、activeSpiritMethodId、防御/身法选择、完整 activeTechniqueLoadout 和完整 AbilityRecord runtime/progression/source/template metadata 原样保留，校验技能 ID/栏位真实相符；
- territorialAffiliations 单独保存并通过 A 层 Country/City/MilitaryFaction 参照校验；不从人物 Location、B 层会员或 C 层职位推断居民/公民/军籍；
- 不生成 relationships、affinities、NPC 关系证据或新的角色历史；女性 Character 的空情爱状态卡仍沿用既有 Character 初始化入口规则，不改写其规则。

## B/C 层与聚合账本事务

- B 层 MembershipRecord 从快照恢复，保留原会员状态、会员阶级、最高阶级、joined/updated 时间、qualificationEvidence、贡献积分/消费/服务时长/考勤以及原始 contributionReceipts；不新收会员费用、不重新发贡献收据。
- 学校学员的 Faction.enrollments 独立于 B 层 MembershipRecord。school-student 个体化必须保存 annualStudyYear 与 annualStudyTierUsed；通过同一权威事务恢复 enrollments 并在 WorldStore 回读。缺少学员课程额度快照时拒绝转换，不把年度已用额度重置为 0。
- C 层职位通过既有 assignFactionRole/职位快照恢复，保留 roleKind、title、assignedAt/source 与组织职位层级/贡献快照；会员效应采取 preserve 语义，不重复改变 B 层。
- Cohort 个体化用 decrementMemberCohortForMaterialization：只扣所选单人画像一份人数、对应边际桶/技能职业/位置/贡献收据；该会员原有 B 层收据转移到该唯一 Character 对应 MembershipRecord，不继续留在 Cohort 聚合账本中。
- 事务复查 membership ID / CharacterId / display name，不覆盖任何已有 Character；在外层 authoritative mutation 下写入 CharacterStore、CharacterInventoryStore、EroticStatusStore 和 WorldStore，随后从已提交 Store 回读并核对。
- turnTransaction 既有快照已覆盖 Character inventories、世界/角色及情爱状态等参与者；在末端写入失败时外层事务回滚，不保留半个 Character 或半份 Cohort 扣减。
- request/command/event 幂等键保证同一请求回放不会再次创建 Character 或重复扣减。

## 界面

Faction 的 MemberCohort 面板复用 V443 联合画像筛选器，列出已画像且满足 AND 条件的画像行，明确显示画像人数、会员状态/阶级、修为/精神、技能/职业资格和职位。只有授权 Owner/Controller 能执行；只有 count === 1 才启用个体化。

执行前界面收集 Character 额外值、身高、延寿加成/历史、所在地、资产、装备、物品栏、当前功法/精神功法/身法/防御选择、TechniqueLoadout 及独立 TerritorialAffiliations。JSON 输入在提交前必须可解析成对象/数组；后端仍会重复严格校验并回读。

## 已提交文件与验证

- domain/factionCohortRules.ts：完整 Character snapshot、AbilityRecord 扩展、活跃功法栏位和 A 层 affiliation 校验；V441/V443 的联合画像边际校验继续有效。
- services/factionCohortMaterializationService.ts：单成员权威转换、B/C 恢复、Inventory ownership、Character/World/Inventory readback。
- components/FactionMemberCohortPanel.tsx、components/FactionScreen.tsx：筛选和明确录入快照的实际 UI，并显示学员课程额度及独立雇佣合同评估状态；未评估不可转换。
- domain/v444ModelExtensions.ts：非雇佣职业资格投影字段。
- tests/v444-member-cohort-materialization.test.mjs：单人转换、B/C 收据/任命、Character 派生 Charm/寿命、库存/物品、身份/位置/功法快照、幂等、缺失数据拒绝、非规范 AbilityRecord 拒绝及 late WorldStore failure 回滚。
- test:v444-member-cohort-materialization 和 .github/workflows/verify-pre-01-02-technique.yml：单独构建及 V444 gate。

验收状态：V444 已在 Run #950（`51975539484`）中通过。该运行基于代码验证基线 `dbdb5ad51432b248fbe4dd733a1e2356eb754a5010bbd2e490116ef5d1b8d75e`，V444 工作流步骤 `Run V444 transactional MemberCohort materialization`（step 63）为 `completed/success`；同一运行的全仓 TypeScript 检查、生产构建，以及 V441、V443、V442、V371 和既有回归均成功。当前 feature HEAD `31b84a3e11ef4057420ea4858411a5f47f02ec7075bf83f7d4bd2622f8174310` 相对该验证基线只有本实时交叉核对文档变更（已通过 commit compare 核实），没有代码差异，因此 V444 的代码与测试可标记为 CI 已验证。该结论只关闭单人 MemberCohort 物化事务，不等于整个 PRE-07 或预备阶段验收完成。任何后续测试错误仍须先判断真实机制/夹具边界，不通过放松授权或删除校验来“修绿”。

## 仍未完成的 PRE-07 项

- V444 没有把整个 MemberCohort 批量展开为 Character；多人成员仍保留聚合存储，需要下一阶段明确、分批、带容量控制的个体化/拆分流程。
- UnitCohort 的军事人员个体化、装备/补给实际物品与资源扣账、军事任命/服役/伤亡/退役来源事件仍未实现。
- 新的 Character 仍未基于 Cohort 自动生成真实个人关系、亲属/社交网络或 NPC 行为目标；禁止从群体统计推断。
- Character 技能的 canonical 能力来源、技能书/模板定义引用完整性仍需要跨存档/世界图的引用核验；当前 V444 拒绝任何 normalizeAbilityList 会改变的数据。
- TerritorialAffiliations 可以按有效快照还原，但更复杂的居民迁入迁出、公民资格、军籍与现实地理治理事件仍由已有 A 层服务管理，V444 不创造这些身份。
- PRE-07 尚未完结；后续须继续逐条核对 V20.72.0—V20.80.0 扩展文件，推进 PRE-08 组织层级与治理、PRE-09 职业关系、PRE-10 招募/面试、PRE-11 长期世界 tick、PRE-12 存档/生成等预备工程。该版本不能标记为 V20.72.0 前全部预备工程完成。

## 不变量

V444 不改变双模式互动入口/场景规则，不更换 shared CharacterId 或既有关系 SSOT，不将 Member/UnitCohort 人数写进 TerritoryPopulation，不把职业资格变成 employment contract，不从 Location 推断 A 层身份，不削弱 Owner/Controller 权限，不把未知数值当作零值，不改变性别限制/双修规则，不绕过全局内容禁令，不凭空生成 NPC 人物关系或个人经历。


## V444 snapshot text normalization correction (2026-12-25)

The exact CI predicate diagnostic showed only `description` mismatched: the raw profile used a full-width Chinese comma while `assertWorldTextAllowed` returned the canonical ASCII comma form. The Character candidate had copied raw description but the readback contract compared it to the canonical form. All other snapshot/readback predicates matched.

Candidate construction now canonicalizes description, personality, motivation, location, preferences, profession qualifications, and employment-contract text. The same helper projections are shared with readback validation, preventing a second independently maintained normalization implementation. The temporary CI diagnostic instrumentation has been removed; the V444 fixture now asserts the canonical stored description.

No gameplay, A/B/C identity, membership/appointment authority, salary cursor/fractional remainder, schedule, relationship, dual-mode, global content prohibition, transaction, rollback, or idempotency rule is changed. Exact-head CI remains required before V444 acceptance.
