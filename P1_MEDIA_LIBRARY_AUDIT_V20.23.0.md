# P1 媒体、立绘库与场景文件名视频审计 — V20.23.0

## 基线和保持项

- 源码基线为 Library 中 V20.22.0 ZIP，SHA-256 `6dc15ecc244a93b23c4447b3f6ffa811329ae043e9406c2fb491095f061c6c10`。
- IndexedDB media DB 版本保持 6；Save Schema 25；EP cap 195,312,500。
- 14 个关系/双模式保护文件全部与 V20.22.0 字节一致；`types.ts` 未修改。
- 男女立绘库的 `portrait_assets`、`portraitAssetId`、服务层引用删除保护、NPC 自动分配默认关闭等既有功能均保留。

## 视频规则

| 条件 | 处理 |
|---|---|
| 有稳定 `sceneLocation` | 同一地点保持同一场景锁；地点变化解锁并重新匹配 |
| 无稳定地点 | 按 story segment ID 区分；不使用人物名单作为位置替代品 |
| 视频候选 | 只比较当前段落实际故事文本/地点与上传视频文件名；未来 choices 不参与匹配 |
| 无匹配 | 释放原 Blob URL、关闭播放器、不随机播放；不保留空锁，下一段可重试 |
| 历史视频记录带有旧 `tags` 字段 | 不参与读取/匹配；保留历史数据，避免破坏性迁移 |

实现边界：匹配器只做确定性字符串归一化（扩展名、空格、常见标点和中文子串），不调用 AI，不进行 Tag 匹配，不建立同义词词典，也不按名字相似随意选视频。

## 角色立绘数据边界

- 立绘组是独立资源：gender + upper-body File + full-body File + stable asset ID。
- NPC 保存可选 `portraitAssetId` 引用；角色删除只删除角色主体，不调用立绘库删除 API。
- 立绘库管理服务在删除前检查是否有存活角色引用该 asset ID；被引用时拒绝删除。
- 自动分配男女开关默认 false，仅新建 NPC 可触发，并严格按资源性别过滤。
- 旧 `character_images` CharacterId 绑定路径继续作为未使用立绘库资源的角色兼容路径。

## 测试

- `tests/v222-media-library-matching.test.mjs`：中文文件名、地点锁定、无地点段落锁、无关视频不回退、历史 tags 不影响选择、男女自动分配稳定性。
- `tests/v222-media-library-source-guards.test.mjs`：不存在视频 Tag 编辑/provider 输出，立绘服务与角色删除生命周期隔离。
- `tests/v221-media-transaction.test.mjs`：稳定身份媒体事务、重命名/删除/替换恢复、原子 CRUD。
- Async context scan：141 个 TS/TSX 文件，0 违规。
- TS/TSX syntax transpile：140 个非声明文件，0 诊断。

## 未验收

真实浏览器 IndexedDB、多标签 portrait assignment/delete race、浏览器崩溃/配额耗尽、Vite build、全项目 typecheck、Windows 实机端到端未通过或未执行。当前应用实例内串行队列不等价于跨标签分布式锁。P1 其它世界/角色/关系/职业/经济权威写入依旧需要继续审计。
