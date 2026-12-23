# VN Simulator V20.29.0 发布说明

## 基线

- 基线版本：V20.28.0
- 基线 ZIP：`VN-Simulator-V20.28.0-Windows-Source-Install.zip`
- 基线 SHA-256：`3015e6c43c9e5ff5bfb9e2ab7bc9015c2817ca04549524dadf8af8ee4a531b28`
- 两份设计蓝图：`动态世界游戏系统架构设计方案.docx`、`游戏内容完整优化表.docx`
- 版本：20.29.0；存档 Schema 25 / SaveBundle format 2 保持不变。

## 完成内容

本轮按既定次序继续 P1-A，针对 V20.28 审计中明确列出的关系、任务日志与世界事件存档缺口增加深层规范化校验。

### 关系边表

- 校验 `a`、`b`、`id` 与持久化对象键之间的一致性，并规范化反向旧式端点顺序。
- 反向规范化时交换 `aToB` 与 `bToA`，保持方向含义，不将两个方向的好感值混淆。
- 校验双向好感必须是有限数且处于 [-100, 100]；`tags`、`sources` 必须是有界非空字符串数组，重复标签/来源会稳定去重。
- 旧数据可缺少 id、好感、met、来源等可安全默认字段；不一致键、重复边、无效字段和含 `::` 保留分隔符的端点均失败关闭。

### 目标与传闻日志

- 支持旧版 string 描述行与缺失 ID 的 Goal/Rumor；迁移 ID 基于类型、行序和内容确定性生成。
- 拒绝重复 ID、空描述、超长描述和跨目标/传闻 ID 冲突。
- `trackedGoalId` 必须解析到一个唯一目标；历史记录若指向唯一目标描述，会迁移为对应 GoalId。指向不存在或多个同名目标则拒绝。

### 世界事件

- 缺失 ID 时复用 `useWorldStore` 当前的 `legacyEventId` 规则，确保旧 UI 删除/确认投影兼容。
- 校验非负安全整数 turn、非空有界描述、status 枚举和事件 ID 唯一性。

### 回退与导入安全

- 主 SaveBundle 规范化、undo snapshot 导入预检和运行时 `applySnapshot` 使用同一共享规范化器。
- 回退恢复在任何 ECS/Store 写入前完成三类 graph 校验；快照失败时不执行部分恢复。
- 保留 V20.28 角色身份、NPC 背包 owner、跨容器物品唯一性预检和 V20.27 世界图谱身份合并。

## 本轮回归

- 新增 `test:v229-p1a-social-world-preflight`，覆盖关系端点/方向/数值/重复项、目标/传闻 ID 迁移和引用完整性、世界事件旧 ID/status/turn 以及 undo snapshot 同规则校验。
- 完整 `npm test`：31 组通过。
- TypeScript/TSX 语法扫描：152 个非声明文件，0 diagnostics。
- 异步上下文扫描：153 个文件，0 violations。
- 14 个关系与双模式保护文件相对 V20.28.0 保持字节级不变。

## 未完成的验证

- `npm run typecheck`：当前容器缺少 `vite/client` 类型定义，TS2688 阻断。
- `npm run build`：当前容器缺少 Vite 可执行文件，`vite: not found`。
- 未执行真实浏览器 IndexedDB 往返、导入失败事务注入、多标签并发、崩溃/配额恢复和 Windows 实机 E2E。
- P1-A 仍部分完成；本轮不代表媒体 Store、成人状态卡及所有旧 Store 迁移均已结项。

安装包是 Windows 源码安装包，不是独立 EXE。
