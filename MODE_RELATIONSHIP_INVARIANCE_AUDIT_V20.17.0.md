# 双模式与统一人物关系专项审计 — V20.17.0

## 1. 准确称谓

| 屏幕位置 | 正式称谓 | 内部 GameAction 值 | 定义 |
|---|---|---|---|
| 左侧快捷操作 | **情爱交互模式** | `erotic` | 情话、礼物、双修、约会等快捷入口，使用既有情爱交互协议 |
| 右侧快捷操作 | **剧情互动模式** | `story` | 聊天、赠礼、战斗、切磋等快捷入口，使用既有剧情互动流程 |

`story` 是请求来源/入口枚举值，不是“故事世界”或第二人物系统。V20.17.0 在 `domain/gameActionContract.ts` 中补充注释，明确映射关系；没有重命名或改变线上请求值，以免破坏既有数据/调用兼容性。

## 2. 权威人物/关系结构

- 人物实体由共享 `Character` 集合和稳定 `CharacterId` 标识。
- 关系图只有一个 `useRelationStore.edges`，每一对角色对应一条按端点排序的共享 `RelationEdge`。
- 同一条边记录 `aToB`、`bToA` 双向好感、关系类型 `tags`、是否相识和来源；V20.17.0 在同一边对象上增加可选 `aToBTrack` / `bToATrack`，使两个方向原有轨道也属于同一个关系边。
- `Character.affinities` 和 `Character.relationships` 是保护的旧互动引擎/角色面板需要的角色侧兼容投影；正式关系服务会在同一父事务中同步/对账投影与唯一共享边。它们不是按模式复制的关系表。
- 没有 `normalRelations`、`eroticRelations`，没有双份 `Character`，没有按模式生成的关系边。

## 3. track 字段的真实含义

`AutonomousAffinityRecord.track` 取 `normal` 或 `erotic`，位于同一个角色对另一个角色的单向好感记录上。它不是第二份好感度，也不是切换模式的 UI 状态；但也不应简单说它“纯粹是标签”：

- `systemCalculator.mapAffinityValueToState()` 使用 track 将同一数值映射为既有 `RelationshipState` 语义。
- 受保护的 `interactionEngine.applyPassiveAffinityDrift()` 只对 `track === 'normal'` 的记录应用旧的自然好感漂移逻辑。
- 显式业务动作 `establishEroticRelationship()` 会按既有规则把这条关系双方的轨道改为 `erotic`，并调用关系对账；这是建立关系的明确业务效果，不是模式按钮切换。
- 单纯切换入口、点击快捷键、打开/关闭补充指令对话框，不会改变 `affinityValue`、`track`、关系类型或关系历史。

共享边方向的轨道扩展采用可选字段；旧存档未携带时仍可读取，下次关系投影对账会从 Character 兼容投影补齐。重命名在端点字典序变化时，同步交换好感数值和轨道，确保谁对谁的状态不反转。

## 4. GameAction 请求不会复制关系

`createGameActionRequest()` 只根据 UI 入口选择对应的目标名单：

- `story` 只选择 `storyInteractionTargets`；
- `erotic` 只选择 `interactionTargets`；
- 去重、规范化后只形成目标姓名和提交时解析的 `CharacterId`。

请求对象没有 `affinities`、`relationships` 或 `RelationEdge` 字段。两套目标选择只记 UI 选择，不是两个人物或关系集合。

## 5. 快捷键二段式流程核查

- 点击左/右快捷键的 `onClick` 仅执行 `setSelectedAction(action)`，不会调用 dispatch。
- 对话框展示原快捷键基础提示，并附带玩家补充指令；输入限制 2,000 字符。
- 只有提交表单才调用 `handleInteractionAction()`（情爱）或 `dispatchGameAction()`（剧情）。
- 取消、关闭、Escape、背景关闭不会提交，不生成文本、不推进游戏时间。
- 同步提交锁阻止快速双击；两个入口等待 `dispatchGameAction` 的异步布尔结果，回合提交成功才关闭；目标身份/请求校验失败或事务回滚时保留对话框并显示错误。
- 原有 5 个情爱快捷键和 4 个剧情快捷键提示文本保持原样。

## 6. 保护与验证

14 个保护文件相对 V20.16.0 逐字节一致：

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
- `types.ts`

新增 UI 外壳 `EroticShortcutPanel.tsx` 替换 GameScreen 的展示组件，但旧受保护 `EroticInteractionPanel.tsx` 保留且未修改；确认后仍进入相同 `erotic` action handler，不修改其规则协议。

自动化测试覆盖：两种入口目标选择互不污染关系对象、双向关系投影为单边、两个方向轨道随重命名翻转仍对应原角色、快捷键点击只开对话框、请求/取消与关系数据不互相改写、14 个保护文件哈希一致。
