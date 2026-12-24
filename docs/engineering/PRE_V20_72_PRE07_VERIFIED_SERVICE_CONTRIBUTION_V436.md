# PRE-07 V436：有组织归属的真实 Profession 服务交付与 B/C 双层贡献凭证

## 1. 背景与边界

PRE-07 的 B 层成员等级与 C 层运营职位等级都依赖组织可配置的五阶标准，但此前真实自动凭证主要只有 B 层课程购买/工作班次到岗、C 层工作班次到岗。现有 professional service 交易已验证服务者生活职业技能、活动 Profession 合同、服务双方、双边钱包与 serviceHistory；V436 将这一已提交交易扩展为可选的组织服务贡献来源。

V436 不把“服务收入”误解为“组织销售收入”，也不把服务收据当作工时或出勤。组织归属必须由调用者显式提供，并与服务者当前 Profession 的 employerFactionId 精确相等。

## 2. 政策字段

### B 层 FactionMembershipPolicy

- 新增可选 serviceDeliveryContributionPoints：每次完成并提交的组织岗位服务交付，为服务者有效 B 层会员记入多少 contributionPoints。
- 默认 0，表示关闭。旧存档缺省读取为 0，不自动开始累计。
- 仅对该组织活动 B 层成员记录生效；无会员记录、暂停会员、已终止会员不会因为一次雇佣/服务而自动创建或恢复会员。

### C 层 FactionPositionPolicy

- 新增可选 serviceDeliveryContributionPoints：每次真实服务交付，为该 Profession 的 C 层职位贡献账本增加多少 contributionPoints。
- 默认 0，表示关闭。没有显式 C 层职位等级的旧合同不会推断职位阶级，也不会获得 C 层凭证。

组织编辑器分别提供 B/C 每次服务交付贡献点设置。B 与 C 是两条独立台账；配置 B 不会自动配置 C，反之亦然。

## 3. 服务凭证与核验

### B 层

domain/factionMembershipContributionRules.ts 新增 createFactionMembershipServiceDeliveryReceipt / applyFactionMembershipServiceDelivery：
- 收据 kind 为 service，记录来源 DomainEventId、组织、Character、Profession 合同与事件时间；
- contributionPoints 按组织 B 层政策显式设置；
- currencyAmount = 0、serviceHours = 0、attendanceCount = 0；
- 只有唯一、活动、同组织、同 programKind 的 B 层 membership record 可以收到凭证；
- 既有 receipt replay 是 no-op；同一个来源事件改绑不同时间/内容会冲突；
- 会员加入时间或已提交贡献更新时间之后的旧事件不作追溯补录，避免重排 append-only 历史。

### C 层

domain/factionPositionRules.ts 新增 createFactionPositionServiceDeliveryReceipt / applyFactionPositionServiceDelivery：
- 收据 kind 为 service-delivery，sourceReferenceId 绑定完成服务的实际 DomainEventId；
- contributionPoints 按组织 C 层政策设置，serviceHours 与 attendanceCount 均为 0；
- 要求活动 Profession 合同、精确 employerFactionId、合法 C 层 roleKind/tier 与策略版本；
- 每一个不同服务交易各有唯一 receipt；同事件重放 no-op；
- 通过既有 resolveFactionPositionTier 更新 C 当前等级和历史最高等级。

## 4. 生产交易接入

services/professionalService.ts 的 DeliverProfessionalServiceInput 新增可选 contributionFactionId：
- 未传时服务仍按原有个人服务交易执行，不推断组织归属；
- 传入时必须精确匹配服务者 Profession 当前 employerFactionId，且合同必须为 active；
- 服务事件拥有独立 sourceEventId，并随 ServiceReceiptRecord 持久化；receipt replay 会校验 organization attribution，不能用同一交易 ID 将个人服务改造成组织服务；
- 原服务交易继续核验职业技能等级、专业方向、在职合同、服务双方和资金安全整数边界，继续双边扣款/入账并写入双方 serviceHistory；
- 只在显式归属组织下读取 B/C 当前策略，分别向活动 B 会员记录与 C Profession 写入贡献收据并进行精确回读；
- 所有 B/C 更新加入原 professional-service 权威事务；V434 的 executeAsync 提交屏障确保异步 world-store 写入完成后命令才提交。

费用仍由客户支付给服务者 Character，不写入组织 lifetimeSpend，也不修改组织资金。V436 不把 fee 数值换算成 serviceHours/attendanceCount，不更改工资、工作排班、生产产出、客户/服务者关系或其他身份维度。

## 5. 测试

新增 tests/v436-professional-service-contribution.test.mjs 与 test:v436-professional-service-contribution 独立 CI 门禁，覆盖：
- B/C 点数政策默认关闭、显式设置与范围拒绝；
- B 层服务收据、当前/历史等级晋升、同事件重放、不同事件累计、暂停会员不获新贡献、无会员不自动入会；
- C 层服务收据、职位五阶晋升、当前/历史等级、同事件重放与多次服务累计；
- 双方服务交易支付金额不被误记为组织消费，服务时长与出勤始终为零；
- 旧版无 C 等级 Profession 不自动补等级；合同/雇主不匹配时失败关闭；
- professionalService 必须明确 contributionFactionId、绑定同一活动 Profession 雇主、使用真实事件 ID，并回读 B/C 两个贡献账本。

## 6. 尚未完成

- V436 不提供服务交付时长计量；若需累计 serviceHours，必须由未来有开始/结束时刻、执行时段重叠校验和可信工作日志的真实服务会话生成，不能从单张交易收据猜测。
- V436 的 B/C 服务贡献点由组织明确配置，不自动用服务费、商品价格或销售金额推导积分；组织的其他贡献来源仍需逐一接入真实交易/行为事实。
- C 层仍需完整辞职/解雇/调岗/绩效审查及合同结算闭环；B 层仍需完整申诉、暂停恢复和多种来源凭证整合。
- PRE-07 整体仍未完成；浏览器 IndexedDB、旧存档、Windows 实机、长时间 NPC 世界推进仍待阶段总验收。

## 7. CI 状态

本单元代码、测试、workflow 路径与独立步骤、本报告均已提交至 feature/pre-01-02-technique-progression。只有当前 HEAD 的完整 GitHub Actions 成功后才标记为 CI_VERIFIED。
