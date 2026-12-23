# 动态世界架构实施状态 — V20.36.0

## 两份方案与双模式规则的交叉审阅

本轮重新审阅：
- 《动态世界游戏系统架构设计方案》：Game Domain Kernel 是唯一规则裁判；关系属于权威世界状态；稳定 CharacterId；所有重要状态修改经过可验证命令/事务；AI 只提出候选，不拥有第二份正式关系数值。
- 《游戏内容完整优化表》：关系系统指出 Character.affinities 与 RelationEdge 的双来源风险，要求统一关系权威；所有数值变化由程序规则验证；既有功能优先保留，不为 UI 重复维护数据。
- 《双模式完整规则》：全局非人类/动物/妖魔鬼怪/灵异/克苏鲁/尸体/重口主题禁令与女性专用比喻禁令必须区分作用域；普通物品可存在，但不能作为女性比喻。

## V20.35.0 → V20.36.0

- 基线：本地 V20.35.0 ZIP，SHA-256 `cf05432caafc3059a044c95947de346556b2f814b6a4bbef06521d31009e4f43`。V20.35.0 Library 目录因上传限额未能归档，故使用本地已验证 ZIP，不声称已从 Library 取回。
- 版本：20.36.0。
- Save schema：27（从 26 升级，迁移旧关系重复轨道记录及边元数据）。
- 本轮定位：纠正关系模型的模式分轨语义；修正全局禁词与女性描述禁词的作用域；不宣称 P1-C 物品系统或 P1-D 全部 UI 功能结项。

## 关系模型不变量

1. 一对人物只有一个关系边；方向值仍保留既有 `aToB/bToA` 语义。
2. 每个方向的 `Character.affinities` 兼容投影对每个目标只保留一条记录，不存在 `normal/erotic` 双记录。
3. `RelationEdge` 不再持久化 `aToBTrack/bToATrack`；旧字段仅在迁移入口识别并剥离。
4. 剧情/情爱模式是行动模式，不是人物身份、关系身份或第二套数值。模式只影响本次 delta 公式。
5. 情爱倍率只适用于主角与女性 NPC；NPC↔NPC 或涉及男性目标的候选变化按剧情模式公式处理。
6. 所有模式的最终数值使用同一状态阈值映射；情爱状态卡仍是独立女性 NPC 内容模块，不是关系分轨。
7. 被动漂移更新所有符合既有条件的已存在关系值；不新建陌生关系；主角专属约束不变。
8. 旧档重复记录按旧版最后写入投影值折叠，不平均、不保留轨道，不改变 CharacterId。

## 内容规则作用域

| 内容类别 | 执行规则 |
|---|---|
| 全游戏所有生成字段 | 全局动物/非人类/妖魔鬼怪/灵异/克苏鲁/尸体/血腥/重口禁令 |
| 狐及明确动物相关字符 | 全局字符级禁令 |
| 尾、眼尾等词 | 不全局禁用；女性身体描述专用校验 |
| 花、壶、柳枝等普通物品 | 可在物品/场景中出现；在女性描述中作为比喻时拒绝 |
| 女性人物文字 | 显式比较词、常见物品/自然物比喻句式、女性专用描写词检查；上下文递归传递 |
| 旧档女性资料 | 嵌套字段按女性上下文清理；姓名和身份不做静默替换 |

## 架构职责与实现位置

| 层 | 实现 |
|---|---|
| Domain | `domain/affinityRules.ts` 统一关系记录折叠、状态映射、模式 delta 和适用对象判断 |
| Domain | `domain/affinityDriftRules.ts` 只对共享关系值规划被动漂移 |
| Domain | `domain/relationshipProjection.ts` 构建单关系边并剥离旧 track 元数据 |
| Persistence | `domain/persistentGraphPreflight.ts`、`domain/saveBundlePreflight.ts` 迁移旧边与角色重复记录 |
| ECS | `services/ecsManager.ts` 旧档 hydrate 和实体写入规范化关系记录 |
| Application | `services/interactionEngine.ts` 按同一关系记录应用模式增量；`actionHandler.ts` 传入行动模式和女性 NPC 校验上下文 |
| Store | `stores/useRelationStore.ts` 迁移旧边字段；`useCharacterStore.ts` 写入时规范化兼容投影 |
| UI | `CharacterScreen.tsx` 与 `SocialGraphScreen.tsx` 使用统一关系状态样式；不改变情爱入口可见性 |
| Content policy | `domain/worldContentPolicy.ts` 与 `services/dualModeValidator.ts` 分离全局主题禁令和女性描述上下文禁令 |

## 受控文件审计

历史 14 个保护文件中，本轮受控例外固定为：
- `services/relationshipSync.ts`
- `services/interactionEngine.ts`
- `stores/useRelationStore.ts`
- `services/dualModeValidator.ts`
- `types.ts`
- `stores/useEroticStatusStore.ts`（V20.35 已批准，本轮未再改动）

其余 8 个历史保护文件哈希不变。测试文件内每项例外均有原因和固定 SHA-256，禁止将其变成通用跳过机制。

## 未完成项目与后续顺序

本轮只完成关系模式分轨纠偏和内容规则作用域修正。下一轮恢复既定顺序，优先 P1-C：系统物品栏、系统清理、系统回收、系统物品池、系统造物及 AI 候选结构/数值验证；之后再推进 P1-D 关系标签按钮卡、A/B 身份编辑、多标签管理和关系进度删除/重置分离。P1-A/P1-B 不在本轮重复包装为新成果。

## 验证边界

39 个测试阶段分别通过；单进程 `npm test` 超过 300 秒限制后中断，未取得单次聚合退出成功。159 TS/TSX 文件语法扫描 0 诊断；160 文件 async-context 扫描 0 违规。未完成 Windows 实机和浏览器持久化 E2E。
