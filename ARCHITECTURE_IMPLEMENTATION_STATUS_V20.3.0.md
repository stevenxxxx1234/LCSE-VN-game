# VN Simulator V20.3.0 — 架构实施状态

## 1. 相对 V20.2.0 的升级定位

V20.2.0 已完成 `GameActionRequest` 应用层合同，但还没有稳定 Character ID、真正统一的领域命令入口、ActionProposal 规则执行器或 NPC Scheduler。本版在同一 V20.2.0 源码基线上推进这些接口的第一批可测试实现；没有推倒旧 Store，也没有改变双模式底层规则。

## 2. 六项优先任务状态

| 优先任务 | V20.3.0 状态 | 本版真实范围/剩余工作 |
|---|---|---|
| 1. 完整依赖安装、构建和实际运行验收 | **阻塞，未完成** | npm cache 为空，registry DNS EAI_AGAIN；`typecheck` 缺 `vite/client`，`build` 缺 Vite。89 源文件语法扫描及专项测试通过，但不能代替完整构建和 Windows 运行。 |
| 2. 稳定角色 ID 与名称兼容迁移 | **第一阶段完成** | ECS 以 stable `characterId` 作为运行时主键；姓名 secondary index 保留兼容查找；旧档 deterministic 迁移；改名保留 ID；行动请求保存 stable IDs。`protagonistId`、旧关系字段和部分历史文本仍按显示名兼容，后续逐域迁移。 |
| 3. 统一 GameCommand 与权威写入入口 | **部分落地** | Character、Inventory、equipment transaction 和 world clock 有版本化命令入口；有世界/实体版本前置条件和内存幂等。世界事件、关系、Journal、经济及若干旧路径尚未全部迁移；不是完整 Canonical Game State，也不是持久 Event Journal。 |
| 4. AI ActionProposal 与规则执行 | **受限适配完成** | 现有叙事输出进入窄白名单人物文本提案，绑定 requestId/CharacterId；未知目标和越权字段拒绝。Provider 原生结构化输出、完整领域 Command 映射、LCSE 全流程、NPC/世界事件全部迁移均未完成。情爱模式底层处理保持原样。 |
| 5. 装备、属性、技能、功法及战斗深度联动 | **装备基础校验 + 基础攻击计算完成** | 装备所有权/槽位/重复装备检查通过回合事务；装备变化复用原有派生属性计算。新增可测的普通攻击命中/伤害/当前资源结算。技能研修、功法学习/激活/效果、能量消耗、回合 UI、状态效果、胜负奖励和战斗日志尚未完成。 |
| 6. 动态世界调度与 NPC 自主行动 | **日程 LOD 基础完成** | 1/6/24/168 小时 LOD 更新间隔及职业周排班投影可执行。还没有完整 NPC 目标/记忆/自主行动、事件队列/历史补算、势力/经济/职业行动和冲突解决。 |

## 3. 当前权威数据路径

```text
旧版存档 / V20.2 Name-keyed ECS
              │
              ▼
   legacy CharacterId migration
              │
              ▼
ECS runtime: Map<CharacterId, Character>
              │
    UI/name compatibility index
              │
              ▼
GameActionRequest v2 / targetCharacterIds
              │
              ▼
GameCommand + world/entity version checks
              │
      ┌───────┼───────────────┐
      ▼       ▼               ▼
 Character Inventory       World Clock
 Store      Store          advance
      │       │               │
      └───────┴──────┬────────┘
                     ▼
          existing turn snapshot
                     │
                     ▼
          current persisted stores
```

该图描述本次已迁移范围，不代表所有 Store 已经成为单一物理数据库。关系、世界事件、Journal、经济等仍有旧写入路径，后续必须在保持现有关系数据规则的前提下逐个迁移。

## 4. AI 提案边界

```text
Legacy narrative provider response
              ↓
       ActionProposal adapter
              ↓
 requestId / CharacterId / whitelist validation
              ↓
 profile text patch only
              ↓
       GameCommand write path
```

目前白名单限定在人物描述、性格文本和动机文本。数值、资产、技能、功法、装备、关系和战斗结果均不属于本版提案适用范围。此处是迁移桥，不是完整 AI Semantic Engine / LCSE Middleware 部署。

## 5. 战斗与调度实施边界

- `resolveBasicAttack()` 只处理普通攻击的确定性命中、伤害减免和当前外部/内部资源；它没有战斗会话、回合队列或奖励。
- `executeCombatBasicAttack()` 已有事务服务函数，但尚未接入战斗 UI，不应描述为玩家可从界面完整开战。
- NPC Scheduler 根据游戏时钟对当前时间点的周排班作投影，不会补算每个跳过小时的全部事件；长时间推进的事件精度需要后续事件队列实现。
- 生活职业、修行职业等级约束、技能掌握、学习、训练、工资与经济活动仍待完整实现。

## 6. 兼容与保护

- `Character.characterId`、`entityVersion`、`combatResources`、`combatStatus`、`currentActivity`、`lastWorldSimulationAt` 均为可选扩展字段，旧存档可迁移。
- `SCHEMA_VERSION` 保持 20：本版新增字段均可选且有 hydration 兼容逻辑，未做破坏性存档布局迁移。
- ECS 序列化继续保留姓名键与旧主角名称指针；运行时 identity 不再依赖姓名。
- 双模式选择和关系数据不拆分；没有建立 `normalRelations` / `eroticRelations`。
- 关系、好感度、模式规则及成人模块的 13 个实现文件与 V20.2.0 字节级一致。

## 7. 测试结果

- `npm test`：三组测试通过，包含 10 类快照损坏用例、双模式行动来源/目标校验、稳定 ID 迁移/改名、ECS 恢复原子性、命令冲突/幂等、提案白名单、装备规则、LOD 日程与基础战斗。
- 89 个 TS/TSX 文件语法转译扫描：无语法诊断、无转译异常。
- 纯领域模块严格检查通过。
- 全项目类型检查/构建/Windows/AI E2E 尚未完成，具体原因见发布说明。

## 8. 下一轮建议

1. 先获得可用 npm 依赖环境，完成完整 `typecheck`、`build` 和 Windows/浏览器真实运行验收；在该门槛通过前不应把版本标为稳定发行。
2. 将主角指针、历史事件参与者、任务目标和其他名称引用逐步迁移为 CharacterId，但保留显示名投影；关系内部数据与计算规则不在该迁移范围内。
3. 将 world/event/journal/economy 等旧 Store 写入口逐个迁移至事务化 GameCommand，并引入持久 DomainEvent/幂等表和跨存档恢复一致性。
4. 将 Provider 输出改为原生结构化 ActionProposal，接入 LCSE 校验与允许的领域命令映射。
5. 在确认数值约束和完整学习数据结构后建设技能掌握/功法学习和完整回合战斗；不能以技能书持有替代学习状态。
6. 扩展 World Scheduler 事件队列、跨时段补算、NPC 记忆/目标、职业、势力及经济自治。
