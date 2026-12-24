# PRE-07 B 层五级成员政策领域单元（V416）

## 1. 本单元范围

V416 只完成通用成员等级与贡献累计的确定性领域契约，不把它误报为完整成员申请/审核、职位、领地居民体系已经完成。

本单元实现：
- 独立的五级成员政策，五级名称、说明和门槛均可配置。
- 组织特定默认成员计划：学校学生、宗门成员、商业订阅会员、协会成员、政党/政府成员、通用成员。
- AND 与 OR 组合资格：每级可同时要求若干必须满足的指标，并要求若干个备选资格组达到最低数量。
- 独立成员记录、贡献收据、累计贡献积分、累计消费、服务时长、出勤次数。
- 当前资格等级与历史最高等级分离，支持按当前资格升降级，或按最高已达等级保留。
- 贡献收据使用稳定 ID 幂等；同一 ID 不同内容冲突，防止重复结算。
- 成员状态 active / suspended / terminated 的独立生命周期。

## 2. 模型和写入边界

新增：
- `domain/factionMembershipRules.ts`
- `domain/v416ModelExtensions.ts`

`Faction` 只新增两个可选字段：
- `membershipPolicy?: FactionMembershipPolicy`
- `membershipRecords?: FactionMembershipRecord[]`

记录用 `factionId` 与 `characterId` 做稳定身份归属；组织存档中未出现新字段时，旧数据保持结构兼容。该领域单元不自动从 `Faction.members`、`memberCharacterIds` 或 `Faction.enrollments` 推导新成员，也不从 Profession 雇佣合同推导成员身份。

`FactionEnrollment` 继续代表既有学校/课程注册和年度学分预算，不被重用为普通组织会员账本。A 层领地居民/国籍/军事身份和 C 层雇佣/职位任命继续独立。

## 3. 默认规则

| 组织类别 / 计划 | 五级示例 | 核心资格依据 |
|---|---|---|
| 高中/大学（school-student） | 普通、优秀、精英、天才、序列 | 出勤 + 考试成绩、修行资质/修为、表现中的多个资格维度 |
| 宗门（sect-member） | 外门、内门、精英、核心、序列 | 贡献积分为基础，并组合修为、资质、职位级别或表现 |
| 商业订阅会员（commercial-subscriber） | 普通会员、银卡、金卡、铂金、钻石 | 累计消费；默认最高等级保留 |
| 协会（association-member） | 普通成员、活跃成员、骨干成员、资深成员、荣誉成员 | 贡献积分 + 服务时长/出勤/表现 |
| 政党/政府成员（party-member） | 普通成员、积极成员、骨干成员、核心成员、高级成员 | 使用可配置通用复合规则 |
| 通用成员（generic-member） | 普通成员、优秀成员、精英成员、核心成员、序列成员 | 贡献积分 + 服务时长/出勤/表现 |

公司和通用组织默认不自动开启会员计划；公司只有明确选择 `commercial-subscriber` 或其他成员计划后才启用。这保留“纯运营企业只有 C 层岗位、无 B 层会员制度”的情况。

这些数值属于 V416 的版本化初始规则，后续可依据实际游戏经济与修炼体系调整，但规则变更应提高 ruleset/version，而不应静默重解释旧贡献账本。

## 4. 资格合取/析取语义

每个 TierRule：
- `allOf`：所有已配置阈值必须达到。
- `anyOf`：每一项是一个 AND 组；满足的组数量必须达到 `minimumSatisfiedAnyOfGroups`。
- 第一级必须无条件满足，作为正式加入后的基础成员等级。
- 缺失的资格证据不视为满足门槛；不能把未知当作零以外的任意推断。
- 宗门和协会等级可以组合贡献、资格、任命、服务和表现；会员等级不由单一职位或单一贡献数值决定。
- 商业订阅等级按真实累计消费阈值计算，避免把消费会员逻辑误用到所有组织。

