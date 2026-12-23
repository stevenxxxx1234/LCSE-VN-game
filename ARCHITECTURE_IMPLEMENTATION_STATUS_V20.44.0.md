# V20.44.0 架构实施状态

## 已完成

1. 世界时间推进命令参数：通过专用纯函数省略不存在的可选事件字段，严格 JSON 命令契约不变。
2. 视频媒体：UI click 事件独立启动本地上传视频；AI/game dispatch 不再触碰视频启动；段落绑定具备幂等性，关闭播放器不会重开。
3. 情爱文本/TTS/状态卡：主回合先提交；TTS 作为提交后的媒体投影按段落 ID 更新；状态卡刷新仍为提交后派生更新。
4. 情爱推荐：Provider 明确要求三个场景化建议，UI 显示在情爱输入栏上方。
5. 双模式锁：情爱目标存在时锁定右侧剧情输入、快捷选项、剧情目标面板及切换入口；在场角色列表仍可选取其他女性 NPC。
6. 布局：左右浮动面板宽度、高度和位置收敛，隐藏装饰滚动条，缩小剧情目标面板；因果清除按钮下移。

## 关键事务时序

`UI erotic click → beginSceneVideoForAction(local media only) → handleInteractionAction → dispatchGameAction(validate/freeze targets) → processPlayerAction(AI narrative) → advanceTimeAndWorld(JSON-safe authoritative writes) → commitTurnTransaction → TTS(audio projection) → status-card refresh`

视频会话不等待 AI，也不订阅 AI 文本、TTS 或状态卡完成事件。提交后的场景 effect 只绑定既有会话，不得再次选择视频。

## V20.43 → V20.44 变更边界

- 修改：`services/actionHandler.ts`、`stores/useInteractionStore.ts`、`components/GameScreen.tsx`、`components/EroticShortcutPanel.tsx`、`components/StoryInteractionPanel.tsx`、`components/CharacterScreen.tsx`、两个 Provider 的选项指令、`index.css`、版本/启动器文件及测试。
- 新增：`domain/worldAdvanceCommandParameters.ts`、`tests/v244-regression.test.mjs`。
- 未修改：关系/双模式验证器、剧情/情爱规则正文、世界内容策略、视频匹配算法、人物清除服务、状态卡 store、立绘素材库服务。
- Schema 版本保持 28；没有数据迁移。

## 验收限制

源码语法扫描及所有测试任务通过。当前环境缺少 `vite` 和 `vite/client` 依赖，无法在本容器完成 typecheck/build；真实 Windows、浏览器 IndexedDB、AI 与 TTS 服务仍需在用户环境进行最终端到端验收。
