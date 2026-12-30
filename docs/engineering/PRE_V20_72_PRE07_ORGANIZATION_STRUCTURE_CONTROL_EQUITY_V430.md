# PRE-07 V430：总部/分支/子公司多层级组织结构、控制权与股权分离

## 1. 阶段要求映射

阶段扩展文档第 36–37 页要求组织结构支持总部、分公司、分支机构、子公司以及多层级分支，并明确：
- 分支/分公司属于组织层级关系，允许总部—区域分公司—地方分部多层嵌套；
- 子公司可以有独立法律/运营实体关系；
- 组织控制/管理权限与股权持有比例是两个不同结构，不能用多数股权自动推断日常指挥权，也不能用“父组织”直接推断股权；
- 地理 Country/City 包含关系与组织内部父子关系是不同图谱。

V430 建立可验证的组织结构事实契约与集中校验，不把地理树当作组织树。

## 2. 数据模型

新增 domain/factionOrganizationStructureRules.ts 与 domain/v430ModelExtensions.ts，Faction 可选 organizationStructure：

- nodeKind：independent、headquarters、branch、subsidiary、division。
- parentFactionId：组织层级父节点 ID，只表达集团/部门隶属，不表达地理父 Region。
- controlMode：none、operational、governance、full、shared。
- controllerFactionIds：显式指挥/治理控制者 FactionId 列表，与 parentFactionId 分离。
- equityHoldings：股权/所有权持有人（Faction 或 Character）及 basis points（1=0.01%，10,000=100%），独立于 controlMode。

旧版 Faction 没有 organizationStructure 时保持 undefined；不自动迁移成独立公司、总部或子公司。

## 3. 集中验证规则

validateFactionOrganizationStructure：
- 先运行既有 world graph ID/地域结构规范化，再构建全世界 Faction 稳定 ID 索引；组织关系允许跨 Country/City。
- 根组织 independent/headquarters 不可有 parentFactionId；branch/subsidiary/division 必须引用真实且唯一的 parent。
- branch 必须有父组织，并显式把父组织列为 operation/full/shared controller；branch 不能发行股权。
- division 不能发行股权。
- controlMode=none 必须没有 controller；其余控制模式必须至少有一个真实 controller；禁止 self-control、未知 Faction、重复 controller。
- parent graph 与 control graph 分别做 cycle detection；一个层级图无环不代表控制权图一定无环。
- 股权 holding 必须具有有效 holder kind/ID 和 1–10,000 basis points；Faction holder 必须存在且不能持有自身；同一持有人不能重复列项；总额不得超过 100%。
- 股权合计小于 100% 是允许的，剩余部分可代表未分配/公众流通/尚未建模持有人，不强迫自动补足。
- 控制权与股权分开校验；拥有 60% 股权并不会自动设置控制者；只有显式 controllerFactionIds 才是治理/指挥权限。

getFactionOrganizationStructure 提供只读快照；世界组织关系校验未通过时拒绝读取，不选择任意的 parent/controller/owner 作为“修复值”。

## 4. 测试

新增 tests/v430-faction-organization-structure.test.mjs、test:v430-faction-organization-structure 和独立 CI 步骤。

覆盖：
- 总部—区域分公司—城市分部多级层级；
- 子公司—跨国分公司层级，地理 Country 不限制组织父子关系；
- branch operational control 与 parentFactionId 同时显式存在；
- 子公司母公司持股 30% 但显式治理控制；多数股权 60% 而 controlMode=none 时仍不产生控制权；
- 股权超额、重复股东、未知股东、缺失 parent、自我 parent、自我控制拒绝；
- parent graph 与 control graph 分别发现环；
- 旧版 Faction 不自动迁移，缺少结构字段仍可继续存在。

## 5. 尚未完成项

- V431 已在既有 FactionOrganizationEditor 中提供总部/分支/子公司节点、父级、显式控制者和股权编辑，并通过 saveFactionOrganization 的完整引用闭合验证、权威保存与 readback；V547 进一步在 Faction 详情面板提供只读 parent/direct-child/control/equity overview。
- 尚未提供完整的股东投票权、董事会席位、表决阈值、控制权合同、委托管理期限或争议解决机制。
- V502 已阻断 parent/controller/equity/headquarters/diplomacy 的悬空 FactionId 删除；V506/V508 已闭合 SaveBundle/Undo 中 FactionId/CharacterId 引用；V509 已闭合初始模板快照中的 Character 股东身份重绑定。仍需仅对未来新增的合并/股权转让能力单独建立规则，不能推断当前存在这些功能。
- 尚未把组织结构变更连接到经济、税务、工作岗位、人员调动或区域治理影响；不以新增结构字段暗中改写现有世界运行。
- V430 不替代 A/B/C 准入选择和实际审批；V429 目前仍是纯计划/选择校验，没有统一 UI/提交事务。
- V431/V547 当前有专项 source/domain tests，真实浏览器下组织编辑/保存/刷新读回与旧档混合组织图仍需纳入最终阶段验收；不把纯规则测试等同于浏览器验收。

## 6. CI 状态

代码、专项测试、独立 CI 步骤和本报告已提交至 feature/pre-01-02-technique-progression。必须以当前 HEAD 完整 GitHub Actions 成功为准标记 CI_VERIFIED；PRE-07 与 V20.72.0 前所有预备工程仍未完成。
