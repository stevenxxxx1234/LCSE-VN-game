# 动态世界架构实施状态 — V20.39.0

## 1. 基线核验

- 唯一源码基线：资料库中的 `VN-Simulator-V20.37.0-Windows-Source-Install.zip`。
- SHA-256：`3a7fe88232c117a123499955a324a7580a84d4d51f2fccb9f89238875b8c195a`。
- ZIP CRC 通过，包内版本标记为 20.37.0。
- V20.38.0 被视为回归分析样本，不作为本轮源代码基线。
- 最早期立绘布局参照 V20.1.0。

## 2. 双模式交互冻结审计

V20.37.0 的双模式调用链：
- 剧情模式：`GameScreen.handleStoryAction` → `dispatchGameAction({ mode: 'story' })` → `processPlayerAction(..., false, ...)`。
- 情爱模式：女性 NPC 目标由右侧面板加入 `interactionTargets`；该选择仅设置目标，不触发行动。只有情爱输入框提交、情爱推荐选项或情爱快捷动作调用 `handleInteractionAction`，随后进入 `dispatchGameAction({ mode: 'erotic' })` → `processPlayerAction(..., true, ...)`。
- AI 生成的正式片段由 `actionHandler` 写入 `isInteractionSegment: isInteraction`。视频只订阅这一已提交片段标记。
- `services/actionHandler.ts`、`services/aiService.ts`、`services/dualModeValidator.ts`、两套模式提示词均与 V20.37.0 字节一致。
- 剧情/情爱输入处理器及 `handleInteractionAction` 保持与 V20.37.0 一致。
- 不修改目标选择语义、两种模式的分发、AI 生成、规则验证、关系计算或剧情推进流程。

## 3. 本轮变更边界

- 立绘：仅 `CharacterScreen` 女性 NPC 分支恢复 V20.1.0 全宽上下立绘框；主角和男性 NPC 保持 V20.37.0 布局。
- 视频：仅在 `isInteractionSegment` 已写入故事历史后启动媒体；不依赖 `isInteracting`（目标选择状态），媒体切换不调用 GameCommand/actionHandler。
- 势力：准入规则由 domain 层统一校验；编辑器提交候选规则，既有组织事务保存；申请服务在事务前与事务内调用 `resolveFactionAdmission`。
- 不提前接入 LCSE，不改变 Game Domain Kernel 的权威边界，不让 AI 直接写入权威数值。

## 4. 双方案对齐

- 《游戏内容完整优化表》：遵守“不推翻已有有效功能、先核对完整流程、所有数值由程序权威规则判定、每次变更做跨系统回归”的原则。本轮只完成用户明确要求的立绘、媒体、势力准入修复，不提前启动 P1/P2 等其他系统重构。
- 《动态世界游戏系统架构设计方案》：继续维持 Presentation / Application / Domain / Infrastructure / AI Integration 的职责分离；媒体为表现层副作用，组织准入属于 Domain 规则；AI 仅生成候选叙事，Game Domain Kernel 保持唯一权威。
- 不把 LCSE 直接塞入普通单次互动，也不改变四种执行通道。

## 5. 验收状态

- 完整 `npm test`：44 个测试组通过。
- TypeScript/TSX 语法转译扫描：161 文件，0 诊断。
- 双模式关键路径与 V20.37.0 比较：未修改。
- 完整 TypeScript 项目类型检查、Vite 生产构建、Windows 真机运行及浏览器存档 E2E：因环境依赖不可用而未认证。
