# VN Simulator V20.35.0 发布说明

## 本轮目标

修复人物生成或资料更新时，人物简介仍会出现“狐媚”“眼尾”等双模式禁词的问题，并将规则统一应用到全游戏 AI 生成内容与角色权威写入边界。

## 根因

旧 `worldContentPolicy.ts` 以完整词组为主，字符级禁令和用户新增的“狐”“尾”未完整纳入统一全局扫描。AI 响应为结构化 JSON 时，人物简介、状态卡、世界事件、物品/技能说明、动态字典键等字段可能未经过一个统一的递归输出过滤器。人物 Store 的校验复用了不完整词表，因此并不能兜住所有旁路。

## 实际修复

1. 建立全局策略 `domain/worldContentPolicy.ts`：
   - NFKC 规范化并移除零宽格式字符，避免利用不可见字符拆开禁字。
   - 动物/兽类字符级禁令统一覆盖原双模式字符清单及用户指出的“狐”“尾”。
   - 扫描全部字符串值与动态对象键，不局限于故事段落。
   - 对非人类/不适主题词进行全局拒绝。
   - 对女性角色的简介、性格、动机、喜好、外貌、身高、体型、身份等描述字段，额外执行非人类/物品词及比较词检查。
   - 女性情爱状态卡的所有嵌套字符串字段单独执行女性描述规则；AI 返回、权威事务提交和 Store 写入三处校验，历史状态卡加载时清理不合规句子。
   - 女性描述词规则与全局词规则分开，避免将普通人物或物品描述误伤。
2. Gemini 与 OpenAI 兼容提供方对全部游戏 JSON 响应执行递归校验；遇到词汇违规时最多重新生成三次，仍违规则 fail closed。
3. `aiService` 再次校验每个公开游戏生成方法的返回对象，避免新 Provider/适配器绕过第一层。
4. ActionHandler 在开局、剧情、巡航、世界事件与人物资料正式处理/提交前进行最终检查；违规结果拒绝提交。
5. `useCharacterStore` 与 `ECSManager.addEntity/updateComponent` 都执行权威写入校验。直接绕过 Store 的 ECS 调用也不能写入违规人物资料。
6. ECS 旧档加载时清理历史违规人物描述；禁词姓名拒绝加载。女性状态卡也增加旧档句级清理，非法身份名称的卡片不再水合。构建临时实体与姓名索引完成全部验证前，不替换当前 ECS 状态。
7. 修复本轮测试护栏：V20.34 已批准的 `interactionEngine.ts` 修改保持原批准哈希；本轮新增 `dualModeValidator.ts` 与 `stores/useEroticStatusStore.ts` 两项受控保护文件例外，均有原因与固定哈希。

## 保持不变

- Save schema 仍为 26，无新增持久化字段。
- 不改变人物唯一 ID/重名规则、全维删除/正常死亡语义、关系授权快速赠送。
- 不改变左侧情爱交互仅女性 NPC 可用的原有入口。
- 不改变女性 NPC 专属情爱内衣/丝袜装备槽。
- 不改变关系数值计算、物品所有权及 NPC 世界调度机制。

## 验证

- `test:v235-global-content-policy`：通过。
- `test:v231-faction-profile`：通过（另对本轮一次误报修正进行了复测）。
- `test:v232-character-policy`、`test:v233-item-transfer`、`test:v234-affinity-drift`：通过。
- `test:v216-authoritative`、`test:v216-source-audit`、`test:v216-journal-recovery`、`test:v217-contracts`、`test:v218-identity-track`：通过。
- `package.json` 中 38 个测试阶段（clean:test-build + 37 个 test:* 组）逐项执行，38/38 全部通过，准确命令与输出见 `V20.35.0-Full-Regression-Groups.log`。这表示所有测试阶段分别通过，不虚称单进程 `npm test` 的一次性汇总退出。
- TypeScript/TSX 语法扫描 158 文件，0 诊断；async-context 扫描 159 文件，0 违规。
- 无 Windows 实机 E2E、真实浏览器 IndexedDB、多标签或崩溃/配额恢复认证。

## 交付

Windows 源码安装包：`VN-Simulator-V20.35.0-Windows-Source-Install.zip`。不是独立 EXE。
