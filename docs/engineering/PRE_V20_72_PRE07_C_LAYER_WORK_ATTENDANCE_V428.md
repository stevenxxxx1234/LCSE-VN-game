# PRE-07 V428：经核验工作班次到岗写入 C 层 Profession 出勤凭证

## 1. 背景与边界

V427 已经把 C 层运营职位从原技能资格 1–12 阶中分离，建立组织专属五阶策略、角色初始阶、岗位发布等级、任命读模型和 Profession 合同等级。

但等级只有在真实履职证据进入权威账本后才有演化意义。V422 已在 NPC 正式工作班次服务中建立一项到岗事实，并明确其只证明该时点经合同、排班、资格和地点核验后到岗，不证明完整班次时长、服务交付、生产产出、销售或工资。

V428 将同一项已提交 DomainEvent 作为可追溯证据写入已启用五阶职位策略的 C 层 Profession 合同。它没有扩大 V422 的证据含义。

## 2. 新增规则

domain/factionPositionRules.ts 新增：
- createFactionPositionWorkShiftAttendanceReceipt：由 employerFactionId、CharacterId、Profession contractId 与已提交 DomainEvent ID 生成稳定、事件级唯一凭证；
- applyFactionPositionWorkShiftAttendance：仅对启用职位策略、且 Profession 已有合法 C 层 roleKind/positionTier 的活动合同应用凭证。

凭证事实：
- kind = work-shift-attendance；
- attendanceCount = 1；
- contributionPoints = 0；
- serviceHours = 0；
- sourceReferenceId 指向本次 NPC work-shift 的实际 DomainEvent ID；
- 同一事件重放为 no-op；不同已提交班次在同一长期 Profession 合同上分别形成独立凭证；
- 相同 receiptId/sourceId 若被重绑到不同来源事实或时间，拒绝写入；
- 完整职业合同、职位等级、组织策略、历史最高阶和现有证据必须有效；暂停/终止/旧版无五阶等级 Profession 不会被自动迁移。

同一 Profession 可有多个独立班次凭证。事件级稳定哈希包含 employer、character、contract 和 DomainEvent 来源，不能把整份长期雇佣合同锁成“一生只有一张出勤凭证”。

## 3. 生产事务接入

services/abilityService.ts 的 executeNpcWorkShiftDuringWorldTick 在原有完整 V344/V345 工作到岗验证、角色活动时间线/NPC 记忆回读之后，再尝试 C 层独立证据投影：

1. 找到唯一雇主组织及其当前 positionPolicy；
2. 在同一角色中按 Profession ID、employerFactionId 和 active 合同状态找到唯一合同；
3. 仅当组织显式启用 C 层职位五阶策略、且 Profession 已有显式职位类别/等级时调用 V428 规则；
4. 更新 Profession 的 organizationPositionAttendanceCount、最高/当前 C 层等级和 append-only receipts；
5. 使用原 CharacterStore 权威更新路径写回同一角色；
6. 回读同一 Profession、收据 ID、kind 与 sourceReferenceId。

可选 C 层投影中的 FACTION_POSITION_* 数据错误按 fail-closed 处理：不让一个畸形/歧义的职位证据账本阻断已经通过原合同与地点校验的基础 C 层到岗事件。非 C 层数据异常和意外存储错误仍触发原事务失败，不被静默吞掉。

B 层 V422 的 attendanceSources 与 MembershipRecord 继续通过独立规则执行；B/C 凭证分开存储，任何一层不会推断另一层身份。

## 4. 等级变化与守恒不变式

- 只有政策门槛显式包含 attendanceCount 时，工作到岗次数才可影响 C 层等级；组织可以设置其他贡献点数/服务小时门槛，但 V428 不凭到岗事实生成这些指标。
- C 层当前等级不低于该职位类别的初始起始阶；历史最高阶单独保留。
- V428 不修改 Profession.tier（原技能资格等级）、JobOpening.positionTier（1–12 岗位技能要求）、B 层 MembershipRecord.currentTier。
- 不更改工资、资产、货币、雇佣合同状态、排班、技能、职业名称、地点、关系/好感、NPC 活动记录的既有语义。
- 到岗只写一次出勤，不折算班次时长，不发贡献积分，不生成产出或服务交付。

## 5. 测试

新增 tests/v428-profession-position-work-shift-attendance.test.mjs 与独立 test:v428-profession-position-work-shift-attendance CI 门禁。

覆盖：
- 单次到岗的 C 层收据金额/服务小时/贡献积分全部为零，只计一次 attendance；
- 根据显式的五阶组织策略，满足出勤门槛时可晋升 C 层等级；
- 同一事件重放不重复累计；不同班次在同一 Profession 合同上可以分别计数；
- 同一事件改时间/改来源 ID 冲突；倒序事件拒绝；
- 禁用策略、旧合同无职位等级、错误合同 ID、已终止合同、畸形/重复收据拒绝；
- abilityService 只在原合同重新验证之后接入 C 层证据，并用 DomainEvent ID 和 CharacterStore 权威回读；
- V344 对生产/销售/工资事实的排除守卫保持不变；
- V422 B 层出勤仍为独立路径，学校学员出勤不被上班到岗替代。

## 6. 尚未完成项

- V428 只接入 C 层的到岗出勤证据，不代表完整职业服务时长、服务交付、绩效、产出、薪资结算已经实现。
- 管理层/岗位任命证据仍需来自各自真实的授权/工作事实；不能把同一雇佣合同的到岗自动复制成公司股权、治理权或职位任命。
- 组织三类加入机制（A 领地身份、B 总成员、C 运营职务）的本人选择与联合准入/退出事务尚需进一步完成。
- 分支/子公司层级、授权链、控制权与股权分离尚未实现。
- PRE-07 仍未完成；V426/V427/V428 的单元 CI 通过也不能替代浏览器 IndexedDB、真实旧档、长时间世界巡航和 Windows 实机验收。

## 7. CI 状态

V428 代码、测试、独立 workflow 步骤和本报告已提交至 feature/pre-01-02-technique-progression。对应 HEAD 的完整 GitHub Actions 通过后，才可标记为 CI_VERIFIED。
