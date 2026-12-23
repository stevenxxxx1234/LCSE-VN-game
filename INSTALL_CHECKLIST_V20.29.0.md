# V20.29.0 安装与验收清单

1. Windows 安装 Node.js 18+ LTS。
2. 解压 `VN-Simulator-V20.29.0-Windows-Source-Install.zip`。
3. 进入 `src`，运行 `安装并启动.bat`；首次运行需安装 npm 依赖。
4. 浏览器打开 `http://localhost:5173`。
5. 开发回归：`npm test`（本轮 31 组 Node 自动化测试通过）。
6. 发布构建：`npm run build`（当前容器无 Vite，未取得构建成功证据，须在依赖安装完成的 Windows/Node 环境执行）。
7. 校验 SHA-256：使用随包提供的 sidecar 文件。

## 已验证

- 最终 ZIP 完整性/CRC；从最终 ZIP 解压到空目录后 `npm test` 退出码 0。
- TypeScript/TSX 153 文件语法扫描零诊断；异步上下文 153 文件零违规。
- 14 个关系/双模式保护文件与 V20.28.0 字节级相同。

## 尚未验证

- 当前容器完整 typecheck/build（缺少 vite/client 类型与 Vite 可执行文件）。
- 真实浏览器 IndexedDB 导入/导出往返、多标签并发、崩溃/配额恢复。
- Windows 实机 UI/AI/API、长时间游玩和存档恢复 E2E。

本包是源码安装包，不是独立 EXE。
