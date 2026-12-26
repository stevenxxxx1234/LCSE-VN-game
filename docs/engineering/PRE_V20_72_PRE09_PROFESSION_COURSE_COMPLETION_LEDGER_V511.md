# PRE-09/V511：Profession Course Completion Evidence Ledger

## 1. 工程边界

V511 是 PRE-09 课程运行时的第一块证据基础设施：定义课程准入证据的三值判断、精确版本完成回执，以及 Character 所有的追加式完成回执账本。

本单元不替换或合并以下既有机制：

- Faction Academy / Faction Learning Offer：势力课程与贡献/学堂流程；
- NPC Book Study：人物阅读实体书并学习功法的独立流程；
- PRE-09 Profession Course Catalog：职业课程定义与版本库；
- V493 Profession Qualification Credential Ledger：资格凭证与资格签发是另一种证据对象。

## 2. 代码与测试

- `domain/professionCourseCompletionLedger.ts`
- `domain/v511ModelExtensions.ts`
- `stores/useCharacterStore.ts`
- `domain/gameCommand.ts`
- `tests/v511-profession-course-completion-ledger.test.mjs`
- `npm run test:v511-profession-course-completion-ledger`

## 3. 规则闭合

### 3.1 课程准入三值判断

`evaluateProfessionCourseEnrollmentEligibilityV1` 返回：

- `ELIGIBLE`：当前提供的课程、职业定义快照与所需证据均可验证；
- `BLOCKED`：证据已物化且明确不满足课程要求；
- `UNKNOWN`：职业等级、前置课程、资格凭证、书籍/工具持有或设施访问证据尚未物化，或定义快照无法验证。

课程要求包括精确 Profession Definition 版本、职业等级、前置课程回执、同职业资格凭证，以及课程声明的书籍、工具和设施要求。前置课程必须在本次课程开始前完成；资格有效性按课程开始时点判定。缺少数据不降格为通过。

### 3.2 完成回执

`createProfessionCourseCompletionReceiptV1` 固定课程与职业定义 ID/版本及定义指纹，并校验：

- 课程定义与职业定义的版本绑定及 active 生命周期；
- 交付方式属于课程允许集合；
- 课程开始、完成、签发时间顺序有效；
- 实际出勤小时不少于课程要求时长，且不超过课程时间跨度；
- 教师身份数量达到课程要求；
- 必需设施引用均有完成证据；
- 若课程要求考核，考核类型、通过结果、最低分数和评审人数均满足策略。

回执记录 offering、交付方式、出勤时长、教师、设施、考核、签发者、请求键，以及课程/职业定义指纹。

### 3.3 Character 所有的追加式账本

- Character 扩展字段：`professionCourseCompletionReceipts`。
- 每个人物最多 512 条回执；验证 owner、ID、请求键、时间、考核结构和证据指纹。
- 允许同一课程在不同 offering 中重修；回执 ID 和 request ID 必须唯一。
- 完全相同的回执重放幂等；重放前先重新验证回执指纹，篡改后的同 ID 请求不得被当作成功重放。
- CharacterStore hydration 验证账本；通用 upsert、主角初始化和普通 Character update 不能注入或覆盖账本。只有专用的 `character.profession-course.completion.record` 命令身份和 `profession-course:completion-ledger:store` 写入来源可通过保护边界。

指纹采用确定性 FNV-1a 风格完整性标记，不是密码学签名，也不等于对签发者身份的认证。

## 4. 验证结果

Run #1028：`52002728841`，触发提交 `7aed430b85401873fd5cf5c2d4a68f29a3665b19d47c788a7c85dbedc48643a2`，完整 workflow 140/140 success。覆盖全仓 TypeScript、生产构建、V511 定向测试、V492—V495、RES-01—05、V509、V510、PRE-04/V496—V499、PRE-11/V500—V503 和既有 technique/NPC/双模式/存档回归。

此前 Run #1027 的 V511 定向测试发现同 ID 重放路径先比较旧指纹、后验证新回执，允许被篡改的 payload 借用原指纹通过幂等分支。V511 已修正为先验证新回执，再比较完整规范序列化内容；Run #1028 的 V511 step 通过。

## 5. 未完成边界（不得误报为课程运行时已完成）

V511 的证据契约与 Character 账本已由 V512 的纯领域课程运行规则补充，但下列权威集成仍未实现：

1. V512 Offering/Session 状态尚未接入权威 WorldStore 命令、SaveBundle、TurnSnapshot/Undo 与跨 Store 回滚/恢复；
2. V512 的 instructorCharacterIds 仍是输入身份引用；尚未由 CharacterStore 验证教师实体、职业资格、组织任职或机构授权；
3. 书籍/工具实际持有与设施访问仍缺权威证据服务；不能把 catalog 引用当作物品持有或设施准入；
4. V512 可基于 Offering/Session 生成 V511 回执，但尚无可信 issuer 将其与 Character 回执账本写入、enrollment 关闭做成同一原子 TurnTransaction；不能仅凭回执 ID 标记已完成；
5. NPC 自主选课、日程冲突、上课与 World Tick 联动；
6. 浏览器 UI、旧档/跨 Store 回放与课程完成到 V493 资格签发的端到端闭环。

V512 不替代 Faction Academy 或 NPC Book Study，不自动授予技能或资格凭证。课程证据必须由后续权威服务从真实世界状态物化，不能让 AI 正文或普通调用方自声明为已完成。缺少证据继续保持 UNKNOWN。V513 已补齐独立的 Profession Career Grade Character 账本与精确版本晋升规则；下一独立单元为 PRE-09/V514 authoritative course offering persistence and transaction integration，复用 V511/V512/V513，不另造课程库、Offering/Session 规则、Career Grade 规则或完成回执账本。
