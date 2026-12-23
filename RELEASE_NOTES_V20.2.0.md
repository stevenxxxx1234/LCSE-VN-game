# VN Simulator V20.2.0 — 升级说明

**版本性质：** 双模式应用层行动合同升级（源码候选包）
**基线：** V20.1.0
**依据：**《游戏内容完整优化表》与《动态世界游戏系统架构设计方案》

## 1. 本次升级目标

在不改动剧情故事模式与情爱交互模式底层规则的前提下，统一玩家行动的应用层入口，减少不同 UI 入口绕过请求校验、目标快照和审计标识的可能性。双模式共享同一世界与人物数据；本次的模式字段只用于识别当前行动入口和选择其 UI 目标列表，不代表人物、好感度或关系数据分区。

## 2. 已实现内容

### 2.1 统一行动请求合同

新增 `domain/gameActionContract.ts`：
- `GameActionRequest`：包含 schemaVersion、actionKind、requestId、mode、source、prompt、generateText、hoursToAdvance、trackedGoal、目标选择快照及创建时间。
- `selectTargetsForMode()`：剧情行动读取既有 `storyInteractionTargets`；情爱行动读取既有 `interactionTargets`。它只读取 UI 选择，不创建或更改人物/关系记录。
- `validateGameActionRequest()`：验证请求版本、行动来源与模式匹配、必填内容、时间值、目标格式、重复目标和巡航类型限制。
- 目标名称在进入请求前进行首尾空格清理与去重，避免空格导致后续名称匹配失败。

### 2.2 统一接入的行动入口

以下玩家入口改为走 `dispatchGameAction()`：
- 剧情主输入；
- 剧情快捷选择；
- 剧情互动面板（聊天、赠礼、战斗、切磋）；
- 势力界面的远程剧情互动；
- 情爱交互主输入和现有快捷互动入口；
- 天道巡航。

巡航现在通过请求合同冻结提交时的剧情目标、追踪目标与时间参数，然后调用原有 `handleStoryCruiseAction()`；原有巡航 AI 服务、剧情规则、事件追加、好感变化与时间结算顺序未被重写。

### 2.3 请求级模式范围

普通剧情请求只将剧情面板选择的人物作为本次主动互动目标；情爱交互请求只将原情爱面板选择的人物作为本次主动目标。请求提交后，界面选择变化不会反向改变已提交请求的目标列表。两个模式的选择 UI 状态可以并存，切换使用其中一种时不再因执行剧情行动而清除另一种模式的选择。

### 2.4 交互展示与审计

- 历史片段的表现根据片段自身 `isInteractionSegment` 标记，而不是根据当前是否选中情爱目标。
- 情爱选项仅在对应的情爱交互片段存在时显示；普通剧情选项保持原有入口。
- 情爱背景切换只在新增的情爱交互片段出现时触发。
- 标准叙事与巡航审计记录增加 requestId/source/schemaVersion/actionKind 元数据。
- 空历史状态下的选项判断增加可空保护。

## 3. 明确未修改的底层规则与领域

本次没有创作、改写或重构任何成人露骨内容，也没有修改现有情爱模式的底层规则。以下文件对照 V20.1.0 均保持字节级不变：

- `types.ts`；
- `services/relationshipSync.ts`；
- `services/interactionEngine.ts`；
- `stores/useRelationStore.ts`；
- `services/dualModeValidator.ts`；
- `services/eroticStatusProtocol.ts`；
- `content/rules/eroticInteractionRules.ts`；
- `content/rules/storyInteractionRules.ts`；
- `prompts/eroticInteractionRules.ts`；
- `prompts/storyInteractionRules.ts`；
- `components/EroticPactPanel.tsx`；
- `components/EroticStatusModal.tsx`；
- `stores/useEroticStatusStore.ts`；
- `components/EroticInteractionPanel.tsx`。

没有新增 `normalRelations` / `eroticRelations` 之类的独立关系存储，也没有复制人物实体或建立第二套好感度数据。现有 V20.1.0 关系字段、关系计算和关系映射行为均原样保留，本轮不对其作重新解释或改写。两种模式仍通过既有游戏状态和关系计算流程推进世界。

本次只在应用层为两种交互入口保留各自的“当前目标选择”，这与人物关系本身是不同概念；同一个 NPC 仍是同一个人物，同一套游戏角色和关系数据由游戏原有系统管理。

## 4. 文件变更概览

- 新增 `domain/gameActionContract.ts`。
- 修改 `services/actionHandler.ts`：统一入口、活动目标快照、巡航请求接入及审计元数据。
- 修改 `components/GameScreen.tsx`：玩家输入和快捷入口调用统一分发器、模式化显示历史选项、巡航接入统一请求。
- 修改 `components/StoryInteractionPanel.tsx`、`components/FactionScreen.tsx`：接入剧情模式统一请求。
- 修改 `stores/useInteractionStore.ts`：现有情爱交互入口接入请求分发器；既有规则与状态卡逻辑未改。
- 新增 `tests/gameActionContract.test.mjs`；扩展 `tests/turnSnapshotContract.test.mjs`。
- 更新版本号、README 与测试脚本。

## 5. 测试结果

已通过：
- `npm test`：回合快照契约测试通过；行动请求契约测试通过。
- 83 个 `.ts/.tsx` 文件语法转译检查：0 语法错误。
- `domain/gameActionContract.ts` 独立严格 TypeScript 检查通过（由 `npm run test:game-action` 执行）。
- ZIP 完整性检查通过。
- 受保护关系逻辑和模式规则文件与 V20.1.0 SHA-256 对照一致。

未通过／未完成：
- `npm run typecheck`：环境缺少 `vite/client` 类型包，报 TS2688。
- `npm run build`：环境没有安装 Vite，命令报 `vite: not found`。此前依赖安装受 npm registry 网络解析限制，本轮未能完成依赖安装。
- 未执行 Windows 实机启动、完整 UI 操作、Gemini/OpenAI 兼容接口端到端调用、长时间世界推进和多存档压力测试。

因此，本包是完整源码安装包和可继续验证的 V20.2.0 候选版本，不是已通过完整运行验收的稳定发行版，也不是预编译 EXE。

## 6. 已知限制与下一轮候选

- `Character` 当前没有稳定 `characterId` 字段，行动请求暂时沿用现有目标名称。依照架构方案，未来需要在获得兼容性迁移方案后，逐步将名称寻址升级为稳定 ID；本次不改 `types.ts`。
- 当前游戏 UI 使用两个既有目标选择列表记录各自入口的选中对象；它们不是关系数据。
- 巡航暂停仍沿用 V20.1.0 原有行为。本次只统一请求入口，没有重新设计暂停/取消语义。
- 统一 Game Domain Kernel、权威状态事务、领域事件、NPC 记忆与 LOD、完整战斗与经济系统仍按两份总方案后续迭代，不能因为本次请求合同接入就认定已经完成。
