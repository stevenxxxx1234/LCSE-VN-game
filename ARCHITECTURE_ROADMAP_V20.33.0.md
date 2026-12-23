# 动态世界游戏系统架构路线图 — V20.33.0

继续采用模块化单体 + Game Domain Kernel + AI Semantic Adapter + 事务持久化的长期架构。AI 不能直接修改物品所有权或关系数值；快速赠送是确定性领域操作，由程序验证双方关系和物品所有权。

## 已落实的增量

- 物品转交复用唯一物品实例与权威事务边界。
- 关系授权以关系图相识状态和双方情感链接共同判定。
- 物品价值到好感度的转换是确定性、限幅、可测试的纯函数。
- 提交前重新校验当前状态，防止 stale UI request。

## 未来结构

- `domain/inventory`：ItemDefinition、ItemInstance、Ownership、Container、TransferPolicy。
- `domain/relationships`：关系边、方向好感、标签、角色 A/B 语义、相识进度。
- `domain/household`：独立 household membership，只能由同居邀请命令创建。
- `domain/system-inventory`：系统物品池、回收、清理、造物候选验证。
- `application/commands`：所有转交、回收、清理、造物、同居邀请均通过命令事务。

后续新增系统物品池时，必须把它纳入全局 itemInstanceId 唯一性、存档导入预检、undo 快照和删除审计；不能只增加一个前端列表。
