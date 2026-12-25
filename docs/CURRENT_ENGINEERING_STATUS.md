# 当前工程状态快照

更新时间：2026-12-24  
当前阶段：**V20.72.0 阶段前的预备工程（PRE-01–PRE-12 持续推进）**  
唯一源码基线：R1 / V20.73.72.4  
当前工作分支：`feature/pre-01-02-technique-progression`  
最新仓库 HEAD（本次状态文档提交前）：`bd980820efc5849cfff60f7501b3b12227a710c29abea53da605c551ecca8404`  
最近一次完整代码 CI：Actions run `51585555291`，验证代码提交 `778f450234a292d7f8f9ca5561f0841468c9dc870cbb7e4c9c1d79cf8dccb89c`，结论 **success**。随后提交仅更新工程审计/状态文档，未改动受该 CI 验证的生产代码。

## 1. 仓库、基线和分支的真实关系

仓库：`stevenxxxx1234/LCSE-VN-game`

- R1 源码基线分支：`source/r1-v20.73.72.4`，HEAD `fd8edb9dd04cfcde7d7c34d610c4218bbf58503c7188b3dc99d3c7a4d3d6deee`。
- 当前工程工作分支：`feature/pre-01-02-technique-progression`，在 R1 源码分支之上 **ahead 511 / behind 0**。
- 对旧候选分支 `candidate/pre-v20.72.0-r1`：当前分支 ahead 465 / behind 0。
- 对旧工作分支 `work/pre-v20.72.0-preparatory-r1`：当前分支与其已分叉（ahead 512 / behind 9）；不得切回旧 work 分支覆盖最新工程。
- `main` 未用于本轮开发或合并。当前工程应继续从 feature 分支 HEAD 接续，不重新导入或重做 R1 源码审计。
- 当前 feature 分支是完整游戏源码树，而不再是早期只有治理文档的空壳工作分支。旧快照中“GitHub 尚未导入完整 R1 源码”的陈述已过时。

R1 唯一基线档案：`VN-Simulator-V20.73.72.4-R1-Root-Cause-Fixes-Candidate.zip`  
SHA-256：`ca012c5fc0012f5bcd605c119699377d1f90e8642aa2f7ff5ac2fc7e6130ee31`  
R2/R3 只允许作为差异参考，不替代或整包覆盖 R1。

## 2. 最新通过的整轮 CI

Actions run：`51585555291`  
代码 HEAD：`778f450234a292d7f8f9ca5561f0841468c9dc870cbb7e4c9c1d79cf8dccb89c`

已通过：
- 完整 TypeScript 检查；
- 生产构建；
- V387–V418 专项门禁；
- V371 成员退出/申请 UI 回归；
- V305 LCSE profession-hire Shadow 合同回归；
- 既有领域、NPC 悟道/修炼/读书、双模式、精神修为及持久化/归档回归组。

V416 修复的真实 CI 根因：畸形贡献收据（包括 `null`）在校验后续时间读取时触发空值解引用。修复后仅对通过字段校验的凭证进行时序检查，同时验证聚合安全整数/服务时长上限；非法输入返回领域校验错误，而不是抛出 TypeError。V416 专项及整轮 CI 均通过。

CI 通过不等于预备阶段验收。尚未替代的验收：真实浏览器交互/IndexedDB、Windows 实机、R1 旧存档迁移/回滚故障注入、长跨度巡航等价性与压力、未完成 PRE 项的实际生产闭环。

## 3. PRE 阶段逐项真实进度

### PRE-01 / PRE-02 / PRE-03：功法、运行等阶熟练度、统一功法库