## 5. 贡献账本与生命周期

`FactionMembershipContributionReceipt` 保存：
- 唯一 `receiptId`、来源种类/可选来源 ID；
- contributionPoints、currencyAmount、serviceHours、attendanceCount 增量；
- 游戏世界时间、内容策略校验后的说明。

写入后重新计算聚合值，验证累计字段与收据求和一致。重放完全相同的 receiptId/内容返回原记录，不重复加分；同 ID 不同内容拒绝。记录时间不允许倒退；暂停或终止状态不能继续添加贡献。终止状态不可恢复，暂停状态可显式恢复。

## 6. 验证

新增 `tests/v416-faction-membership-five-tier-rules.test.mjs`，覆盖：
1. 五级标签和各组织类别默认规则；
2. company 无会员计划时默认 disabled、显式订阅计划启用；
3. 五级规则顺序/缺失/内容策略验证；
4. 学校的出勤 + 考试/资质复合晋级与当前资格降级；
5. 宗门贡献积分 + 修为/资质的复合晋级；
6. 商业会员累计消费门槛及最高已达等级保留；
7. 贡献收据幂等、ID 冲突、空收据、时间倒退和总账篡改检测；
8. suspend / active / terminated 状态规则；
9. 新成员记录不复用 Profession 与 Enrollment 字段。

CI 已加入 V416 专项命令 `test:v416-faction-membership-five-tier`。GitHub Actions run `51585555291`（commit `778f450234a292d7f8f9ca5561f0841468c9dc870cbb7e4c9c1d79cf8dccb89c`）已完整通过：TypeScript、生产构建、V387–V416 专项门禁、V371 成员退出 UI、V305 LCSE hire Shadow，以及既有 NPC / 双模式 / 存档回归。

本次 CI 曾捕获畸形收据校验中的空值解引用：校验器已改为只对通过字段验证的收据执行后续时序读取，并同时检查贡献/消费/出勤安全整数聚合与服务时长上限；畸形记录现在返回验证错误而非抛出 TypeError。

## 7. 明确留给后续单元的集成

V416 尚未接管以下现有生产路径，不应宣称已经完成：
- 申请审核流程写入/恢复 `membershipRecords`；
- 玩家/管理 UI 中配置五级标签、资格公式和成员积分明细；
- 贡献事件与资金/课程/志愿服务的生产事务入口、回读、幂等发票存储；
- 老组织 `members` / `memberCharacterIds` 的明确迁移或双读策略；
- 学校 Enrollment 与通用成员记录的分层准入/退出交互；
- 成员等级晋升审批、降级通知、申诉和组织类型专属额外规则；
- A 层领地居民/国籍/军事身份。
这些应该由后续阶段分别接入，不在 V416 领域规则文件里直接写 Zustand 或页面副作用。

## 8. 回滚与兼容原则

- 删除新 policy/records 字段不会使旧存档失效，因为它们是可选扩展。
- 不对旧 `members`、`memberCharacterIds` 或 `enrollments` 执行自动迁移。
- 不自动给现有雇员、学员或历史职位持有者发放新成员等级；必须经过显式成员准入/迁移决策。
- 不把消费、贡献、职位或课程学分混在一个不可审计的单一分值里。


## 9. 验收记录与边界

V416 是 B 层五级成员政策的纯领域契约阶段，尚未把 `membershipPolicy` / `membershipRecords` 接入组织创建、编辑、申请审批、贡献事件事务或成员页面。不得将此单元的 CI 通过误报为 PRE-07 完成。

下一单元应先明确新组织默认策略与旧存档字段缺省语义，再将成员记录创建/更新接入现有申请审核事务，保留当前 `FactionApplication` 审核、资金账本、学校 `Enrollment` 年度学分预算、课程学习资格与 LCSE/TurnTransaction 边界；非学校组织不能把普通成员记录当成课程 Enrollment。
