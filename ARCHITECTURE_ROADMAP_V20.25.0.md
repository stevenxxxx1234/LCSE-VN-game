# V20.25.0 架构实施路线图

## 架构边界

- Game Domain Kernel：唯一权威规则、ID、命令、事务、数值、世界状态和最终裁决。
- AI Semantic Engine：理解语义、生成候选角色/地点/事件/行动；不得直接写 Store、判定伤害或改变资金。
- LCSE Middleware：结构、权限、规则协议和执行前后校验；不替代 Game Domain 的数值裁决。
- Presentation：React/组件/Store 投影；交互仅发送命令或请求，不保存第二份权威规则。
- Persistence：IndexedDB、事件日志、快照、迁移和恢复。

## V20.25 当前进展

1. P1-A 组织身份基础保留。
2. P1-B 新增 WorldGraph legacy ID 规范化，所有国家/城市/势力写入从 `useWorldStore._internal_setCountries` 进入同一检查器后再提交。
3. P1-B 建立文件级权威写入路径注册表；Character Store 低层同步命令仍需进一步限制调用点和统一服务封装。
4. 战斗 UI 已纠正为基础物理攻击；Ability 驱动通道推导基础已建立，但完整 P4 未完成。
5. 空间地图仍未实现；只存在 Country/City/Faction 名录，本轮提供跨背景地图领域设计，P3 开始实现。

## 下一轮强制工作

- 审计 `useCharacterStore` 所有 `_internal_*` 调用点，禁止 UI/AI Provider 直接调用低层同步写入。
- 用 CharacterId 替代正式服务中姓名优先查找；重名只允许作为明确唯一匹配的兼容方式。
- 对 GameClock 的 `_advanceTime`、`_setLastNpcUpdate` 建立私有写入约束和全量调用点测试。
- 对 NPC 日程、事件、关系与 Character mutation 的父事务边界逐个做失败注入测试。
- 进入 P1-C 时先做物品/资金/资产/合同跨 Store 写入矩阵，不并行抢做 P3/P4。

## 稳定约束

- `types.ts` 及 14 个关系/双模式保护文件不因功能迭代而被随意改写；优先在 domain extension 模块添加兼容模型。
- Save Schema 25、IndexedDB media schema 6、EP cap 195,312,500 本版不变。
- P1 顺序完成前不发布 P3/P4 的半成品 UI。
