# PRE-07 工程单元 V421：五级成员贡献名册只读投影

## 1. 目标

V420 已将课程学费作为一类真实 B 层消费凭证写入成员记录。V421 将已验证的正式 MembershipRecord 接入组织名册的只读读模型及 UI，让等级、累计贡献和来源凭证可以被组织面板核对，而不是只存在于存档内部。

## 2. 领域读模型

`domain/factionIdentityRules.ts#deriveFactionRosterLayers` 的 B 层成员行新增可选 `membershipRecord`：

- 只有组织存在结构有效的 `membershipPolicy` 时才读取正式账本；
- 只接受唯一、字段校验通过的 active/suspended 记录；
- 以稳定 CharacterId 附着到成员行，不以姓名匹配或 Enrollment 创建正式账本；
- 同一个 CharacterId 出现多条当前记录、或单条记录校验失败时，不选择任意一条作为权威会员记录；
- 旧档只有姓名/ID 兼容投影而没有 MembershipRecord 时，`membershipRecord` 维持缺省，旧名册显示不改变。

这只是只读投影，不会在列表渲染期间自动补记录、晋级、纠正历史或改写成员数据。

## 3. 组织界面

`components/FactionScreen.tsx` 在成员项内展示：

- 当前五级会员等级和历史最高等级；
- 累计消费、贡献积分、服务小时和出勤次数；
- 最近三条贡献凭证（最新优先），包含凭证说明、类型、消费/积分/服务量和世界时间。

只显示有有效正式 MembershipRecord 的成员记录；旧兼容成员不会显示推断出的消费/服务数据。最近凭证采用固定三条预览，不把无限增长的完整收据数组一次性渲染。

`FactionOrganizationEditor` 的说明同步更新：申请、退出、逐出、课程学费来源已经接入；其余服务、出勤、考试和绩效必须来自权威事实入口，不从雇佣、Enrollment 或叙事直接换算贡献。

## 4. 测试

V421 断言并入既有 `tests/v414-pre07-membership-employment-read-model.test.mjs`，仍保留 V414 原有层级分离测试。PRE-07 运行链追加 `test:v421-membership-contribution-roster-read-model`，在相同领域编译产物上重跑该文件。

新增覆盖：
- 有效学费凭证形成的累计消费/等级被准确附着到 B 层成员行；
- 位置任命和 C 层雇佣投影不因附加贡献记录而改变；
- 多条 active 记录与畸形记录不进入权威成员读模型；
- 面板读取真实等级、累计量并只显示最近三条收据；
- 编辑器不再声称申请、贡献来源完全没有接入。

## 5. 不变式与边界

- 不将旧姓名/ID 名册自动迁移为 V416 MembershipRecord。
- 不把 Enrollment、普通职位或雇佣合同推断为正式成员贡献。
- 不将展示层计算结果反写到权威存档。
- 贡献数值与等级仍由 `factionMembershipRules.ts` 的版本化策略计算；面板不自行计分。
- V420 学费收据额外保存 `sourceReferenceId`，指向角色付款方与组织收款方共用的真实 EconomyLedger `transferId`；该字段为可选以兼容历史凭证，但新课程学费来源必须提供。

## 6. 验收状态

V421 的代码、测试与本报告已提交到 `feature/pre-01-02-technique-progression`。后续完整 CI 必须覆盖全量 TypeScript、生产构建、V387–V421 专项以及 NPC/双模式/存档回归。浏览器/IndexedDB、旧档升级和 Windows 实机属于独立验收层，不因 CI 通过而默认完成。
