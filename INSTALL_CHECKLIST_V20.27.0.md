# V20.27.0 安装与验收清单

1. 解压 `VN-Simulator-V20.27.0-Windows-Source-Install.zip`，进入 `src` 目录。
2. 安装 Node.js LTS。
3. 执行 `npm install`。
4. 执行 `npm test`；所有测试组通过后再进入下一步。
5. 执行 `npm run build`；成功后执行 `npm run start` 并在浏览器本地访问。
6. 首次运行建议新建测试档，验证开局世界生成、NPC/国家/城市/势力显示以及同名不同 ID 实体保留。
7. 正式使用旧档前，先备份 IndexedDB/存档；本版不代替真实浏览器旧档、多标签与崩溃恢复验收。

本交付为 Windows 源码安装包，不是免安装 EXE。容器中不包含 node_modules；本轮若无完整依赖安装环境，则 build/typecheck 状态以版本基线如实记录。
