# PRE-09/V513：Profession Career Grade Progression Ledger and Runtime

## 1. 工程动机与边界

V473 已建立 Profession Definition 的 `careerGrades` 与 `promotionRules` 元数据，但职业生涯等级没有 Character 权威记录。V492 候选门禁与 V511 课程准入不能把既有 `Profession.tier` 当作 career grade；该字段属于职业合同/技能等级旧结构，C 层 `organizationPositionTier` 又是组织职位位阶，两者均不是职业生涯等级。

V513 建立独立的 Character-owned Profession Career Progression：

- career progression 绑定精确 Profession Definition ID/version；
- grade-1 是初始职业路径基线；
- 晋升只由该定义版本中的显式 promotion rule 驱动；
- 技能节点、前置节点、资格凭证和服务时长是不同证据类型；
- career grade 不改变 Ability skill tier、`Profession.tier`、C 层组织职位位阶、薪酬、雇佣合同或人物关系。

V513 不替代 V473 policy editor，不创建第二套职业定义/资格目录，也不把职业晋升和 C 层组织职位晋升合并。

## 2. 代码与测试

- `domain/professionCareerProgressionRules.ts`
- `domain/v513ModelExtensions.ts`
- `services/professionCareerProgressionService.ts`
- `services/professionalService.ts`（精确版本 Job Profile 入职时初始化 grade-1 career record）
- `domain/professionJobProfileCandidateEligibility.ts`（minimumCareerGrade 读取 Character career ledger）
- `stores/useCharacterStore.ts`（ledger hydration、更新来源和 append-only 写入保护）
- `domain/gameCommand.ts`（`character.profession-career.progress`）
- `tests/v513-profession-career-progression.test.mjs`
- `tests/v513-profession-career-store-integration.test.mjs`
- `tests/v492-profession-job-profile-candidate-eligibility.test.mjs`（增加 grade evidence/版本测试）
- `npm run test:v513-profession-career-progression`

## 3. 数据模型与规则

### 3.1 Character 职业路径账本

`professionCareerProgressions` 每个人物按 Profession Definition ID 唯一一条路径记录，并固定 definition version、careerTrack、初始 grade、当前 grade、启动/更新时间、入职证据指纹和追加式晋升收据。

- 不同 Profession Definition 可有不同 career path；同一 definition 的版本变更不能自动覆盖旧路径。
- 已存在同 definition 但版本不一致时返回迁移待处理，不自动复制或重置 grade。
- legacy Character 没有该字段时保持缺失；不从 Profession.tier、Ability skill tier 或 C 层职位位阶推断。
- 初始 grade-1 仅由通过精确版本 Job Profile 候选门禁的正式入职事务创建；未关联 Job Profile/Profession Definition 的旧式直接雇佣不会被猜测性补写。

### 3.2 晋升规则

`evaluateProfessionCareerPromotionEligibilityV1`：

- 按当前 grade 找到精确 `fromTier -> toTier` promotion rule；
- 解析 requiredSkillNodeIds 的前置节点闭包，按节点类别/子类、最低 skill tier 与可选 Ability Definition ID 精确匹配；
- requiredQualificationIds 必须由同一 Profession Definition 精确版本下的有效 Character credential ledger 支持；
- rule 要求正数 minimumServiceHours 时，必须有可信的 verifiedServiceHours；缺少证据为 UNKNOWN，低于阈值为 BLOCKED；
- 多个匹配技能、缺失 Ability Definition 身份、损坏资格账本或快照不一致不做猜测，保持 UNKNOWN。

晋升收据包含 from/to grade、稳定 request/source event ID、技能节点证据、资格 credential ID、可选服务小时和证据指纹。账本验证 grade 链连续、时间单调、ID 唯一、证据集合与规则精确匹配，并重新计算指纹。

### 3.3 候选资格和正式入职

- V492 Job Profile 候选资格门禁使用 Character career progression 精确版本记录判定 minimumCareerGrade。
- 无 career record 且 minimumCareerGrade=1 时仍允许按正常 entry requirements 进入新职业；正式入职在同一 `profession.hire` TurnTransaction 中创建 grade-1 记录。
- minimumCareerGrade>1 时必须有精确版本 career record；没有记录/版本不一致为 UNKNOWN，等级不足为 BLOCKED。
- 不从 `Profession.tier` 或 `organizationPositionTier` 转换 career grade。

