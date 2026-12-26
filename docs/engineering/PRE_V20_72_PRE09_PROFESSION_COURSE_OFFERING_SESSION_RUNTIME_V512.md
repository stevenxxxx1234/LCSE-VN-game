# PRE-09/V512：Profession Course Offering and Session Runtime

## 1. 工程边界

V512 在 V511 的课程准入与完成回执契约之上，建立职业课程 Offering/Session 的纯领域运行规则。它不是第二套课程目录，也不是 Faction Academy / Faction Learning Offer，更不替代 NPC Book Study。

- PRE-09 Profession Course Catalog 仍是唯一课程定义与版本库。
- V511 `professionCourseCompletionLedger.ts` 仍是唯一课程准入证据评估、完成回执与 Character 追加式账本契约。
- V512 只负责把已定义课程组织成实际 Offering/Session 状态并生成可交给 V511 校验的完成回执；它不自动授予技能或职业资格。

## 2. 代码与测试

- `domain/professionCourseOfferingRuntime.ts`
- `tests/v512-profession-course-offering-runtime.test.mjs`
- `npm run test:v512-profession-course-offering-runtime`
- CI workflow：`.github/workflows/verify-pre-01-02-technique.yml` 中的 blocking V512 step。

## 3. 运行规则

### 3.1 Offering 创建与定义固定

- Offering 固定 Course Definition ID/version 与 Profession Definition ID/version；创建前校验课程—职业绑定、active 生命周期和交付方式。
- 校验开设者/Offering ID、报名窗口、教师人数、设施引用、Session 数量与排程。
- Session 不得重叠；排程总时长必须覆盖课程定义的 duration；报名截止不得晚于开课。

### 3.2 报名与退课

- 报名受 Offering open 状态、报名窗口、精确课程/职业版本、报名容量和重复报名约束。
- 资格评估复用 V511 `evaluateProfessionCourseEnrollmentEligibilityV1` 的 `ELIGIBLE/BLOCKED/UNKNOWN` 三值语义。
- 缺失职业等级、前置课程、资格凭证、书籍/工具持有或设施访问证据保持 UNKNOWN；明确不满足时 BLOCKED；不得把未知降格为通过。
- 只有报名截止且课程尚未开始时可退课；退课后名额可重新使用。

### 3.3 Session、签到与考核

- Session 只能在其排定时间窗内开始和完成；Offering 状态随 Session 开课进入 in-progress。
- 签到只能在 Session 完成后记录；记录者必须属于 Offering 已声明的 instructorCharacterIds；同一 Session 对同一学员只能记录一次。
- 实际出勤区间必须落在 Session 的实际开始/结束区间内，记录时间不得早于 Session 结束或晚于当前世界时间。
- 考核必须在全部 Session 完成且 Offering 结束后记录；考核种类、评分、评审人数按 Course assessmentPolicy 校验。

### 3.4 完成回执

- Offering 只有在全部 Session 完成后才能关闭为 completed。
- 生成回执时重新核对精确 Course/Profession 版本、报名身份、实际签到累计时长、教师/设施引用与考核结果。
- V512 直接调用 V511 `createProfessionCourseCompletionReceiptV1`，不复制回执结构/指纹/准入算法。
- 回执生成与 CharacterStore 账本写入、Enrollment 状态完成标记尚未形成跨 Store 原子事务；V512 不宣称 issuer 已可信认证。

## 4. 验证结果

Run #1038：`52007017767`，触发提交 `477c2c6a0e847fba0a19116f2e2f014c74fbc9cd83db66f44b3db4f2ede6187e`，完整 workflow **141/141 success**。

- step 5：全仓 TypeScript check — success
- step 6：production build — success
- step 113：V511 Course Completion Evidence Ledger — success
- step 114：V512 Course Offering and Session Runtime — success
- steps 117—121：PRE-09 RES-01—05 — success
- steps 122、127—129、131—138：V507、PRE-11、PRE-08、V510 与既有 technique/NPC/双模式/存档回归 — success

验证过程中，CI 先后发现并修正：候选准入错误引用未定义的 enrollment；BLOCKED 夹具未绑定已存在 Offering；版本负例错误地把合法的课程新版本当作非法，实际应验证 Course—Profession 版本绑定。最终 Run #1038 全量通过。上述修正没有放宽生产规则。

## 5. 尚未闭合边界（不得误报 PRE-09 完成）

1. **权威持久化**：尚未接入 WorldStore、authoritative GameCommand、SaveBundle、TurnSnapshot/Undo、读回和跨 Store 回滚。
2. **身份与授权**：instructorCharacterIds 仍是领域输入，尚未从 CharacterStore 验证真实人物、职业资格、组织职位或机构授权。
3. **资源证据**：书籍/工具持有、设施访问仍需从库存/设施世界状态权威物化；目录引用不是持有证明。
4. **可信 issuer**：回执尚未与 CharacterStore V511 追加账本和 Offering Enrollment 完成标记置于同一 TurnTransaction；不能只靠普通调用方提交 receiptId。
5. **NPC 与时间**：尚未实现 NPC 自主选课、课程日程冲突、自动出席、World Tick 执行与长期巡航联合验证。
6. **UI 与恢复**：尚无浏览器课程开设/报名/签到/考核 UI，也未完成旧档迁移、浏览器 SaveBundle 导入/恢复和 Undo 联合验收。
7. **资格隔离**：课程完成回执不自动授予 V493 职业资格凭证，也不自动授予技能；资格签发和能力学习仍由各自权威机制负责。

V513 已先补齐独立的 Character Profession Career Grade 账本与晋升规则，避免课程等级从 Profession.tier 推断。下一单元固定为 **PRE-09/V514：authoritative course offering persistence and transaction integration**。V514 必须复用 V512 的 Offering/Session 规则、V511 的回执账本和 V513 的 Career Grade 记录，不重建课程目录、准入判断、Offering/Session 规则或 Career Grade 规则。
