# P1-B CharacterId 与 GameClock 权威写入审计 — V20.26.0

## 审计范围

本轮只处理角色身份写入口和游戏时钟内部写入口，不提前处理 P1-C 至 P1-F。

## 角色写入路径

| 入口 | 本轮保证 | 当前剩余风险 |
|---|---|---|
| `_internal_setProtagonist` | 必须有活动父事务；主角 ID 由本地 ECS 生成，不采纳 AI 生成 JSON 的 ID | 仍需要把调用来源逐项登记到唯一创建服务 |
| `_internal_addOrUpdateCharacter` | 必须有活动父事务；按 CharacterId 找既有人物；无 ID 的同名写入不能覆盖旧人物 | 部分调用仍用姓名作为新建显示字段；全项目命令入口统一化仍未完成 |
| `_internal_updateCharacter` | 必须有活动父事务；GameCommand 校验 world/entity version；姓名/ID 字段不能通过普通 patch 修改 | 旧兼容调用仍可能传姓名；需要继续减少调用点并给每条路径标记 parent owner |
| `_internal_removeCharacter` | 必须有活动父事务；通过 GameCommand 执行 | 生命周期跨领域完整清理仍必须只从 purge 服务进入 |
| `_internal_renameCharacter` | 必须有活动父事务；走 rename command，稳定 ID 不变 | 部分界面/适配器仍从 oldName 开始，后续需要迁移到 CharacterId-first |
| `_internal_clearAllCharacters` | 必须有活动父事务 | 只允许 world.initialize/restart 等明确流程调用，尚需命令来源级权限约束 |
| `_internal_setCharacterImage` | 必须有活动父事务 | 媒体 journal 与角色状态跨库恢复仍需真实浏览器故障注入 |
| `updateCharacterByIdAuthoritatively` | 独立编辑创建父事务；CharacterId 精确寻址；expectedEntityVersion 过期拒绝 | 全部旧调用适配尚未迁移完毕 |
| `updateCharacterInfo` | CharacterId 优先；姓名兼容只允许唯一匹配；AI 生成期间复核 identity/entityVersion | 仍应为其他 AI/脚本角色更新入口补稳定 ID-first API |

低层 Store 写方法的 process-local `authoritativeWriteContext` 只证明当前存在一个已持久化的父快照，并不等同于完整的调用方能力隔离；因此仍需静态调用来源审计、UI 禁用和真实并发测试。不能把此标记单独当成 P1-B 全部结项证明。

## GameClock 路径

| 写入口 | 本轮处理 | 验收规则 |
|---|---|---|
| `_advanceTime` | 只能在活动父事务内调用；统一 `advanceGameClock` | 全项目仅 `advanceTimeAndWorldCore` 一个正式调用点 |
| `_initializeGameClock` | 只能在活动父事务内调用；起始年份必须是安全整数范围 | 仅新世界初始化/重启入口调用；重置必须与其余世界初始化共用父事务 |
| `_setLastNpcUpdate` | 只能在活动父事务内；由 `advanceNpcUpdateCursor` 纯规则验证 | cursor 不得倒退，且不得超过 canonical gameTime |
| `_setStoryHistory` | 不再附带重置 world time/startYear/NPC cursor | 清理剧情文本不能改变客观世界时间 |
| `_loadGame` UI 阶段纠正 | 不再在 history empty 时清零权威时间 | UI 恢复不可以覆盖已持久化的 canonical clock |

## 事务生命周期

- `beginTurnTransaction` 先 capture snapshot，再持久化回退点；只有 persistence 成功后才暴露低层写上下文。
- 快照准备失败会清除 process-local write context 和 event transaction ID。
- commit 前 drain domain Store storage writes 与 event journal；失败由父事务执行 rollback。
- rollback 保留 restoring snapshot 直到恢复与 journal 结算均成功；失败 fail-closed。

## 月度 NPC 时间游标

每满 30×24 小时检查一次关注 NPC 更新。即使没有关注 NPC，也将 lastNpcUpdateInHours 前推至当前 canonical gameTime，避免每次后续时间推进都重跑同一轮空检查。若 AI 资料生成失败，父事务的世界推进仍按原规则保留错误记录但不应用过期资料；所有真正的资料更新都再经过 CharacterId/entityVersion 校验。

## 当前状态

P1-B CharacterId/Clock 子域显著加固，整体 P1-B 仍标记为部分完成。世界地点/归属的所有写路径、NPC schedule 和 action proposal 的完整事务来源、旧兼容写入口收口、浏览器跨标签并发仍未全部验收。
