# P1 媒体、立绘库与场景视频审计 — V20.22.0

## 1. 基线

- 唯一源码基线：V20.21.0 Windows Source Install。
- IndexedDB 媒体 DB：v5 → v6；新增 `portrait_assets`，保留既有 `videos`、`audios`、`images`、`character_images`、`character_image_journal`。
- Save Schema：25，不变。EP cap：195,312,500，不变。
- 关系/双模式 14 个保护文件与 V20.21.0 字节级一致，`types.ts` 字节级不变。

## 2. 立绘数据边界

| 数据域 | 保存内容 | 生命周期 |
|---|---|---|
| `portrait_assets` | 资源 ID、性别分类、组名、上半身 File、全身 File、时间戳 | 作者管理；不随角色创建/删除而变化 |
| `Character.portraitAssetId` | 可选资源组 ID | 随角色主体保存和清除 |
| `character_images` | V20.21 遗留的按 CharacterId 绑定媒体 | 仅对无 `portraitAssetId` 的旧角色兼容 |
| Blob URL | 浏览器临时展示 URL | 运行时生成，替换/加载后清理，不持久化 |

关键规则：
1. 上传一组立绘必须同时提供上半身和全身图片；服务校验 MIME、非空和单张不超过 25 MB。
2. 角色引用资源 ID，不把资源文件复制进角色状态；多名 NPC 可复用同一组资源。
3. 删除角色仍由既有全维度永久删除服务执行；该服务不调用 `deletePortraitAsset`，因此不会触碰共享库素材。
4. 立绘库服务层检查资源是否仍被角色引用；被引用时拒绝删除。作者须先给相关角色更换或解除立绘。
5. 自动分配的男女设置默认 `false`；只对真正新建的 NPC 执行，按 CharacterId 做稳定确定性选择；不覆盖现存引用，不给主角自动分配，不匹配性别或无候选时不分配。
6. 自动分配/手动分配/删除通过当前应用实例内的串行队列，赋值前再次检查目标资源；此队列不是跨标签分布式锁，跨标签竞争仍需要真实浏览器验收。
7. 启动/刷新加载共享立绘时一次读取资源库，再按 ID 映射，避免每个角色各开启一个 IndexedDB 读取事务。

## 3. 视频场景匹配边界

- 视频 `tags` 为可选字段，旧视频记录按空标签读取，上传后可编辑标签。
- 故事段落允许 `sceneLocation` 与 `sceneTags`；提示/输出结构把字段定位为视觉元数据，不允许影响角色、经济或战斗权威状态。
- 场景键由地点、参与角色和稳定显式标签构成；缺少场景语义事实时使用段落 ID。
- 评分优先考虑精确标签，其次同义词/场景别名，文件名只作弱提示；同分按 ID 稳定排序。
- 没有足够匹配证据时关闭当前视频，不随机拿一个不相关视频填充。
- 场景切换、素材库变更、关闭视觉同步时释放旧 Blob URL；预览组件卸载释放临时 URL。

## 4. 回归覆盖

- `tests/v222-media-library-matching.test.mjs`：Tag/别名、无匹配回退、场景锁定键、男女候选隔离、确定性选择。
- `tests/v222-media-library-source-guards.test.mjs`：DB 仓库、服务层引用检查、角色删除不触碰库、默认开关、UI 管理操作、Tag 编辑和场景联动。
- `tests/v221-media-transaction.test.mjs`：DB v6 增仓不破坏 v5 journal、媒体事务等待 transaction complete、恢复机制。

## 5. 未覆盖范围

本轮没有真实浏览器 IndexedDB / 多标签并发 / 浏览器崩溃恢复 / 配额耗尽 / Windows 实机验收。应用内队列只保证当前 JS 应用实例的串行化，不宣称跨标签原子锁。完整 P1 的其它权威写入口仍在排查，本审计只确认媒体/立绘子域。
