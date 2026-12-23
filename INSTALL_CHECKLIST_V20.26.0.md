# V20.26.0 Windows 安装与验收清单

## 安装
- [ ] 解压 `VN-Simulator-V20.26.0-Windows-Source-Install.zip`。
- [ ] 进入 `src` 文件夹。
- [ ] 安装 Node.js 18+。
- [ ] 首次安装确保 npm registry 可访问。
- [ ] 双击 `安装并启动.bat`。
- [ ] 浏览器打开 `http://localhost:5173`。

## 本轮重点验收
- [ ] 使用 V20.25/更早存档启动，检查主角与 NPC 的稳定 CharacterId。
- [ ] 旧 NPC 个人背包若使用姓名作为 owner key，应迁移到唯一 CharacterId。
- [ ] 同名角色、未知 owner、孤儿 CharacterId、重复 owner key 必须阻止迁移，不得合并/丢失容器。
- [ ] 主角物品仍在主角全局背包，不能出现于 NPC 个人背包表。
- [ ] 主背包、NPC 背包与全体装备 ItemInstance ID 不得重复。
- [ ] 强制在回合快照恢复中构造 owner/ItemInstance 冲突，确认预检失败时当前 ECS/Store 状态未被部分替换。
- [ ] 角色资料编辑与 AI 资料刷新按 CharacterId 进行；姓名兼容只在唯一匹配时成功。
- [ ] 不处于 world.advance/world.initialize 父事务时，低层角色写入和 GameClock 内部 setter 必须拒绝执行。
- [ ] 多次推进时间，lastNpcUpdate 游标只前进不后退；没有关注 NPC 时也不重复触发已完成月度检查。
- [ ] 存档、刷新、回档并检查角色身份、背包和世界时间一致。

## 已知限制
本次构建容器缺少 Vite 依赖和 `vite/client` 类型，故 `npm run build` 与 `npm run typecheck` 未通过。浏览器 IndexedDB、多标签、崩溃/配额恢复和 Windows 实机项目必须在目标机验证，不能以源码单测替代。
