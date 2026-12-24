# PRE-07 课程学费与五级成员消费凭证联动（V420）

## 1. 目标和阶段边界

本单元落实 PRE-07 中“成员累计消费应由已完成的真实交易形成”的一条最小生产来源：势力课程/功法学习已经存在的学费支付。它不是新增一条扣款路径，也不是把学习资格、课程 Enrollment 与正式成员身份合并。

V420 只将已完成课程学费交易投影为 B 层正式成员账本中的一张 purchase receipt。组织课程原有付款方扣款、收款方入账、双边 EconomyLedger、课程授予与年度 Enrollment 额度仍是唯一权威交易和学习流程。

## 2. 实现位置

新增 `domain/factionMembershipContributionRules.ts`：

- `createFactionMembershipCoursePurchaseReceipt`：由 factionId、characterId、offerId 组成稳定事件来源键；不包含价格和时间，因此同一课程来源在重放时不会换取另一张收据。另保存 `sourceReferenceId`，直接指向学员付款方与组织收款方两条 EconomyLedger 共用的 `transferId`。
- 收据记录类型为 `purchase`，金额取当前已通过准入验证的 `offer.tuition`，时间取事务内的当前游戏时刻。
- 学费为零时不创建零效果收据。
- `applyFactionMembershipCoursePurchase`：只更新当前组织中唯一的 active 正式成员记录；无记录/legacy、disabled、suspended、terminated 不创建成员身份，也不增加成员累计消费。
- 成员记录集合损坏、跨组织记录、重复成员 ID 或同角色存在多个有效成员记录时拒绝写入。
- 通过已有 `recordFactionMembershipContribution` 域规则累计 lifetimeSpend、重新解析五级资格，并保留原有 receiptId 幂等与冲突保护。

生产接入位于 `services/factionAcademyService.ts` 的 `studyFactionOffer`：

1. 在原课程事务重新读取角色、组织、课程、学费、Enrollment 和资格后，解析组织是否显式启用了成员计划。
2. 只从当前课程 `offer.tuition` 创建收据；不接受叙事、AI 或 UI 自行提交贡献金额。
3. 把成员记录更新与原有学费双边账本、技能授权、Enrollment 年度预算放在同一次 `inWorldTransaction` 提交中。
4. 提交后权威回读成员记录和收据；不一致则事务失败，不宣称学习结算成功。

## 3. 不变式和兼容性

- **没有新资金流**：成员收据中的 `currencyAmount` 仅作为消费统计证据；不再扣角色货币、不再增加组织货币、不追加第二组 EconomyLedger。
- **没有自动迁移**：没有新式 `membershipRecords` 的旧组织或旧学员不会因为学习而自动成为正式成员。
- **B/C 层不混合**：课程 Enrollment 仍只管理课程学习与年度学习预算；不拿雇佣合同或普通职位推断成员身份。
- **有效状态约束**：只有 active 成员记录会累计该消费凭证。暂停/终止身份不会继续积累成员消费；原课程访问规则仍由既有 Enrollment 和课程规则决定。
- **零学费不伪造贡献**：免费课程不生成空收据。
- **稳定来源幂等**：同一组织、角色、课程来源重放时得到同一 receiptId/sourceId；若金额或其他收据事实与已存收据不一致，沿用既有收据 ID 冲突规则拒绝结算。
- **历史只追加**：不删除/覆盖旧收据，不重算旧成员等级；五级门槛仍由已配置版本化 policy 解析。

## 4. 测试

新增 `tests/v420-faction-membership-course-purchase-contribution.test.mjs`，由 `test:v420-faction-membership-course-purchase-contribution` 执行，并接入既有 PRE-07/V419 CI 命令链。

测试覆盖：
- 真实学费金额形成 purchase 收据并更新商业会员 lifetimeSpend/等级；
- 同源事件重放不重复累计；
- 同源不同金额发生收据冲突；
- 来源键按组织/角色/课程区分，忽略重试时间；
- 免费课程、无成员记录、暂停/终止成员不生成正式成员贡献；
- 重复有效记录、跨组织数据、损坏集合和无效金额拒绝；
- `studyFactionOffer` 从已验证 offer 读取学费，在既有事务内写入成员账本并在返回前进行权威回读。

## 5. 尚未完成的 PRE-07 项目

V420 只打通课程学费这一类已存在的、具有双边资金凭证的来源，不代表完整贡献系统或 PRE-07 完成。仍需分别分析并接入已有权威来源：

- 组织捐赠/资产贡献（如当前游戏已有可用交易入口）；
- 可核验的工作服务时长与组织任务完成记录；
- 实际课程出勤、考试分数和表现记录（不得把“学会某项能力”无条件等同考试/出勤）；
- 成员管理 UI 中等级门槛、贡献明细与证据追溯；
- A 层领地居民/国籍/军事身份与 B 层成员、C 层职位/雇佣合同的独立治理。

上述来源只有在其事实已经由权威服务/事务生成、具有稳定来源 ID 并可回读时才能进入成员账本；不能用 AI 生成的场景叙述或任意面板数字制造贡献。

## 6. 验收状态

- 代码/测试/本报告已提交到 `feature/pre-01-02-technique-progression`。
- 本报告创建时，V420 新增 CI 门禁尚待本提交对应的 GitHub Actions 运行验证；不得提前标记 UNIT/INTEGRATION/REPLAY/RUNTIME/RELEASE 全部通过。
