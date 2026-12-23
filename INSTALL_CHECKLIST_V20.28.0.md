# V20.28.0 安装与验收清单

## 安装
- Windows 10/11，Node.js 18+ LTS。
- 解压 `VN-Simulator-V20.28.0-Windows-Source-Install.zip`。
- 进入 `src`，双击 `安装并启动.bat` 或运行 `start.bat`。
- 首次启动需联网安装 package.json 中依赖；浏览器访问 `http://localhost:5173`。

## 开发验收
- `npm test`：本轮容器完整回归 30 组通过。
- `npm run typecheck`：当前交付构建容器缺失 `vite/client` 类型定义，阻塞；安装依赖后需重新执行。
- `npm run build`：当前容器没有 Vite，命令不可执行；安装依赖后需重新执行。
- Node 测试不替代 Windows 浏览器运行验收。

## 存档导入安全检查
- 先用 `validateSaveBundle` 校验，不得直接对 IndexedDB 写入。
- 身份/背包 owner/物品唯一所有权/undo snapshots 的语义预检必须通过。
- 预检失败时，不得触发 `idbWriteManyAtomic`。
- 导入成功后检查 pre-import backup；恢复也须执行同一 SaveBundle 验证。

## 未覆盖的真实环境验收
- IndexedDB 导入、备份恢复和事务失败注入。
- 多标签并发、浏览器崩溃、配额不足。
- Windows clean machine 安装及浏览器 E2E。
