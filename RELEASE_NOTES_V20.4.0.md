# VN Simulator V20.4.0 — 升级说明

**版本基线：** V20.3.0  
**版本性质：** 命令/领域事件/存档一致性加强（源码安装包）  
**设计依据：**《动态世界游戏系统架构设计方案》与《游戏内容完整优化表》  
**存档 schema：** 21（仅增加兼容迁移与备份结构；API 密钥和媒体二进制不进入导出文件）

## 1. 本轮规划与边界

V20.3.0 已建立稳定 CharacterId 第一阶段、部分 GameCommand 写入、受限 ActionProposal、装备规则与基础攻击计算、NPC 周日程 LOD 投影。仍未形成完整 Canonical Game State、持久化事件日志、完整存档替换流程、完整战斗和完整 NPC 自主模拟。

V20.4.0 因此先推进可靠性底座：稳定主角指针、将世界事件与任务日志写入口接入 GameCommand、为已迁移命令建立持久 DomainEvent Journal，并修复完整存档导出/导入/自动恢复中的键覆盖与版本兼容问题。本版不宣称完成所有领域 Store 的统一，也不宣称完成完整事件溯源系统。

## 2. 已实现内容

### 2.1 主角指针稳定 ID 化

- `useCharacterStore.protagonistId` 运行时及持久化值改为稳定 `characterId`。
- 读取旧档时可通过 ECS 中的旧显示名找到主角并迁移为 stable ID。
- `postcheckWorld` 与回合快照验证兼容 stable ID，并兼容尚未迁移的旧名称指针。
- 角色改名不改变 stable ID。

### 2.2 扩展 GameCommand 写入路径

新增命令类型并接入：
- 世界事件新增/删除/确认/批量确认；
- 国家列表与修行体系映射更新；
- 世界数据重置；
- Journal 目标列表替换、追踪目标切换和重置。

已有 Character、Inventory、装备事务和世界时间命令仍保留 V20.3 的版本前置条件与幂等检查。各命令仍通过旧 Store 持久化，不代表所有 Store 已归并为一个数据库或所有旧写入路径都已迁移。

### 2.3 持久领域事件日志

新增：
- `domain/domainEvent.ts`
- `services/domainEventJournal.ts`

事件记录包含命令身份、参数/结果摘要、操作者、目标、来源、事务 ID、世界版本前后值和生命周期状态。摘要有长度、深度和集合上限，并过滤名称含 API key、token、secret、password、credential、authorization 的字段。

应用启动时先恢复事件日志和已提交命令幂等记录，再执行中断回合恢复。事务提交/回退会同步修正已迁移命令的事件状态。

该日志仅记录当前已接入 GameCommand 的命令，不是全游戏完整事件溯源、WORM 审计设施或跨所有 Store 的 ACID 事务。命令执行器仍有进程内缓存，持久幂等通过已提交事件重建。

### 2.4 完整存档包与导入恢复

新增 `domain/saveBundleContract.ts`，更新 `services/persistentStorage.ts`：
- 存档包格式升级为 v2，支持 schema 21；
- 覆盖开局设定、游戏状态、人物/ECS、背包、世界、关系边、Journal、模式状态、回合历史及领域事件日志；
- 识别 V20.3 以前部分 v8 游戏/角色键与旧版开局设定键，并映射到当前键；
- 导入前检查结构、每个 Zustand persist envelope、允许键清单、schema 和校验和；
- 缺失的当前键在导入时明确清空，避免旧存档残留数据混入新世界；
- 导入前自动备份，并在一个 IndexedDB readwrite transaction 中写入备份、当前键和旧键清理；
- 导出前等待存储写入与事件日志刷盘；导入/导出/恢复前拒绝未完成的游戏回合；
- 导入和恢复后重新加载页面，避免旧内存 Store 覆盖已恢复的存档。

导出文件不包含 AI/API 配置 Store（可能含密钥）、媒体库二进制与播放 UI 状态，因此 AI 提供商配置不会随存档迁移。FNV-1a checksum 只用于检测意外损坏，不是加密签名或防篡改证明。单文件大小限制为 50 MB。

### 2.5 关系 Store 持久化适配器

`stores/useRelationStore.ts` 只把 Zustand persist 存储适配器切换到现有 `idbStorage`，以便关系边纳入统一存档导出/导入。关系字段、关系计算、同步方法、映射与业务行为均未改动。

## 3. 双模式与规则保护

剧情故事模式与情爱交互模式仍共用同一个人物实体、世界、属性、资源、关系和存档；没有建立 `normalRelations` / `eroticRelations`，没有复制人物或好感度数据。没有改写剧情/情爱模式底层规则、成人规则、提示词、验证器或状态卡协议。

对照 V20.3.0，以下 14 个重点保护文件有 13 个字节级不变；唯一改动的 `stores/useRelationStore.ts` 仅更换 IndexedDB 持久化适配器：
- `types.ts`
- `services/relationshipSync.ts`
- `services/interactionEngine.ts`
- `stores/useRelationStore.ts`（storage adapter only）
- `services/dualModeValidator.ts`
- `services/eroticStatusProtocol.ts`
- `content/rules/eroticInteractionRules.ts`
- `content/rules/storyInteractionRules.ts`
- `prompts/eroticInteractionRules.ts`
- `prompts/storyInteractionRules.ts`
- `components/EroticPactPanel.tsx`
- `components/EroticStatusModal.tsx`
- `stores/useEroticStatusStore.ts`
- `components/EroticInteractionPanel.tsx`

## 4. 测试与验收

通过：
- `npm test`：回合快照、GameAction 双模式入口、V20.3 领域契约、V20.4 事件日志/存档契约四组测试均通过。
- `domain/gameCommand.ts`、`domain/domainEvent.ts`、`domain/saveBundleContract.ts`、`domain/version.ts` 独立严格类型检查通过。
- 92 个非声明 `.ts/.tsx` 源文件语法转译扫描：0 diagnostics、0 failures（`vite-env.d.ts` 为声明文件，不作输出转译）。
- 存档测试覆盖完整键集、缺失键清空、校验和篡改、未知键、JSON 损坏、旧键迁移、设置凭据拒绝、未来 schema 拒绝和空备份恢复。

未完成：
- 完整 `npm run typecheck`：环境缺少 `vite/client` 类型，TS2688。
- `npm run build`：环境未安装 Vite，`vite: not found`。
- npm 依赖安装：npm registry DNS/网络不可用，缓存没有所需依赖。
- Windows 实机、浏览器完整 UI、AI Provider 端到端、长时世界模拟及跨设备实际存档恢复尚未验证。

因此本包是已通过源码专项测试和干净目录测试的完整源码安装包，不是完成 Windows/浏览器运行认证的稳定发行版，也不是预编译 EXE。

## 5. 仍未完成与下一轮门槛

1. 获取完整依赖并完成 typecheck/build/Windows 与浏览器运行验收。
2. 将经济、资产、关系、NPC、任务以外的所有权威 Store 写入逐域迁移到 GameCommand + 事务。
3. 扩展领域事件以覆盖所有已迁移领域，并完善持久幂等、事件回放和备份恢复一致性。
4. 完成原生结构化 ActionProposal → LCSE 校验 → 明确领域命令映射。
5. 完成技能掌握、功法学习/激活、能量成本与回合制战斗闭环。
6. 完成 World Scheduler 的跨时段事件补算、NPC 目标/记忆、职业/势力/经济自主行动和冲突解决。

未经真实端到端验收的功能不得标记为完整完成。
