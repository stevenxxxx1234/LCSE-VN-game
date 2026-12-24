# PRE-07 V427：C 层组织运营职位五阶等级与雇佣岗位独立建模

## 1. 对照阶段扩展要求

《VN Simulator V20.72.0—V20.80.0 阶段详细内容扩展》第 35–37 页要求：
- C 层运营职能职位必须拥有独立五阶等级；
- 职位阶级不仅是“贡献积分”计数，还需要职位类别/岗位责任；高级管理职位可以从第三阶起步；
- 普通岗位可以从第一阶起步；
- B 层组织成员五阶与 C 层运营职位五阶不能混用；
- 职业技能/修为的要求仍需保留各自等级门槛。

V427 建立独立的职位策略和职位事实字段，并把它贯穿组织职位任命、招聘岗位、雇佣 Profession 与组织名册。

## 2. 独立等级体系

新增 domain/factionPositionRules.ts：

- FactionPositionTier 固定为 1–5 阶。
- FactionPositionRoleKind 独立分为 leader、owner、controller、manager、supervisor、executive、custom。
- 组织可显式配置每一种职位类别的初始等级；默认治理/管理类（leader、owner、controller、manager、supervisor、executive）从第三阶起步，普通 custom 运营岗位从第一阶起步。
- 管理/治理类的最低起始阶由集中策略校验强制不低于第三阶；不能通过 UI 或旧称号把其降到第一/二阶。
- 五阶称号、描述和门槛由组织单独配置。贡献积分、真实服务小时、经核验出勤次数通过 allOf 组合门槛。
- 等级保留策略分为 current-eligibility（可按当前资格降级）和 highest-attained（历史最高保持）。
- 称号/描述经过全局世界文本内容规则校验；不允许把内容禁令绕过到职位标签。

## 3. 数据与身份边界

新增 domain/v427ModelExtensions.ts：
- Faction 增加可选 positionPolicy。
- Profession 增加可选 organizationPositionTier、organizationPositionRoleKind、organizationPositionPolicyVersion、贡献证据聚合字段与收据集合。
- FactionJobOpening 增加可选 organizationPositionTier / organizationPositionRoleKind。

C 层职位等级与以下旧字段保持严格分离：
- FactionJobOpening.positionTier 仍为原有 1–12 岗位技能/修为资格门槛；
- Profession.tier 仍为职业技能资格等级；
- B 层 MembershipRecord.currentTier 仍为组织会员/学员五阶等级。

V427 没有重新解释或改写上述现有字段，不会因职位等级替换已有技能门槛。

## 4. 任命、招聘与雇佣写入

- domain/factionIdentityRules.ts 的 assignFactionRole：只有组织显式启用合法 positionPolicy 时，非 member 的组织任命才从对应角色类别解析 C 层初始等级；没有策略的旧组织不补等级；修改任命时保留既有证据聚合。管理岗位按第三阶起始规则执行。
- 同一角色可同时持有经理、主管和自定义岗位等多个独立任命。组织名册将其作为逐项 position assignment 投影，不把多份职位压缩成一个等级。
- FactionOrganizationEditor 可显式启用五阶职位策略、配置类别初始阶、配置五阶标题/说明/贡献/服务小时/出勤门槛；如果现有任命/雇佣已有等级，关闭策略或替换策略不得静默降阶/清空历史。
- 招聘岗位在组织启用 C 层策略后必须显式设置职位类别与五阶等级，且等级不能低于该类别起始阶。
- 招聘 UI 将原 positionTier 明确标注为“岗位技能等阶（1–12）”，另行展示 C 层职位类别与五阶等级。
- hireCharacterToFaction 在正式事务前和 beforeExecute 再次核对当前政策、招聘岗位、C 层角色类别与等级；只有政策启用并且岗位一致时才把独立五阶字段写入 Profession。旧组织不推断岗位等级。
- LCSE profession-hire Adapter 将 organizationPositionRoleKind / organizationPositionTier 纳入输入解析、规则判定、权威快照、服务调用和提交后 Profession 回读；旧组织继续走原有合同规则。
- 既有 membership/Enrollment 保持不变；C 层入职不自动新增 B 层成员或学校学员记录。

## 5. 只读名册投影

FactionRosterEntry 的 positions 行新增 organizationPositionAssignments，每一项单独保存职位角色、职位名称、当前阶、历史最高阶、对应称号与证据统计。单个职位时可继续暴露兼容 scalar；同一角色拥有多个职位时清空单值，防止 UI 把其中某一个职位误认为角色唯一等级。

FactionScreen 显示每项职位自己的 C 层等级；招聘岗位列表显示技能等阶 1–12 与 C 层五阶两个独立维度。

## 6. 测试

新增 tests/v427-faction-position-five-tier.test.mjs，命令 test:v427-faction-position-five-tier，并加入独立 GitHub Actions 步骤。

覆盖：
- 五阶策略和角色起始阶默认值；
- 管理/治理起始阶不得低于第三阶；
- 五阶门槛单调性和文本内容限制；
- 贡献积分/出勤证据晋升与 current/highest 两种保留策略；
- 任命 manager 从第三阶起步、custom 从第一阶起步；
- C 层任命不自动创建 B 层成员；
- 同一角色多份职位分别保留等级并逐项读出；
- 旧组织无政策时不通过职位名称推断等级；
- 招聘岗位 C 等级 1–5 校验，与原技能等级 1–12 分离；
- LCSE Adapter 的输入、约束、快照与回读；
- Profession 保存 C 层字段但不覆盖原有 skill tier。

## 7. 尚未完成/明确不宣称

- V427 只把任命/招聘所需的 C 层等级建立并写入；真实服务时长、工作成果、绩效和出勤证据尚未全部接入该账本。不得凭雇佣到岗事件虚构完整服务小时或贡献积分。
- V422 的一次 work-shift attendance 只是一项出勤事实；它尚未作为 C 层职业合同证据写入 V427 Profession 收据。
- 岗位类别的默认初始等级只是组织模板，可被组织显式配置，但治理/管理角色受第三阶下限约束；并不把“所有者/控制者/经理”自动等同于法理主权。
- 尚未实现分支/子公司多级治理、所有权/控制权/股权分离；职位等级不等同于股权、控制或投票权。
- 仍需浏览器 IndexedDB / 旧存档 / Windows 实机验收；CI 通过不能替代实机验收。

## 8. CI 状态

V427 的代码、测试、独立 CI 门禁及本报告已提交至 feature/pre-01-02-technique-progression。本报告创建时，最新 HEAD 的全量 CI 尚待结果；必须在 V426、V427 和全量回归通过后，才可将该单元标记为 CI_VERIFIED。
