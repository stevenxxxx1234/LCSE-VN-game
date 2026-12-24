# PRE-07 工程单元：雇佣合同与组织成员 / 学员身份解耦

## 1. 本单元边界

本单元对应《VN Simulator V20.72.0—V20.80.0 阶段详细内容扩展》PRE-07 中的 A / B / C 身份分层原则，当前仅完成其中最直接的根因修复：

- A：领地居民、民众、国籍或军事身份（只有具备明确治理关系的领地实体才有此层）。
- B：正式组织成员身份（成员名册、成员等级、贡献和组织专属准入规则）。
- C：具体运营岗位与雇佣合同（管理、主管、专业职位、普通岗位等）。

三层可以独立存在、独立取得和独立终止；不能因 C 层雇佣而推导 B 层成员、学生或 A 层国籍/领地居民身份。本次不将“注册在某个 Country 下”当作主权或国籍证据。

## 2. 原始根因与旧行为

正式岗位入职入口是 `FactionScreen → hireCharacterViaLcse → professionHireLcseAdapter → hireCharacterToFaction`。服务原先在创建 `Character.professions[]` 雇佣合同的同一 TurnTransaction 中，还自动：

1. 将员工姓名加入 `Faction.members`；
2. 将员工 ID 加入 `Faction.memberCharacterIds`；
3. 若没有 Enrollment，则新建 `Faction.enrollments[]` 学员记录；
4. LCSE GoalContract 将“成为组织成员”和“成为学员”定义为雇佣成功的必需后置事实。

这使得岗位聘用不只是 C 层事实，还会意外制造 B 层成员与教育 Enrollment。它与 PRE-07 要求的独立关系模型冲突。

## 3. 本次提交的实现

### 3.1 权威招聘写入

`services/professionalService.ts#hireCharacterToFaction` 现在只对招聘势力写入岗位名额变化；角色的正式雇佣合同仍写入 `Character.professions[]`。在该写入路径中不再追加或删除：

- `Faction.members`
- `Faction.memberCharacterIds`
- `Faction.enrollments`

招聘资格、技能资格、组织等阶、资金可负担性、招聘名额、排班、稳定 CharacterId、合同幂等和 TurnTransaction / GameCommand 边界保持原样。岗位名额仍在事务内回读；角色 Profession 仍通过原有 Character Store 写入。

### 3.2 PRE / POST 状态证据

`domain/lcse/professionHireAdapter.ts` 的 Faction 快照保存雇佣前的：

- 兼容姓名名册 `members`
- 稳定成员 ID `memberCharacterIds`
- 完整 `enrollments`

提交后 Adapter 独立回读活动 Profession、岗位名额，并逐项比较以上成员 / Enrollment 状态与雇佣前快照。成员或学生身份被意外更改时，LCSE readback 不会将结果标记为成功。

Adapter 版本从 `1.0.0` 升为 `2.0.0`；GoalContract 和 TransitionSpecification 升为版本 2。新结果事实为：

1. `hire.result.profession-active`
2. `hire.result.membership-unchanged`
3. `hire.result.enrollment-unchanged`
4. `hire.result.opening-capacity-decremented`

TransitionSpecification 的输出结构只包含 `Character.Profession` 和 `FactionJobOpening.openingsRemaining`；成员与 Enrollment 是被保护的输入关系，不是入职输出。

### 3.3 UI 说明

招聘区域现在明确告知玩家：入职只创建独立雇佣合同，不会自动加入组织成员或学员名册；成功提示也同步说明这点。已有的组织成员申请与学院 enrollment 流程没有被删除或替换。

## 4. 存档与兼容性

- 不删除、不重命名、不迁移现有 `members`、`memberCharacterIds` 或 `enrollments` 字段。
- 不扫描并自动“纠正”旧档中曾因历史入职产生的成员 / Enrollment；无法从旧状态可靠判断角色是否原本主动申请加入，故不能擅自删除。
- 已有雇佣合同 `Character.professions[]` 原样保留；本次只改变未来入职的附带副作用。
- 旧版姓名兼容投影、旧组织登记和既有退出流程仍保留。

## 5. 测试与验收

新增 `tests/v413-pre07-employment-membership-separation.test.mjs`，检查招聘写入块不生成成员姓名、成员 ID 或 Enrollment，快照覆盖三种关系，提交后 readback 比较三者不变，并核对 LCSE 版本、GoalContract、TransitionSpecification 和 UI 提示。

扩展 `tests/v305-profession-hire-shadow.test.mjs`，验证新 GoalContract / TransitionSpecification 版本和输出结构；更新 `tests/v308-profession-hire-runtime-isolation.test.mjs` 以验证 Adapter 2.0.0。

