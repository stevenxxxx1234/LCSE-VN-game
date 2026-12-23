# VN Simulator V20.3.0 — 升级说明

**版本性质：** 稳定身份与 GameCommand 核心基础升级（源码安装候选包）  
**升级基线：** V20.2.0  
**依据：**《动态世界游戏系统架构设计方案》与《游戏内容完整优化表》

## 1. 本次迭代范围

本次先处理稳定角色身份和权威写入边界，并在不破坏 V20.2.0 旧存档与双模式入口的前提下，落地可单元测试的 AI 提案、装备规则、基础战斗及 NPC 日程调度组件。

## 2. 主要变更

### 2.1 稳定 Character ID 与兼容迁移
- 新增 `domain/characterIdentity.ts`，提供新角色 UUID ID 和旧档确定性迁移 ID。
- `ECSManager` 运行时 Map 以 `characterId` 为键，另建姓名索引；姓名仍可用于旧 UI / 关系字段 / 存档键兼容。
- 改名只改变显示名索引，不改变 `characterId`。
- 旧版姓名键存档读取时自动补发稳定 ID；重复 ID、同名实体或无效身份数据会拒绝整份 ECS 替换，不进行猜测或静默覆盖。
- 序列化暂时保留旧版姓名键和 `protagonistId` 名称指针，避免 V20.2.0 回合快照和旧存档不兼容；Character 内部持久化 `characterId` 和 `entityVersion`。
- `GameActionRequest` schema 升至 v2，行动时冻结 `targetNames` 与一一对应的 `targetCharacterIds`。重复或无法唯一解析的姓名目标会拒绝提交。

### 2.2 版本化 GameCommand
- 新增 `domain/gameCommand.ts`：包含命令类型、actor/target、参数、预期世界版本、预期实体版本、来源、事件 ID 和时间。
- 人物创建、更新、删除、改名、清空通过 `GameCommandExecutor` 校验后写入。
- 背包物品新增、重命名、移除、清空通过 GameCommand 写入。
- 游戏时间推进通过 `world.advance` 命令写入；NPC 日程投影和装备/基础战斗使用明确命令来源。
- 世界版本及人物实体版本的过期写入会被拒绝；同一个 commandId 若复用不同命令参数会被拒绝。
- 当前幂等缓存仍是进程内缓存，持久事件日志和跨进程幂等尚未完成。回滚恢复后会清理进程缓存，避免已回退命令被旧缓存拦截。
- 现有多 Store 仍未全部迁入统一内核；关系、世界事件、日志、经济等旧写入流程仍有待后续逐域迁移。本版不宣称 Canonical Game State 已彻底完成。

### 2.3 AI ActionProposal（受限适配层）
- 新增 `domain/actionProposal.ts`，将现有叙事输出适配为版本化候选提案。
- 当前白名单仅包括人物 `description`、`personalityTraitsText`、`motivation` 文本字段。
- 提案必须绑定本次 requestId 和已存在的稳定角色 ID；未知目标及越权字段会被拒绝。
- 本次不是对所有 Provider 的原生结构化输出改造，尚未将全部 NPC 模拟、事件、技能、战斗等 AI 返回都迁移为 ActionProposal；LCSE 端到端执行器也未部署。
- 为保持既有情爱交互底层处理不变，既有情爱模式路径不在本次切换新的提案写入机制。

### 2.4 装备与物品校验
- 新增 `domain/equipmentRules.ts`，把现有 UI 槽位映射在领域层再次校验：物品必须真实在背包中、类型必须符合槽位、不能重复装备、目标角色必须存在。
- 装备/卸下放在共享回合快照事务中执行，角色装备变化触发既有 `sanitizeAndCalculateStats()`，原有装备属性汇总计算继续使用。
- 物品与装备迁移不改变既有装备槽分类。技能书、功法书仍是“书籍物品”，不因持有或放入旧槽位而自动变成已掌握技能/功法。
- 物品定义/实例/持有关系的完整拆分、耐久、技能学习、功法激活和完整技能效果系统未完成。

### 2.5 确定性基础战斗计算
- `services/combatCalculator.ts` 从空导出改为纯函数 `resolveBasicAttack()`。
- 使用现有 `CombatStats.total*` 属性（其数值来自现有属性与装备重算），分开保存当前外部/内部承受值与最大衍生值。
- 命中概率有上下限，伤害减免使用递减收益曲线，命中结果由命令 ID 确定性计算；异常/非有限数值会拒绝执行。
- `services/combatService.ts` 提供共享回合事务内的基础攻击服务入口。
- 这仍不是完整战斗模式：没有战斗场景/回合 UI、能量消耗、技能与功法效果、冷却/状态效果、战斗日志和奖励结算；当前服务入口尚未接入完整战斗界面。公式参数是第一阶段的可测试规则，不视为最终平衡数值。

### 2.6 NPC Schedule / Simulation LOD 基础
- 新增 `domain/worldScheduler.ts`，提供 LOD 0/1/2/3 的 1/6/24/168 小时模拟间隔。
- 根据当前交互焦点、主角同城位置和既有关注状态分类 NPC。
- 能解析职业 `schedule.blocks` 周排班，在当前游戏时刻投影活动和地点；由游戏时间推进流程执行。
- 这是确定性日程投影，不是完整自主 NPC AI：尚无独立事件队列、历史补算、目标/记忆推理、社交关系变化、求职/工资、势力/经济行动及多角色冲突解决。

## 3. 双模式、关系与规则保护

剧情故事模式与情爱交互模式仍是两个既有交互入口，继续共享同一个角色实体、世界、属性、数值、背包、关系与存档体系。

本次没有新增第二套关系存储，没有修改关系类型、好感度计算、关系同步或关系映射逻辑。以下 13 个现有实现文件对照 V20.2.0 均字节级一致：

- `services/relationshipSync.ts`
- `services/interactionEngine.ts`
- `stores/useRelationStore.ts`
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

`types.ts` 只增加可选的 Character ID、实体版本、战斗当前资源和 NPC 活动/日程字段，以及类型定义；旧关系字段保持原样。

## 4. 测试与验收

**通过：**
- `npm test`：Turn Snapshot、Game Action Contract、V20.3 Domain 三组测试全部通过。
- 89 个 `.ts/.tsx` 文件语法转译：0 个语法诊断，0 个转译异常。
- 无外部依赖领域模块的严格 TypeScript 检查通过。
- ZIP 完整性、解压后 `npm test` 冒烟通过。
- 关系/模式规则保护文件对照 V20.2.0 的字节级 SHA-256 一致。

**未通过/未完成（环境阻塞）：**
- `npm run typecheck`：TS2688，缺少 `vite/client` 类型依赖。
- `npm run build`：`vite: not found`。
- npm 缓存为空；npm registry 请求返回 DNS `EAI_AGAIN`，无法安装依赖。
- Windows 实机、浏览器端到端、AI Provider 端到端、长时世界模拟及存档压力测试未完成。

因此，此 ZIP 是 V20.3.0 源码升级安装候选包，不是已通过完整运行认证的稳定发行版，也不是预编译 Windows EXE。
