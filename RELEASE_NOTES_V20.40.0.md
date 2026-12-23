# VN Simulator V20.40.0 — 情爱视频触发时序修复

**基线：** V20.39.0（SHA-256：`53d3cadc61c8d88d5a269467fd6e6f3800aba89a4c64752cecaaafb49ac83078`）  
**本轮唯一范围：** 修复情爱交互提交后，视频必须在 AI 开始处理前同步启动的问题。  
**未修改：** 剧情/情爱两种行动规则、AI 提示词、关系规则、双模式校验、存档 Schema。

## 1. 版本对比结论

本轮读取并对比了 V20.1.0、V20.10.0、V20.37.0、V20.38.0 与 V20.39.0 的实际源码：

- V20.1.0 与 V20.10.0：`useInteractionStore.handleInteractionAction` 在目标检查通过后、调用 `processPlayerAction(..., true, ...)` 前，直接执行 `playMatchingVideo(prompt)`。因此视频在 AI 调度开始前启动。
- V20.37.0：视频触发已经迁移到 `GameScreen` 对最新 `StorySegment` 的监听，等待情爱段落 ID 出现后才启动。
- V20.38.0 / V20.39.0：仍依赖情爱段落提交后的媒体同步；V20.39.0 的 `dispatchGameAction` 没有恢复早期的预启动时序。

本轮以 V20.39.0 为基线，不回退到早期版本，也不覆盖 V20.39.0 其他系统改动。

## 2. 修复内容

1. `dispatchGameAction` 先完成行动请求验证；只有 `mode === 'erotic'` 且 `generateText === true` 时，才在进入 `processPlayerAction` 前启动视频。
2. 右侧选择/取消情爱目标不经过该提交边界，不会播放视频，也不会触发 AI。
3. 视频预启动使用现有 `selectVideoForSceneAttempt`，不改当前检索算法：前两次按中文汉字重合检索（至少两个汉字，不计数字/拉丁字符），无匹配时全库随机；第三次及以后全库随机。
4. 同一有地点标记的场景沿用同一播放计数和已播放集合；无地点标记时以本次行动 ID 隔离场景。
5. AI 返回并提交情爱段落后，只把最终场景文本/地点/段落 ID 绑定到已启动的播放会话，不再选第二次视频，避免提交文本时更换视频。
6. 媒体未完成加载时保留待启动会话；段落绑定时若视频已可用，则补播首段。
7. 情爱行动失败并回滚时关闭预启动视频；新提交的剧情段落仍会结束情爱视频会话。
8. 切换、结束、视频结束后的连续播放仍沿用现有媒体状态与选择器，没有改动其剧情行动路径。

## 3. 双模式保护

以下流程保持原样：
- 剧情输入与剧情快捷操作继续走 `mode: 'story'`。
- 情爱输入、情爱推荐选项、情爱快捷动作继续走 `handleInteractionAction` → `dispatchGameAction({ mode: 'erotic' })`。
- `processPlayerAction`、`processNarrativeAction`、`aiService`、`dualModeValidator`、剧情/情爱提示词未修改。
- 只在已验证的情爱生成请求入口附加媒体表现层副作用；不改 AI 请求参数、目标冻结、事务和剧情提交逻辑。

## 4. 重点回归检查

- 新增 V20.40.0 视频触发时序测试：校验验证顺序、情爱模式限定、AI 调度前启动、已启动会话绑定、无重复选片、失败清理。
- 既有视频检索/两次相近检索上限/全库随机/切换规则测试通过。
- 既有 V20.37 双模式路径保护测试通过。
- 161 个 TS/TSX 文件语法扫描，0 项语法诊断。

## 5. 验证边界

本环境没有项目依赖目录：`npm run typecheck` 因缺少 `vite/client` 类型阻塞，`npm run build` 因缺少 `vite` 可执行文件阻塞。未进行 Windows 实机浏览器视频自动播放、IndexedDB 媒体库和 AI Provider 的端到端验收。此 ZIP 是 Windows 源码安装包，不是独立 EXE。