CI 门禁包含：
- V413 PRE-07 分离回归；
- V305 LCSE profession.hire Shadow 合同回归；
- V412 独立职业准入；
- V387–V411 功法、NPC、双模式和存档回归。

V413 已在 GitHub Actions run `51481448971`（commit `cf8009522798c098ad2fed85661e584355f194e6d8ca8369a6767bb0a021d293`）通过：完整 TypeScript 检查、生产构建、V387–V413 专项门禁、V305 LCSE Shadow 契约，以及既有 NPC、双模式与存档回归均成功。

## 6. 明确未完成的 PRE-07 内容

以下项目不得因本次招聘解耦而误标为完成：

- A 层：国家/领地治理实体、居民或人口名册、国籍、迁入迁出、双重或多重国籍、军事身份。现有 Country / 地域登记不能自动证明主权关系。
- B 层：正式成员独立申请、退出与开除、五级成员等级、贡献积分、组织类型专属成员晋升与准入公式。
- C 层：五级职位职级、工时/贡献成长、管理岗位资历门槛，以及岗位离职后职位身份与成员身份各自保留/终止的完整 UI / 规则。
- 旧 `assignFactionRole` 的默认直接调用仍保留历史自动成员投影以兼容旧测试/迁移；所有新的显式组织职位服务入口已传 `membershipEffect='preserve'`，只在 `roleKind='member'` 时建立 B 层身份。旧 `deriveFactionRoster` 仍是合并视图 API，但主界面和组织编辑器已改用新分层读模型。新读模型只按稳定 `employerFactionId` 汇总雇佣合同；只有旧 `employerName` 而无稳定势力 ID 的合同仍需单独审计/迁移策略。

## 7. 回滚原则

若回归发现招聘名额、雇佣合同、薪资结算、岗位资格或 LCSE 幂等行为退化，应回滚本单元的入职副作用分离，而不是回滚或清理既有成员/Enrollment 数据。不得以自动补写成员或学生记录作为兼容手段。


## 8. 后续验证状态

- V414（正式成员/组织任命/雇佣合同分层读模型与成员退出独立性）已在 GitHub Actions run `51483312613`（commit `73e3a70b03e2f9ca1bc1e883c6df84847d81ee3e5a2b8506764dfa106ab98522`）通过；包含类型检查、生产构建、V387–V414、V371、V305，以及既有 NPC/双模式/存档回归。
- V415（新职位分配与成员资格分离、成员退出不受普通职位/雇佣阻断）已在 GitHub Actions run `51485350020`（commit `55220907fe100bcc1b1d17b2858ab4b0794ca3e74914c74fdf8eb9d8569cb983`）通过；完整类型检查、生产构建、V387–V415、V371、V305 与既有 NPC/双模式/存档回归均成功。
- 本文档只确认 PRE-07 的雇佣/职位与成员关系解耦子项；不代表 A/B/C 三层身份体系全面完成，也不代表 V20.72.0 预备工程完成。

## 9. V414：分层名册与成员退出独立性

### 实现
- 新增 `deriveFactionRosterLayers`，输出 `members`、`positions`、`employees` 三个只读投影。
- B 层成员资格只根据稳定 `memberCharacterIds`、显式 `roleKind='member'` 和唯一解析的旧姓名成员记录建立。仅有 manager/owner/controller 任命不会在新投影中自动推断为成员。
- C 层雇佣人员按 `Character.professions[].employerFactionId` 汇总，并保留在职与已终止合同列表；同一个 CharacterId 可同时存在于 B/C 两个投影。
- 主界面和组织编辑器分别显示正式成员、任命/管理职位、雇佣合同；旧 `deriveFactionRoster` 保留供旧调用方使用，不做一次性删除或破坏式迁移。
- `leaveFactionMembership` 与 `expelFactionMember` 不再因独立活动雇佣合同或普通管理任命而拒绝操作。退出/逐出只处理 B 层成员关系与 Enrollment；所有者、掌控人及领袖控制权仍必须先独立变更。
- 主角所属组织面板已说明：退出成员身份不会自动解雇，合同在退出后继续有效。

### 验证
新增 `tests/v414-pre07-membership-employment-read-model.test.mjs`，覆盖：
1. 仅有合同者不出现在成员投影；
2. 有明确稳定成员 ID 的同一角色可同时出现在成员和员工投影；
3. 独立任命可进入职位投影，但没有成员证据时不进入成员投影；
4. 已终止雇佣合同保留在 C 层历史投影；
5. 旧合并 `deriveFactionRoster` 行为仍可用。
更新 V371 UI 回归和 V224 source guard，使其验证新分层读模型，而不是强制主界面继续调用旧合并 API。

