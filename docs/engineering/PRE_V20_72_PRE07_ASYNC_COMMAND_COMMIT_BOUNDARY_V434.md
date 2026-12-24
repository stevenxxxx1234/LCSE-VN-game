# PRE-07 V434：权威命令异步执行与事务提交屏障

## 1. 发现的问题

V432/V433 将一个组织的 A/B/C 准入申请、各维度审批与底层 A 层领地登记、B 层会员创建、C 层 Profession 雇佣服务串联起来。每个维度服务会在父事务内执行自己的权威写入，并需要等待异步 Store 写入和回读完成。

旧版 GameCommandExecutor.execute 的 handler 合同是同步 () => T，它会立即把 handler 返回值作为结果写入幂等缓存、增加 worldVersion 并通知 DomainEventJournal。把 () => Promise<T> 直接传给该同步 handler 会把 Promise 本身当作命令结果，造成命令/事件在异步事实写入结束之前就被标记为完成。这会破坏申请审批的权威事务边界，不能只通过删除 async 或忽略异常修补。

## 2. 修改内容

### GameCommandExecutor

新增 executeAsync：
- 校验 GameCommand、canonical fingerprint、expected world/entity version 和权威命令元逻辑；
- 同一 commandId + 同一 fingerprint 的并发请求共享同一 in-flight Promise（single-flight）；
- 同一 commandId 携带不同 payload 时，在 handler 执行前抛出 GameCommandConflictError；
- 等待 handler 完整完成后，才执行 RESULT_CORRESPONDENCE、递增 worldVersion、写入 completed 幂等缓存和发出 commit observer；
- handler reject 时不写 completed、不递增 worldVersion、不通知 commit observer；由外层事务生命周期执行 rollback 后可以复用同一语义 commandId 重试；
- 同步 execute 检测同 commandId 的 in-flight async，避免同步/异步路径交叉执行同一命令；
- 原有同步 execute API 与其行为保持兼容。

### executeAuthoritativeMutation

- AuthoritativeMutationInput.mutate 明确允许 T | Promise<T>；
- 权威 mutation 统一经 gameCommandExecutor.executeAsync，并在原有 TurnSnapshot / transaction lifecycle 内等待异步 handler；
- 嵌套命令仍通过 hasActiveTurnTransaction() 加入父事务，不另建快照；
- 这使 V433 的 apply / withdraw / approve / reject 命令，以及它们串联的 A/B/C 子服务调用，只有在异步领域写入和 readback 全部完成后才产生最终命令提交记录。

## 3. 同批 V433 类型闭合

为使统一 A/B/C 审批代码符合现有模型：
- 将 resolveFactionMembershipApplicationMode 从真实导出的 factionMembershipApplicationRules 导入；createFactionMembershipRecord 仍从 factionMembershipRules 导入；
- 各准入权威命令显式使用 mode: 'story'；
- 维度状态默认值在 spread 旧状态之后补齐，防止重复对象键，同时保留已经完成的历史审批状态；
- 招聘技能分类继续通过现有运行时 category/subCategory 元数据读取；不修改受保护的基础 Skill 数据结构；
- 招聘计划针对可选 positionPolicy 做显式窄化；
- 组织准入 UI 使用原生按钮支持的属性，不再传入不属于 HTML button 的 block prop。

## 4. 回归测试

新增 tests/v434-game-command-async-transaction.test.mjs 与 test:v434-game-command-async-transaction：
- 异步 handler pending 时，不增加 worldVersion、不写完成缓存、不触发 commit observer；
- 相同命令并发重放 single-flight，只执行一次 handler；
- 相同 commandId 不同 payload 在 handler 前冲突；
- handler 失败后命令不完成、不加版本、不发事件，同 commandId 可在事务回滚后重试；
- stale worldVersion 在 handler 执行前拒绝；
- 最终 observer 收到的是已解析的结果，而不是 Promise；
- 旧同步 execute 路径仍正常执行。

工作流将 V434 作为独立门禁，并对 domain/gameCommand.ts、services/authoritativeMutation.ts 与测试文件运行该门禁。

## 5. 影响范围与不变式

- 修复的是统一权威命令边界，使异步写入不会提前提交；没有改变 A/B/C 各层的权限、状态机、成员/雇佣语义。
- A/B/C 各自仍要求对应法域签发机关、组织控制者或招聘审批权限；V434 不把组织 owner、领袖显示名或地理位置转化成签发权。
- 仍使用现有 DomainEventJournal、TurnSnapshot 和 rollback 生命周期；子命令继续加入父事务。
- 不修改双模式入口、人物身份/关系/好感 SSOT、NPC 决策、战斗、功法晋升规则及内容禁令。

## 6. 未完成与验收边界

- 此报告记录的是代码级事务边界修复，不代表 V433 的全部审批/旧存档/浏览器 IndexedDB 行为已被 CI 或实机验证。
- 必须等待最新 HEAD 的完整 workflow（全量 TypeScript、build、V424–V434 与既有 V371/V305/功法/NPC/双模式/存档回归）通过后，才标记 V434 为 CI_VERIFIED。
- PRE-07 仍未整体完成：A 层迁居/迁籍与法域治理、B 层来源凭证贡献/消费/服务与自动晋级、C 层服务/绩效/贡献完整证据、组织结构治理和真实长期世界巡航仍需逐条按阶段扩展文档验收。
