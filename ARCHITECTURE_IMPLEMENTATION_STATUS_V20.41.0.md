# V20.41.0 架构实施状态

本轮仅修复两个明确回归，不改变长期架构路线。

## 双模式与应用层边界

剧情/情爱仍由原有 `processPlayerAction` 和 `processNarrativeAction` 分流。情爱视频与语音流程不改。女性 NPC 状态卡属于情爱模式派生投影，不再作为玩家剧情回合的事务提交前置条件；它在主回合提交后异步生成，经过女性内容校验后写入独立 Store。

## AI 初始响应边界

初始世界没有既存主角可继承。Provider 只能从本次 AI 响应的 `gameData.protagonist` 构建初始人物；继续行动接口仍保留其现有 `protagonist` 输入参数与既有字段继承行为。

## 规则与数据边界

双模式规则、全局世界内容政策、女性内容校验、GameCommand、回合快照、存档 Schema 28 均未修改。状态卡后台写入不会修改 Character 核心属性，也不会创建额外玩家回合/撤销步骤。

## 未完成的生产验收

仍需在具备依赖与 Windows 浏览器环境中执行 `npm install`、`npm run typecheck`、`npm run build`、启动测试、真实 Provider 开局、情爱文本/语音及 IndexedDB 持久化端到端测试。当前容器不具备这些条件。
