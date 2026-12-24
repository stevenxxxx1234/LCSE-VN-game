# PRE-07 V426：A 层领地身份授予、退出与行政终止事务

## 1. 目标和范围

V423 建立 A 层领地居民/公民/军籍历史；V424 将记录绑定到真实 Country/City/Faction 图谱；V425 明确每个法域可签发的身份登记机关及唯一稳定 Controller 授权。V426 首次把这组领域规则接入真实的角色权威写入路径，提供授予、本人放弃和行政终止命令。

本单元只推进 A 层。它不自动加入组织 B 层会员、不自动创建 C 层岗位/雇佣，不改变角色的当前物理 Location，也不把一次国籍授予扩展成迁居或政治主权变更。

## 2. 权威命令

新增 services/territorialAffiliationService.ts：

- grantTerritorialAffiliation：由已配置的 Country/City issuer 对应 Faction 的唯一稳定 Controller 为目标角色授予 resident/citizen/military 记录。
- endTerritorialAffiliation：支持 voluntary 和 administrative 两种终止模式。
  - voluntary 必须由角色本人发起，只能放弃本人 resident/citizen；军事退伍不能通过本人放弃路径绕过征募机关。
  - administrative 必须由该记录对应法域 issuer 的唯一稳定 Controller 执行；军事终止仍要求显式配置的征募机关。
- 每次写入先重新解析当前世界法域配置、FactionId、Controller CharacterId、角色身份与生存状态，再写入 Character 的 A 层历史。
- 新记录保存稳定 TerritoryId、territoryKind、签发来源 DomainEventId、开始/结束世界时刻和历史名称快照。
- 通过既有 _internal_updateCharacter / Character sanitizer / ECS 更新路径写入，不直接操作 UI 投影或另造一个角色副本。

## 3. 命令、事务与回读

- GameCommandType 新增 territory.affiliation.grant 与 territory.affiliation.end，进入集中 GAME_COMMAND_TYPES 注册表。
- 两个服务均通过 executeAuthoritativeMutation；它们在既有父事务内执行时加入父事务，而不是创建嵌套快照。
- commandId 由调用方稳定 requestId 派生；相同 requestId 的成功请求重放读取原结果，异参复用相同 ID 触发 GameCommandConflictError。
- eventId 是每次尝试独立的 DomainEvent ID；失败回滚后重试可复用语义 requestId/commandId，但必须得到新的 eventId。记录中的 sourceEventId/endedByEventId 对应实际提交的尝试。
- 授予/终止写入后进行角色 A 层记录精确回读，并再次运行 V424 世界图谱引用校验。
- 事务失败时由既有 TurnSnapshot/DomainEventJournal/command executor 负责回滚和清理幂等缓存；服务不私自吞掉事务异常。

## 4. A/B/C 与其他既有状态的不变式

V426 只更新 Character.territorialAffiliations。专项测试锁定并检查：
- Country/City/Faction 图谱保持不变；
- B 层 memberCharacterIds、roleAssignments、membershipRecords、membershipPolicy 和课程 Enrollment 不变；
- C 层 professions、雇佣合同、普通职位任命不变；
- Location、关系/好感、技能、资产、战斗属性/资源不变；
- 多重国籍可并存，放弃一个身份只终止被明确选中的 affiliationId；
- 军籍必须引用当前法域允许的真实军事 FactionId；
- 无 issuer 配置的旧档继续可玩，但不能获得隐式授籍/居民登记/征募权。

## 5. 测试

新增 tests/v426-territorial-affiliation-authoritative-service.test.mjs 与独立命令 test:v426-territorial-affiliation-authoritative-service。

该测试使用 GameCommandExecutor、DomainEvent 与 runTransactionLifecycle 的内存适配器验证服务事务，不宣称替代浏览器 IndexedDB E2E。覆盖：
- Country 公民、City 居民、Military 军籍分别通过正确 Controller 授予；
- owner、外部角色和非授权 Controller 不可签发；
- 军事 Faction 未被根法域 allowlist 时拒绝；
- 已有另一个国家国籍时授予第二国身份，不覆盖既有记录；
- 同一已提交请求重放不产生第二条身份/第二个事件；
- 放弃某一国籍不会放弃另一国籍；
- 行政终止只能由正确法域 issuer Controller 执行；
- 军籍不能走 voluntary 自行放弃路径；
- 事务在 CharacterStore 写入后失败时，Character、worldVersion 和幂等缓存回滚，失败事件留为 rolled_back；相同 requestId 重试时以新 eventId 提交；
- 无 issuer 的旧法域无法签发；
- 授予/终止只改 A 层记录，B/C 与 Location/关系/能力/资产状态保持不变。

## 6. 明确未完成项

- V426 不把登记机关配置等同于主权、领土所有权、实际控制、占领、影响力或税权；这些仍需 Territory Governance 独立模型。
- 尚未提供 Country/City 法域授权编辑 UI；V425 当前政策需要后续权威治理编辑入口维护。
- 尚未把 A 层授予与 B 层组织申请、C 层职位聘用做成“本人明确选择”的三维联合准入事务；V426 不会自动创建其他层身份。
- 尚未建立迁居/迁籍、跨国搬迁、领地变更、军队转属、退伍审批、强制驱逐、临时居留/难民等更多政策状态。
- 尚未将 V424 dangling-reference 检查统一接入所有 Country/City 删除、移动、合并、快照导入/恢复路径。
- 尚未实现 PRE-07 剩余的 B 层组织类型准入矩阵、C 层职位五阶、分支/子公司治理与完整验收。

## 7. CI 与状态

本单元的服务、GameCommand 注册、专项测试、独立 workflow 步骤和本报告均提交到 feature/pre-01-02-technique-progression。只有当前 HEAD 对应的完整 GitHub Actions 运行通过后，才标记 V426 为 CI_VERIFIED。真实浏览器/IndexedDB、旧存档升级、Windows 实机和授权 UI 仍需要后续验证。
