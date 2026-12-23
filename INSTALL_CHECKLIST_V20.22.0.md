# V20.22.0 Windows 安装检查

1. 解压 `VN-Simulator-V20.22.0-Windows-Source-Install.zip`，进入其中的 `src` 文件夹。
2. 安装 Node.js 18+（建议受支持的 LTS），确认 `node -v` 和 `npm -v` 可执行。
3. 按需要复制 `.env.example` 为 `.env.local`，填入所使用 AI 服务商的密钥。
4. 双击 `安装并启动.bat` 或 `start.bat`。脚本会在缺少 Vite 时调用 `npm install`，随后启动 Vite；首次安装需要 npm registry 网络可用。
5. 浏览器访问 `http://localhost:5173`。关闭启动窗口会停止本地游戏服务。

**重要：** 本包是 Windows 源码安装包，不含已构建 EXE，也不含 node_modules 或 package-lock.json。当前构建环境未能连接 npm registry，因此没有在此环境完成依赖安装、Vite 构建或 Windows 实机验收。第一次安装失败时，先检查 Node/npm 与网络，再重试 `npm install`；不要删除原有游戏存档或 IndexedDB 数据来解决依赖问题。
