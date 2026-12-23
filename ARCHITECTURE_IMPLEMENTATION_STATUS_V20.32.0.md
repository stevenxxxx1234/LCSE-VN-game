# 动态世界架构实施状态 — V20.32.0

## 方案对照

已复核 Library 两份长期设计文件：
- 《动态世界游戏系统架构设计方案.docx》
- 《游戏内容完整优化表.docx》

遵循单一 Game Domain 权威状态、稳定 CharacterId、AI 语义候选与领域规则执行分离、写入前验证、事务/恢复边界、确定性数值与社会关系投影。AI 不得自行切换玩家管理政策，也不得通过关系数值提案绕过角色边界。

## V20.31.0 -> V20.32.0

- V20.31.0 SHA-256：`2a10b09cf7389965df3957fa267982bb9fa37509bc9d8622e21da0bf05052dec`
- 版本/包 version：20.32.0
- Save schema：25 → 26（加法式字段迁移；旧字段仍可读，`formatVersion` 容器格式未变）。
- 29 个变更路径：6 新增、23 修改、0 删除。
- 14 个 V20.31.0 保护文件哈希全部匹配。

## 架构边界落实

| 架构概念 | 当前落实 | 尚缺 |
|---|---|---|
| Character identity | 全名规范化唯一、stable ID、ECS 索引和删除释放 | 更多现实数据写入的身份 ID 统一 |
| Character registry | 存活角色查询、过滤、准确面板导航 | 大型列表虚拟化与性能测量 |
| Player policy | no-death/exclusive 由受控 service 命令修改，store 作硬校验 | 场景级 NPC 行为完全执行约束 |
| Social graph | relationship/affinity projection enforcement、相识过滤 | 关系标签 UI、多人关系场景、同居服务 |
| Persistence | save/undo semantic preflight | 浏览器 IndexedDB / 多标签 / 崩溃配额 E2E |
| Purge | stable ID 清理、关系/组织/记忆/经济/战斗引用、媒体 journal | 后续新增引用字段需同步纳入审计 |
| AI boundary | 过滤关系提案、保护策略 prompt、写入校验 | 完整统一 ActionProposal 与 NPC schedule 执行闭环 |

## 本轮测试

- `npm test`：33 组通过。
- TS/TSX parser：157 文件，0 语法诊断。
- async-context scan：157 文件，0 违规。
- Protected source audit：14/14 字节级一致。

## 环境限制

- `npm run typecheck` 在容器缺少 `vite/client` 类型定义时停止（TS2688）。
- `npm run build` 在容器缺少 `vite` 可执行文件时停止（`vite: not found`）。
- 未进行真实 Windows 浏览器启动和 IndexedDB、多标签/崩溃恢复 E2E。不能据此宣称实机完全运行认证。

下一步按阶段顺序优先继续 P1-A/P1-B，不跳到 P3/P2。