- V387–V410 已在当前分支形成连续工程单元：功法进度契约、潜力与运行资格、统一模板/数值矩阵、功法目录/编辑、典籍与悟道跨路径、AI 范例建议、使用收益、范例版本与并发、存档兼容、旧档超然境边界。
- 对应 V387–V410 测试已随最近完整 CI 通过。
- 高潜力功法可低于潜力等阶学习/持有/装备/选择；角色当前修为/精神能力是运行上限，不能被误作高潜力功法的学习门槛。显式最低修为/悟性/资质/职业/元素/前置条件仍独立生效。
- 仍不标记 PRE-01/02/03 完成：需要全类别内容与公式逐条对照用户的预备工程原文，覆盖所有作者/故事/战斗/NPC/存档引用入口，并完成真实旧存档及浏览器验证；双修场景实际结算闭环仍单独受 PRE-04 约束。

参考：`docs/engineering/PRE_V20_72_TECHNIQUE_PROGRESSION_V2_IMPLEMENTATION_CHECKPOINT.md`、`docs/engineering/PRE_V20_72_TECHNIQUE_POTENTIAL_RUNTIME_MASTERY_CONTRACT.md`。

### PRE-04：双修

- 现有双模式和互动流程是保护边界。
- 当前测试证明若干数值/引用边界未回归，但不能声称参与者选择、场景技能选择、主角与每位女性 NPC 的独立成长、结算事务及 Readback 已形成完整生产闭环。
- 不得将双修功法作为普通主动使用或普通被动收益，不得改变双模式分派和关系唯一权威。

状态：未验收。

### PRE-05：女性专属物品/装备/功法边界

- V411 已加入女性专属物品使用/装备权威规则测试，旧物品缺字段的存档语义得到保留。
- 当前测试通过不代表所有女性专属功法学习、修炼、使用和全部入口都完成统一门禁。

状态：部分实现，未验收。

### PRE-06：职业准入

- V412 已将新的真实职业准入条件与旧职业技能类别门槛分离；按 `Character.professions` 职业记录判断生活职业/修行职业、专业方向、职业等阶，并校验现代合同的稳定 `linkedSkillId`。
- 旧 `requiredProfessionCategory` / `minimumProfessionTier` 技能资格逻辑和旧组织默认策略保留，不被新职业身份门槛暗中重解释。
- V412 专项和全量回归通过。

状态：领域/准入编辑器子项已实现，完整目录选项—存档—所有实际审核入口矩阵仍需验收。

### PRE-07：领地居民、公民、组织成员、学生与雇员分离

已提交并经 CI 验证的连续单元：

- **V413**：新入职仅建立 C 层 Profession 雇佣合同与岗位名额变化；不再自动写入成员姓名/成员 ID/学院 Enrollment。LCSE v2 在提交后回读雇佣合同、岗位名额，并验证成员/Enrollment 与执行前状态不变。
- **V414**：新增 `deriveFactionRosterLayers`，分开投影正式成员、组织任命/职位、雇佣合同人员；保留旧 `deriveFactionRoster` 供兼容调用。退出/逐出成员不要求解除独立雇佣合同。
- **V415**：新组织职位分配显式选择 `membershipEffect='preserve'`；仅职位任命不推导成员身份。旧 helper 默认行为保留兼容；显式 member role 建立 B 层身份。
- **V416**：新增五级成员政策与贡献凭证的纯领域规则：学校/宗门/商业订阅/协会/政党政府/通用计划；AND/OR 资格组合；当前资格与最高历史等级；独立成员记录；贡献/消费/服务/出勤收据幂等和聚合校验。

重要未完成项：
- V416 的 `membershipPolicy` / `membershipRecords` 已通过 V417/V418 接入组织创建/编辑可选配置、组织申请事务、批准后成员记录创建、成员等级读模型和权威回读。V419 仍需完成会员退出/逐出时的历史记录终止状态和课程 Enrollment 独立保留；成员贡献来源写入与自动晋级仍未完成。
- 学院 `enrollments` 仍承担既有课程/功法学习年度预算与学习准入职责；不得把它替换为通用 B 层成员记录。
- 尚无 A 层国家/领地公民、居民、迁入迁出、多重国籍或军事身份的完整模型；不能由 Country 注册地点、普通组织成员数组或雇佣合同推断主权/国籍。
- 老 `members` / `memberCharacterIds` 数据尚未自动迁移到新成员账本；禁止猜测迁移。