GitHub Actions run `51483312613`（commit `73e3a70b03e2f9ca1bc1e883c6df84847d81ee3e5a2b8506764dfa106ab98522`）完整通过。  

## 10. V415：普通组织任命与正式成员关系独立

### 变更边界
- `assignFactionRole` 新增可选 `membershipEffect: 'add' | 'preserve'`。
- 未传选项时默认沿用旧的自动成员投影，保障旧迁移入口和既有直接调用者兼容；显式 `roleKind='member'` 即使传 `preserve` 仍会创建正式成员身份。
- 新组织服务入口对 owner/controller/manager/supervisor/executive/custom appointment 显式传 `preserve`，只登记职位，不制造 B 层成员 ID/姓名记录。
- 现有成员的职位变更不重写其成员 ID/姓名状态；服务在提交后同时核对稳定 ID 与旧姓名兼容投影。
- 移除 `roleKind='member'` 时，不再因在职合同或经理/主管等普通职位而保留成员身份；若仍有另一个成员角色或有效学员 Enrollment，则保留 B 层关联。所有者/掌控人职务仍走独立保护和变更流程。
- 主动退出与管理逐出只移除 B 层成员角色、成员 ID/姓名和 Enrollment；普通组织任命及 C 层 Profession 合同继续保留。只有所有者/掌控人/领袖控制权仍阻止直接退出/逐出。

### V415 验收
新增 `tests/v415-pre07-appointments-independent-from-membership.test.mjs`，覆盖：
1. 不传 membershipEffect 的旧 helper 调用仍按旧行为追加成员投影；
2. 新服务显式 preserve 不新增、不重写 B 层成员 ID 与姓名投影；
3. 显式 member role 无条件建立 B 层身份；
4. 移除 member role 不受活动合同或普通任命影响；学员 Enrollment 保持独立 B 层事实；
5. leave/expel 仅移除 member-role assignment，保留普通任命和雇佣；
6. UI 不再以普通任命/雇佣为成员退出/逐出的阻断条件。

当前 V415 已提交并接入 CI；对应 GitHub Actions run 完成前不标记通过。  

## 11. V415 验收记录
GitHub Actions run `51485350020`（commit `55220907fe100bcc1b1d17b2858ab4b0794ca3e74914c74fdf8eb9d8569cb983`）已完整通过，包含 TypeScript、生产构建、V387–V415 所有专项门禁、V371、V305，以及最后的 NPC/双模式/存档回归。

V415 验收重点：
- 保留 `assignFactionRole` 不传选项时的旧兼容行为；新组织职位服务入口显式选择 preserve；显式 member role 始终建立 B 层身份。
- 对已有成员添加普通职位不会重写 `memberCharacterIds` 或旧姓名投影。
- 删除 member role 时，普通任命和 C 层雇佣不会继续支撑 B 层身份；若仍有另一成员角色或学员 Enrollment，则仍保留 B 层关系。
- 主动退出/逐出成员只移除成员角色，普通职位及雇佣合同保留；所有者/掌控人/领袖控制权仍受保护。
- V224 helper 兼容、V414 三层名册读模型和 V371 成员退出 UI 回归继续通过。



## 12. V416：五级成员政策与贡献台账领域契约验收

GitHub Actions run `51585555291`（commit `778f450234a292d7f8f9ca5561f0841468c9dc870cbb7e4c9c1d79cf8dccb89c`）已完整通过。该轮包括完整 TypeScript、生产构建、V387–V416、V371、V305，以及既有 NPC / 双模式 / 持久化回归。

V416 新增 `domain/factionMembershipRules.ts` 与 `domain/v416ModelExtensions.ts`，实现可选的五级成员政策、组织类型默认计划、AND/OR 组合资格、当前资格/最高历史等级保留策略、独立成员记录及幂等贡献收据。贡献凭证按稳定 ReceiptId 记账，拒绝同 ID 内容冲突、时间倒退、空凭证、聚合溢出、伪造聚合总值和畸形记录；校验异常输入时返回领域错误，不因空值解引用崩溃。

此单元只交付纯规则及可选模型扩展；尚未接入 Faction 创建/编辑 UI、申请审核事务、贡献事件写入服务、成员等级读取面板、存档迁移或旧 members 字段迁移。因此 PRE-07 仍未验收。下一阶段必须保护现有申请费结算、FactionApplication 审核、学院 Enrollment 的年度学分上限、课程/功法学习条件与既有事务边界，不能将普通成员记录和学员课程 Enrollment 合并。
