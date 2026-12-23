# P1-B 世界图谱增量写入审计 — V20.27.0

## 依据

- 《动态世界游戏系统架构设计方案》4.4：`worldId/entityId/characterId/itemInstanceId/factionId/...` 应使用稳定 ID，名称只是显示属性。
- 同方案 4.5、11.3、11.4：正式写入使用可验证命令，事务失败回滚，重复命令不得重复执行。
- 《游戏内容完整优化表》2.2–2.4、3.2–3.5：世界/人物变更必须与剧情、数值和存档保持一致，不能由 AI 自由补丁直接覆盖权威状态。
- V20.26.0 基线：`useWorldStore._internal_applyWorldUpdate` 先按 `country.name` 过滤候选；随后 `_internal_setCountries` 才做稳定 ID 规范化。

## 发现的问题

旧逻辑把名称当去重键：已有“天元国”时，新生成的另一个“天元国”会被直接丢弃，即使它带有不同的 CountryId 和不同地域数据。这与 `normalizeWorldGraphIds` 已允许同名实体、并要求稳定 ID 唯一的约束矛盾。旧逻辑也没有在“按名字过滤”和“规范化提交”之间建立明确的同一重放/ID 冲突策略。

## V20.27 修复

`domain/worldGraphRules.ts` 新增 `mergeWorldGraphAdditions`：

- 先规范化现有图谱和候选结构；缺省旧式 `cities`/`factions` 仍映射为空数组。
- 对明确 CountryId：比较前将单个候选映射为规范结构，使缺少子项 ID、旧式缺省字段与已保存形式一致；ID 相同且结构相同视为幂等重放；ID 相同但结构不同则整批拒绝。最终城市/势力 ID 仍在整张图合并后统一分配，避免逐行分配造成跨国家 ID 碰撞。
- 对缺失 CountryId 的旧式候选：使用规范化结构指纹识别完全相同的重放；结构不同的同名候选保留并分配稳定迁移 ID。
- 对候选合并后的完整图谱只执行一次 ID 规范化，任何 Country/City/Faction ID 冲突都在写入前拒绝。
- 返回合并后的全量图谱和新 CountryId 清单。无增量时不进行 Store 写入。

`stores/useWorldStore.ts` 的 `_internal_applyWorldUpdate` 已改为调用这一纯规则入口，然后继续调用原有 `_internal_setCountries`。后者仍会执行 `world.countries.set` GameCommand、快照事务、事件记录和内容策略处理；没有引入直接 `setState` 旁路。

## 回归覆盖

`tests/v227-world-graph-merge.test.mjs` 覆盖：

1. 同名但 CountryId 不同的国家可以并存。
2. 同一 ID、同一内容的候选重复提交不增加实体。
3. 同一 ID、不同内容拒绝，不覆盖现有数据。
4. 批次内重复 CityId/FactionId 冲突整批拒绝。
5. 缺少 ID 的旧格式候选在持久化迁移 ID 后仍可识别完全相同重放。
6. 同名但结构不同的旧格式候选不因名称相同而丢失。
7. 缺少旧式子数组时维持空数组兼容。
8. 明确 CountryId 候选缺少城市/势力 ID 时，首次持久化后仍能被原始输入幂等重放；省略旧式人口等默认字段也不会产生假冲突。
9. 源代码守卫确保 Store 入口调用 merge helper 并仍经权威 setter 提交。

## 剩余未结项

此修复只关闭动态世界国家图谱增量入口中的名称去重缺陷，不等于 P1-B 世界/角色整体完成。以下仍需后续按顺序处理：

- Character.location 从名称型引用迁移到 CountryId/CityId 稳定引用，并审计所有消费端。
- 全量角色创建、编辑、AI 刷新、改名、删除调用点的父事务来源/commandId/expectedEntityVersion 登记。
- WorldGraph 的创建、移动、归属变更和 NPC scheduler projection 统一正式领域命令。
- 真实浏览器 IndexedDB、多标签并发及崩溃恢复验证。

## 风险说明

缺少根 CountryId 且结构完全相同的候选无法证明其意图是“新建一个完全相同的独立国家”还是“重复回放”。本版采用 fail-safe 的幂等解释；要创建内容完全相同的两个实体，必须由候选提供不同 CountryId。自动生成的 `legacy-country/city/faction` ID 只用于旧档身份迁移，不应替代正式创建时分配的稳定 ID。