状态：V413–V418 子单元已通过完整 CI；PRE-07 整体仍未验收。

参考：`docs/engineering/PRE_V20_72_PRE07_EMPLOYMENT_MEMBERSHIP_SEPARATION.md`、`docs/engineering/PRE_V20_72_PRE07_FIVE_TIER_MEMBERSHIP_POLICY_V416.md`、`docs/engineering/PRE_V20_72_PRE07_MEMBERSHIP_APPLICATION_INTEGRATION_V418.md`。

### PRE-08 至 PRE-12

- PRE-08：总部/分支/子公司/股权/控制/治理关系仍有早期基础，但类型化多层关系、生命周期、地域部署和完整引用校验未完成。
- PRE-09：职业技能及招聘合同已有基础；统一职业定义库/职业树/资格/工具设施/转职退休等全生命周期未完成。
- PRE-10：已有 NPC 求职、雇主审核和雇佣合同路径；玩家主导面试人选择、轮次、策略/证据、谈判、录用闭环未完成。
- PRE-11：已有世界时间推进和调度基础；年/十年巡航等价、事件预算、恢复、性能压力未验收。
- PRE-12：Story Archive 已有 generation/cursor/事务基础；世界隔离、导出/导入、回滚/故障注入和完整存档生命周期仍未验收。

## 4. 下一真实工程检查点

接续最新 HEAD，不重做 V387–V418。下一单元为 **V419：五级正式成员记录的主动退出/管理逐出生命周期闭环**，实施前继续逐条复核 PRE-07 原文并审查：
1. V417 已完成组织类型默认计划、编辑器显式配置、可选字段保存校验及旧档无字段保持缺省。
2. V418 已将显式启用的会员计划接入 `applyToFaction`：通过申请才追加成员记录，拒绝不写记录；仍保留申请费双边账本和现有 `FactionApplication` 事务/回读。
3. V418 对有既有 Enrollment 的申请保留原年度学分预算；缺省时才初始化旧课程账户。新计划 UI 不再仅凭课程 Enrollment 将学生推断为正式成员。
4. V419 必须让主动退出/管理逐出将唯一活动 MembershipRecord 转为终止历史，只移除 B 层兼容成员投影；不删除 C 层任命/雇佣，不重置新策略模式的课程 Enrollment，且做事务后权威回读。
5. 之后再实施贡献/消费/服务/出勤/考试等来源事件接入，必须带稳定 sourceId、幂等和双边账本回读；不可让 UI 直接生成贡献事实。

所有有实质意义的单元：先改代码和专项测试，立即提交 GitHub；再执行全量 TypeScript、生产构建、既有机制回归与针对性测试。不得在验证失败时标记完成。

## 5. 不可变保护条件

- 双模式规则及原有互动/场景流程不破坏。
- 全局内容禁令对生成、导入、角色、物品、组织、事件和叙事入口统一生效。
- 角色实体、关系和好感仍使用既有唯一权威，不按模式拆分。
- AI 只提供候选；事实必须经领域校验、权威命令、事务/事件和回读。
- 所有改动保留旧存档缺省语义、稳定身份、幂等与回滚；不能推断未知身份。
- Godot/UE5 是表现端，不能成为世界规则权威。

## 6. V20.72.0—V20.80.0 后续阶段

预备工程 PRE-01–PRE-12 没有全部验收前，不开始 V20.72.0 阶段交付。V20.72–V20.80 各阶段仍须按权威阶段扩展文档逐节对照；本快照不改变任何阶段验收标准。


---

## Superseding checkpoint — 2026-12-25

The detailed current repository checkpoint is `docs/engineering/CURRENT_PRESTAGE_CHECKPOINT_2026-12-25.md`. It supersedes earlier V416-only progress descriptions. The pre-V20.72.0 preparatory stage remains open; V444/V445 do not complete PRE-07 or the full pre-stage.
