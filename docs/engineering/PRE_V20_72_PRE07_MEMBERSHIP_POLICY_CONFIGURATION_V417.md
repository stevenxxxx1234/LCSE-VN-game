# PRE-07 工程单元 V417：五级成员计划的可选配置与持久化

## 1. 范围

V417 只建立组织侧 B 层五级正式成员计划的可选配置入口、组织类型默认模板、权威保存校验与世界 Store 内容边界。它不接入申请审批或成员贡献事件，也不改变现有成员加入/退出、课程 Enrollment、职业聘用及职位任命事务。

## 2. 组织类型默认模板

新建组织写入 `Faction.membershipPolicy`：

- `high_school`、`university` → `school-student`；
- `sect` → `sect-member`；
- `association` → `association-member`；
- `government` → `party-member`；
- `research_institute` → `generic-member`；
- `company`、`general` 等未注册的纯运营组织 → 显式关闭的 `generic-member` 计划，除非设计者显式选择其他计划。

商业订阅计划可由公司/商业运营组织主动启用，默认采用 `highest-attained` 保留策略。其它模板沿用 V416 所定义的五级门槛。

## 3. 编辑器

`FactionOrganizationEditor` 增加“五级正式成员计划（B 层）”区块，可：

- 对旧版未配置组织显式创建默认计划；
- 选择学校、宗门、商业订阅、协会、政党/政府或通用成员计划；
- 开启/关闭正式成员等级体系；
- 选择“按当前资格升降级”或“保留历史最高等级”；
- 编辑五级称号和等级说明。

当前区块只编辑称号/说明和模板选择，晋级阈值由 V416 模板提供，不允许通过 UI 直接改写贡献凭证或伪造资格事实。未来需要阈值编辑时必须单独完成完整数值校验与审批。

## 4. 旧档兼容

`membershipPolicy` 是可选字段。若旧 Faction 没有该字段：

- 编辑器打开后保持“旧版兼容 / 未配置”状态；
- 未点击“配置五级成员计划”并保存其它信息时，不会自动补写默认策略；
- `saveFactionOrganization` 的 update 未提供该属性时保留当前字段，不做隐式迁移；
- 只有显式配置时，服务层才验证并写入策略；
- `membershipRecords` 不在 V417 迁移，不从 `members`、`memberCharacterIds` 或 `enrollments` 推断。

## 5. 世界内容保存边界

`sanitizeFactionWorldContent` 对显式策略执行 V416 结构验证和现有全局文本规范化：

- 合法五级计划按稳定字段结构保留；
- 含不合法等级结构或违规文本的可选计划字段被隔离（设为未配置），但不会因为该可选字段不合法而删除整个 Faction；
- 旧版 members / memberCharacterIds / enrollments / applications / employment contracts 等原始投影不被改变。

V417 尚无 B 层 membershipRecords 生产写入，因此若后续出现记录与无效策略并存，必须在成员记录生命周期工程中单独实施恢复/阻断策略，不得静默重建或删除历史记录。

## 6. 明确未完成

V417 不代表 PRE-07 已完成。尚未交付：
- 把 enabled 五级计划接入正式组织申请/审批事务；
- 对 disabled 计划阻止新 B 层申请，同时保留没有策略字段的旧档行为；
- 将活动成员记录写入 `membershipRecords` 并做提交后权威回读；
- 将课程 `Enrollment` 与 B 层会员资格继续分离但保留既有学习年限/学分预算；
- 手动添加成员、管理者逐出、成员主动退出的会员记录状态事务；
- 贡献/消费/出勤来源事件凭证、来源 ID、幂等和经济双边账本核对；
- 领地居民、公民、国籍及军事身份（A 层）。

## 7. 测试

新增 `tests/v417-faction-membership-policy-configuration.test.mjs`，覆盖组织类型默认策略、公司显式订阅计划、五级结构校验、合法策略通过世界内容净化、旧档无字段保持缺省、非法策略隔离但 Faction 与旧成员字段仍保留、编辑器及权威保存服务可选字段语义。对应 `test:v417-faction-membership-policy-configuration` 已接入 PRE 工程 CI；以对应 Actions run 通过为最终验收依据。
