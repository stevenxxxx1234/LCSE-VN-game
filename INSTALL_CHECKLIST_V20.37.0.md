# VN Simulator V20.37.0 Windows 源码安装检查表

1. 安装 Node.js 18+ LTS。
2. 解压 `VN-Simulator-V20.37.0-Windows-Source-Install.zip`。
3. 进入 `src` 目录，双击 `安装并启动.bat`。
4. 首次启动需要联网安装 npm 依赖；启动窗口保持开启。
5. 浏览器访问 `http://localhost:5173`。
6. 在物品栏切换“主角背包 / 系统物品池”，可测试回收、发放和永久清理。
7. 完整存档导出/导入应保留系统物品池；撤销回合应恢复操作前系统池状态。
8. 执行 `npm test` 运行自动化回归；依赖安装完整后执行 `npm run typecheck` 与 `npm run build`。

本版本交付为 Windows 源码安装包，不是独立 EXE。当前交付环境未完成 Windows 实机及真实浏览器 E2E 认证。
