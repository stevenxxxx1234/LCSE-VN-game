# PRE-07 工程单元 V418：五级成员计划接入组织申请事务

## 1. 目标与边界

V418 将 V416 的五级正式成员记录接入现有 `applyToFaction` 组织申请事务。只建立 B 层成员关系，不建立 A 层领地居民/公民身份，也不把 C 层岗位聘用当作申请成员的替代方式。

申请仍沿用现有流程：提交申请、按组织资格规则即时批准/拒绝、申请费双边记账、稳定 CharacterId、世界事务及权威回读。本单元未改写为新的异步审批系统。

## 2. 三种策略状态

`domain/factionMembershipApplicationRules.ts` 将可选策略分为：

- 缺少 `membershipPolicy`：`legacy`。旧存档继续原来申请/成员投影行为，不补建 V416 会员记录、不自动迁移。
- 明确配置且 `enabled: false`：`disabled`。拒绝新的 B 层成员申请，且在事务内重新读取策略；申请失败不扣费、不写成员记录。该组织下方独立招聘仍可继续。
- 显式配置且启用：`enabled`。只有 `resolveFactionAdmission` 批准后才追加正式 `membershipRecords` 记录。

策略字段若为 null、结构不完整或其他非法形状，申请入口 fail-closed，不把损坏策略误判成旧档缺省。

## 3. 事务写入与资格证据

批准后使用 `createFactionMembershipRecordForApplication` 追加新的稳定 MembershipId；资格证据仅从现有权威对象提取：

- 角色修为、精神、修行/精神/悟性资质；
- 已有生活/修行职业技能等阶；
- 该组织的在职 Profession 合同或显式组织任命上可读取的职业/职级数据。

不从 AI 文本、叙事结果或 UI 任意输入生成考试成绩、绩效分、贡献积分、消费金额、服务时长或出勤凭证。新记录以零贡献/零消费/零服务/零出勤开立，不伪造任何贡献收据。

申请被拒绝时不创建正式成员记录。重复活动/暂停成员、重复 MembershipId、同组织历史记录畸形、跨组织记录、同 ID 冲突等情况 fail-closed。历史已终止的成员记录保留，重新加入时创建新记录而不复活/覆盖旧记录。

## 4. Enrollment 与旧申请费账本

课程 `Enrollment` 仍是独立课程账户：继续承担课程/功法学习资格及年度学习预算。它不会成为新策略模式下的 B 层成员记录，也不会替代 `membershipRecords`。

- 批准申请时若没有课程 Enrollment，沿用旧行为建立年度预算初值；
- 若角色已经有 Enrollment，V418 保留原始 `joinedAtHours`、`annualStudyYear`、`annualStudyTierUsed` 及其它字段，不以新成员申请重置已使用学分；
- 显式策略模式下，只有课程 Enrollment 不会使角色被 UI 认定为正式成员；旧档无策略字段仍保留旧 Enrollment 兼容判定。

申请费沿用既有 `transferId`，收款方 Faction 与付款方 Character 继续各写一条对应的经济账本并做权威回读。该行为沿用旧申请流程，不改变拒绝申请费用规则。

## 5. 持久化与净化

`sanitizeFactionWorldContent` 现会保留 `membershipRecords`：

- 凭证说明通过现有全局内容规则规范化；
- 畸形历史记录不会在世界净化时被静默删除；后续申请/生命周期服务对畸形记录 fail-closed，供人工恢复；
- 非法可选 `membershipPolicy` 被隔离，但不删除组织本身或其会员历史；
- `members`、`memberCharacterIds`、`Enrollment`、申请记录、雇佣合同等其它旧投影不被替换。

## 6. 成员身份读模型与 UI

`deriveFactionRosterLayers` 读取唯一有效的活动/暂停 MembershipRecord 并显示五级称号。暂停会员仍是已存在的会员，不允许重复申请。

`FactionScreen` 的新策略模式按钮仅根据正式成员投影判定是否已加入；旧策略缺省时仍保留 Enrollment 兼容判定。明确关闭会员计划时隐藏/禁用 B 层申请，但招聘岗位仍可申请。

## 7. CI 验收

GitHub Actions run `51590688035`，HEAD `300e859833485b6d9268f163ca4d1925e14f91eac307384e354a6487caffd8df`，完整通过：
- TypeScript 检查与生产构建；
- V387–V418 全部专项；
- V371 组织申请/成员退出 UI 回归；
- V305 LCSE profession-hire Shadow 合同；
- 既有 NPC 悟道/修炼、双模式、持久化/归档等回归组。

V418 专项同时覆盖旧档缺省、禁用/启用策略、批准/拒绝、活动/暂停/终止历史、畸形/重复记录、保存净化、旧成员投影、双边申请费及课程 Enrollment 独立性。

## 8. 明确未完成

V418 不代表 PRE-07 完成。尚未完成：
- 成员主动退出/管理者逐出时将 MembershipRecord 置为 terminated 并权威回读；
- 启用策略下，退出成员不删除其独立课程 Enrollment；
- 手动添加成员、移除 member 角色与正式 MembershipRecord 的完整生命周期接入；
- 五级会员等级的来源事件凭证（消费/服务/出勤/考试/绩效）、来源 ID、幂等事务和经济双边账本核对；
- 贡献台账实时汇总、等级晋升/保留/暂停及组织 UI；
- 领地居民/公民/国籍/军事身份 A 层模型。

下一单元 V419 将处理 B 层成员状态退出/逐出事务。不得因成员退出而终止职业合同、移除其他组织任命、重置课程 Enrollment 或删除会员历史；历史成员记录只允许追加终止状态，不物理删除。
