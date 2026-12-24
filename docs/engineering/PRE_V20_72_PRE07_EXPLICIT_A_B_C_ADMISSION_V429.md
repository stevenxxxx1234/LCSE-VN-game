# PRE-07 V429：组织 A / B / C 三维准入选项与明确选择合同

## 1. 阶段要求映射

《VN Simulator V20.72.0—V20.80.0 阶段详细内容扩展》第 35–37 页要求将领地居民/公民/军籍（A）、组织聚集会员（B）、运营职位与雇佣（C）分成三种独立身份维度，并按组织/法域条件显示可选加入方式：
- 有明确领地登记授权的机关可以提供相应 A 层选项；
- 启用正式成员计划的组织提供 B 层选项；
- 开放招聘岗位的组织提供 C 层应聘选项；
- 申请者可以明确勾选其中一项或多项，不得因登记在某个地域、旧版 members[] 名单或一份雇佣合同就自动获得其他维度身份；
- 申请新的国家/领地身份时，若已有其他领地身份，必须明确选择保留或主动放弃；系统不能默默覆盖旧国籍/居民身份。

V429 是三维准入的纯领域计划与选择合同单元，未将“可选择”误报为“已自动批准/已完成全部写入”。

## 2. 新增领域计划

新增 domain/factionAdmissionRules.ts：

- buildFactionAdmissionPlan：依据稳定 FactionId 从真实 Country/City/Faction 图谱读取唯一目标组织，再组合三类来源：
  - A：只列出该 Faction 被 Country/City territorialAuthority 显式配置的 citizen/resident/military issuer 选项；军事还要求法域明确允许的真实 militaryFactionId；
  - B：只在 membershipPolicy 明确 enabled 且有效时列出正式成员/会员计划；
  - C：按真实有效招聘岗位列出应聘入口；如果组织启用了五阶职位策略，岗位必须显式带 C 类别和 1–5 等级；旧版招聘岗位仍标记为 legacy-ungraded，不会自动补 C 等级。
- A/B/C 都没有显式来源时不制造选项。组织在 Country/City 中出现不等于它拥有 A 层授籍权；旧 members[] 姓名不自动迁移成 B；岗位标题也不推断 C 五阶。
- 对当前 Character 读取已有 A 身份、B 成员状态和 C 活跃雇佣合同，供重复加入检查。
- validateFactionAdmissionSelection：校验用户明确选择的 A optionIds、B 是否申请、C jobOpeningIds；拒绝不可用项、重复项、已有相同身份、重复会员和重复招聘合同。
- 只有当本次明确选择 A 时，才要求申请者对每条已有 active A 身份作出完整的保留/放弃决定；纯 B/C 申请不会意外修改 A。放弃清单不允许包含军籍，因为退伍必须走法域授权程序。
- 多国籍保留/单项放弃只针对明确 affiliationId，既有其他国籍不会因新增一个国籍而自动结束。

## 3. 典型准入组合

| 组织配置 | 可选维度 | 保持的旧身份规则 |
|---|---|---|
| 显式 Country/City 登记机关 + B 计划 + C 岗位 | A/B/C | A 多国籍保留/放弃逐项确认；B/C 不推断 |
| 非领地协会 + B 计划 + C 岗位 | B/C | 没有 A issuer 就没有 A 入口 |
| 公司未启用 B 计划但开放 C 招聘 | C | 旧 members[] 不转成 B；岗位可按旧方式工作，但显示未分级 |
| 组织仅配置 A issuer | 对应 A 身份 | 不自动创建 B 会员或 C 雇佣 |

## 4. 测试

新增 tests/v429-faction-explicit-admission-plan.test.mjs 和独立 test:v429-faction-explicit-admission-plan CI 步骤，覆盖：
- 同一领地机关同时提供三维选项时，申请人可以明确选择 A+B+C；
- Citizen 只对应根 Country，City resident 使用自己的登记机关；military 必须关联实际军队 FactionId；
- 有已有国籍时，新 A 申请必须明确保留或放弃每一条；只申请 B/C 时不要求也不触碰 A；
- 军籍不能通过 A 层 voluntary renunciation 选项放弃；
- 非领地协会可提供 B/C，但不能因地理登记出现 A；
- 公司不启用 B 计划、仅保留 legacy members[] 与 C 招聘时，只显示 C；
- 旧 C 招聘标记 legacy-ungraded，新五阶岗位保持策略等级；
- 已有会员和既有雇佣合同不能通过计划重复申请；
- 非空选择和 boolean B 选择均被校验，拒绝模糊/重复/空请求。

## 5. 当前实现边界

- V429 只生成权威准入选项与显式选择校验合同。A 层实际授予/终止已由 V426 独立权威服务提供；B 层申请/审批由 V418–V420 既有服务提供；C 层职位招聘/雇佣由 V427 的 LCSE/Profession 路径提供。
- 但目前尚未把三个既有服务统一包装为一个跨 A/B/C 的申请提交/审批 UI 和单一事务；不能将本单元宣称为“用户一次确认后三层已全部写入”的端到端完成。
- V429 不自动授予 A 身份，不绕过 B 审批，不自动雇佣 C 岗位，也不产生跨层隐式身份。
- 领土登记机关 UI、组织结构治理/股权/分支治理仍需独立工程单元。
- 浏览器 IndexedDB、旧存档、长时间巡航和 Windows 实机验证仍未被 CI 代替。

## 6. CI 状态

领域代码、专项测试、独立 workflow 步骤和本报告已提交至 feature/pre-01-02-technique-progression。仅在最新 HEAD 的全量 GitHub Actions 成功后标记为 CI_VERIFIED；PRE-07 整体仍未完成。