### 3.4 权威晋升命令

`promoteCharacterProfessionCareerV1` 使用 `executeAuthoritativeMutation` 和 interaction TurnTransaction：

1. 解析 Character 与精确 Profession Definition 版本；
2. 计算技能/资格/服务时长证据；
3. 在事务内重新读取并重验世界时点、人物、定义和晋升条件；
4. 追加一条晋升收据；
5. 通过 CharacterStore 专用命令身份写回；
6. 权威读回当前 grade 与 request receipt。

同一 request 重放幂等；冲突 request/source event fail-closed。CharacterStore 拒绝通用 upsert、主角初始化和普通更新注入/覆盖职业生涯账本；只允许正式入职的 grade-1 初始化和专用 career progress command 追加晋升。

## 4. 验证结果

Run #1060：`52010682561`，触发 HEAD `7e6759eb3e640b05620b0612a28fbd01c6f48db6393903c3c9109bfceea7304f`，完整 workflow **142/142 success**。

- step 5：全仓 TypeScript check — success
- step 6：production build — success
- step 111：V492 Job Profile candidate eligibility — success
- step 112：V493 Character-owned qualification credential ledger — success
- step 113：V511 Course Completion Evidence Ledger — success
- step 114：V512 Course Offering and Session Runtime — success
- step 115：V513 Profession Career Grade Progression — success
- steps 116—117：V494/V495 — success
- steps 118—122：RES-01—05 — success
- steps 123—135：V507、PRE-04、PRE-11、PRE-08、V510 — success
- steps 136—142：既有技术/NPC/双模式/持久化回归及 CI 记录上传 — success

V513 专项测试验证精确版本绑定、grade-1 起始、promotion rule、技能节点与前置节点、资格账本 UNKNOWN/BLOCKED、服务时长 UNKNOWN/BLOCKED/ELIGIBLE、证据指纹、追加式 grade 链、幂等重放、冲突拒绝，以及旧 Profession.tier 不被误作 career grade。V492 回归增加 minimumCareerGrade 的无证据 UNKNOWN、低级别 BLOCKED、精确版本晋升后 ELIGIBLE 和版本不一致 UNKNOWN。

## 5. 尚未闭合边界

1. **服务小时证据源**：V428 到岗考勤不是完整服务小时；V436 组织服务贡献也不是职业服务小时。正数 `minimumServiceHours` 目前保持 UNKNOWN；promotion service 不接受普通调用方自报时长。
2. **NPC 自主晋升**：promotion service 尚未接入 NPC Agent 目标/World Tick 调度，不能声称 NPC 已自动晋升。
3. **独立职业启动**：目前 grade-1 由正式、已固定职业定义的 Job Profile 入职创建；非雇佣学习者的独立职业路径启动尚未实现。
4. **legacy/version migration**：旧职业合同没有 Career Grade ledger 时不推断；Profession Definition 版本变化时不自动迁移。
5. **SaveBundle/Undo 专项闭合**：Character ledger 随 Character/ECS 状态保存并处于 TurnTransaction 写入边界内；但尚未对 SaveBundle 导入的 exact-definition cross-reference、Undo/restore 与损坏账本 fail-closed 做 V513 专项端到端验收。
6. **课程世界集成**：V512 Offering/Session 尚未接入 WorldStore 权威状态、SaveBundle/Undo、可信教师/资源证据和跨 Store 回执签发；下一单元 V514 处理，不重建 V512/V511/V513 规则。
7. **证据指纹性质**：当前 FNV-1a 风格 fingerprint 是确定性完整性标记，不是密码学签名或身份认证；授权边界仍由专用命令/服务与权威状态验证承担。

V513 的领域模型、候选资格、入职初始化和权威晋升服务已实现并通过全量 CI，但上述边界意味着 PRE-09 和 V20.72.0 前预备工程仍未阶段验收。
