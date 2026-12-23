# V20.30.0 安装与验收清单

1. 解压 `VN-Simulator-V20.30.0-Windows-Source-Install.zip`。
2. 安装 Node.js 18+ LTS。
3. 进入 `src`，运行 `安装并启动.bat` 或 `start.bat`。
4. 首次启动允许安装 npm 依赖；打开 `http://localhost:5173`。
5. 回归验证：`npm test`（32 组）。
6. 若执行生产构建：`npm run build`；当前交付容器本身未安装 Vite，不能作为已通过的 build 证据。
7. SaveBundle JSON 不含媒体 Blob；跨设备图片/音频/视频恢复不属于本版本已验收能力。

已通过：最终 ZIP CRC、独立解压、32 组 npm test、TS/TSX 语法扫描、异步上下文扫描。
未验证：真实浏览器 IndexedDB 往返、多标签并发、配额/崩溃恢复、Windows 实机 E2E、容器全项目 typecheck/build。
