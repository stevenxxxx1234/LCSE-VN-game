# VN Simulator V20.41.0 — 回合回退与开局初始化修复

**代码基线：** V20.40.0  
**升级范围：** 仅修复情爱回合提交隔离与新游戏开局初始化。  
**存档 Schema：** 28（未变更）

## 1. 早期版本对照与根因

### 1.1 情爱文本/语音完成后回退

V20.1.0 的情爱状态卡更新是剧情回合之外的后台工作；情爱文本和语音生成后，状态卡刷新不会成为主回合提交的前置条件。

V20.34.0 之后，`processNarrativeAction()` 改为等待 `_refreshEroticStatusFromStory()`。该函数会再次调用 AI 更新女性 NPC 状态卡，并通过 `writeEroticStatusCardAuthoritatively()` 写入。由于主剧情回合事务仍处于 active 状态，该权威写入会加入主回合事务。状态卡 AI 请求及写入因此延长主回合；若状态卡权威写入失败，异常会传回 `processPlayerAction()`，触发整个主回合 `rollbackTurnTransaction()`，把已加入历史的情爱段落和语音一起恢复到上一个快照。

这与“语音已生成并可播放，等待一段时间后场景回退”的表现吻合。问题不是状态卡 UI 本身，而是状态卡 AI 刷新被错误地放进了情爱主回合事务。

**修复：**
- 主情爱回合先完成原有剧情、语音、关系同步、时间推进和事务提交。
- 仅在主回合成功提交且 loading 解除后，才调度女性 NPC 状态卡后台刷新。
- 状态卡刷新按稳定 CharacterId 串行排队；AI 请求期间若出现更新的情爱场景，旧响应将被丢弃。
- 等待游戏回合空闲后才写入派生状态卡 Store，避免与下一回合快照竞争。
- 状态卡生成/写入异常只记录日志，不再向已提交的情爱回合传播，也不会回滚剧情或语音。
- 保留状态卡女性角色范围、内容校验、统计字段、AI 生成和本地回退能力。

### 1.2 新游戏确认后 `protagonist is not defined`

V20.34.0 起，Gemini 与 OpenAI 兼容 Provider 的 `generateInitialGameData()` 返回语句开始读取 `protagonist.preventDeath`、`protagonist.protagonistExclusive`、`protagonist.lifeSupportHistory` 和 `protagonist.lifespanBonusDays`。但这两个初始生成方法都没有 `protagonist` 参数；新游戏阶段也不存在可继承的旧主角对象。

因此模型即使成功生成 `gameData.protagonist`，Provider 在返回前仍会抛出 `ReferenceError`。开局重试逻辑将这个本地作用域错误误判为 AI 生成失败，重复请求三次也无法修复。

**修复：**
- 新增 `domain/initialGamePayload.ts`，统一校验初始 `storySegment` 与 `protagonist` 并从本次 `gameData` 提取返回值。
- OpenAI 兼容 Provider 与 Gemini Provider 都调用同一个适配器，不再访问不存在的外部 `protagonist` 变量。
- 继续剔除 AI 返回中的 `isFollowed` 投影字段；Gemini 的 `groundingChunks` 保留。
- 不改变开局世界模板、玩家确认流程、角色属性计算或内容规则。
- 两个 Provider 的 `generateNextGameData()` 续写方法逐字节恢复为 V20.40.0 内容，保留既有角色保护字段继承逻辑。

## 2. 双模式及内容规则保护

以下文件与 V20.40.0 字节级一致：
- `services/dualModeValidator.ts`
- `prompts/storyInteractionRules.ts`
- `prompts/eroticInteractionRules.ts`
- `domain/worldContentPolicy.ts`
- `components/GameScreen.tsx`
- `components/EroticShortcutPanel.tsx`
- `components/StoryInteractionPanel.tsx`
- `stores/useInteractionStore.ts`
- `domain/sceneVideoMatcher.ts`

因此 V20.34–V20.36 的全局内容政策与双模式规则没有被放宽、删除或重写。`protagonist is not defined` 是 Provider 初始方法的 JavaScript 作用域错误，不是内容词汇规则拒绝。

视频播放触发时序、检索算法、两次相近检索上限、全库随机回退、连续播放、切换和结束按钮均未修改。

## 3. 变更文件

- `services/actionHandler.ts`：将女性 NPC 状态卡刷新移出主剧情回合事务，增加稳定身份串行队列、场景版本防陈旧写入和空闲快照保护。
- `services/openAICompatibleProvider.ts`：初始主角返回改用共享适配器。
- `services/geminiProvider.ts`：初始主角返回改用共享适配器，保留 grounding。
- `domain/initialGamePayload.ts`：新增初始游戏响应适配器。
- `tests/v220-p1-write-boundary.test.mjs`：更新状态卡后台投影与主事务隔离断言；手动状态卡编辑仍保持权威事务。
- `tests/v241-regression.test.mjs`：新增开局 payload、状态卡提交隔离、TTS 顺序及双模式/视频保护测试。
- `package.json`、`domain/version.ts`、`VERSION`：版本号升级至 20.41.0。

## 4. 验收结论

- 46 个聚合测试子任务分批运行通过；完整 `npm test` 单次运行超过当前执行环境 300 秒上限，因此后续子任务另行分批执行并通过。
- V20.41.0 专项测试通过：初始 payload 适配、两个 Provider 的未定义变量保护、状态卡提交后刷新、场景过期响应丢弃、TTS 顺序、双模式/视频受保护文件哈希。
- TypeScript/TSX 语法扫描：162 个文件，0 项语法诊断。
- 清洁解压验收：ZIP CRC 有效，540 个源码文件成功解压；在干净解压目录中运行回合快照、权威写入边界、双模式保护、视频触发及 V20.41 专项测试均通过。

## 5. 环境限制

当前构建环境没有项目依赖目录，`npm install` 在执行时间限制内未完成，未生成伪造的 lockfile。`npm run typecheck` 因缺少 `vite/client` 类型而停止；`npm run build` 因缺少 Vite 可执行文件而停止。故本版完成了源代码与测试验收，但**没有宣称已经完成 Windows 实机启动、真实 AI Provider 开局、浏览器 IndexedDB 与实际语音播放的端到端验收**。

这是 Windows 源码安装包，不是独立 EXE。Windows 安装时需在 `src` 目录运行 `npm install`，再使用 `start.bat` 或 `start-game.bat` 启动。
