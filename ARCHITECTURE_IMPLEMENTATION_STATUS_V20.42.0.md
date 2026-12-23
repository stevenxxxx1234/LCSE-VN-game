# V20.42.0 架构实施状态

- 开局数据：Gemini / OpenAI 兼容 Provider 均调用 `createInitialGamePayload(gameData, ...)`；主角只从本次响应取得。
- 开局重试：仍保留原有最多三次生成重试策略；本轮未改动 AI 请求参数、提示词或响应 schema。
- 情爱回合：TTS 与故事片段处理流程保持原样；状态卡刷新在回合提交后异步执行。
- 状态卡一致性：每个女性 NPC 按稳定 CharacterId 排队；等待回合空闲；旧场景结果丢弃；写入前确认角色仍存在且仍为女性 NPC。
- 角色删除：原有 `purgeCharacterCompletely` 继续清除状态卡、关系、交互目标、历史引用、角色实体及关联资料；新增回归断言防止后台状态卡刷新复活已删除身份。
- 启动一致性：原浏览器 origin `http://localhost:5173` 保持不变；启动器检测端口冲突并启用 Vite `strictPort`，阻止静默加载错误版本。
- 双模式、情爱指令、视频触发、视频匹配、关系规则、全球内容政策及其他游戏系统均未更改。

本轮未进行 Windows 实机 GUI / 真实 AI / TTS 网络端到端测试；自动化测试覆盖 Provider 实际方法体的模拟执行、源代码事务边界和启动器契约。完整限制见 `V20.42.0-BUILD-LIMITATIONS.log`。
