# VN Simulator V20.20.1 — 构建阻断与异步事务提交热修复

## 修复原因

V20.20.0 的完整自动化测试没有覆盖 Vite/esbuild 对全部业务 TS/TSX 文件的转换。实际启动时，`services/factionLibraryService.ts` 在同步 `mutate` 回调中使用 `await`，导致 Vite 转换直接失败。进一步对全部 TS/TSX 文件做异步上下文扫描，又发现 `services/professionalService.ts` 的雇佣和终止合同路径存在同类问题。

不能简单地给 `mutate` 增加 `async`：`GameCommandExecutor.execute()` 是同步提交器，会在 handler 返回 Promise 后立即递增世界版本并登记命令完成，形成异步写入尚未完成、命令却已提交的竞态。

## V20.20.1 修复

- 典籍购买：异步背包入库、组织库存/卖方账本与组织资金更新移入事务仍开启的 `beforeExecute`；等待 `_internal_setCountries` 完成并回读验证卖方账本、余额和库存；最终 `mutate` 仅同步复核购买者状态并写入买方账本。
- 雇佣合同：组织成员引用、报名记录和招聘名额更新移入异步 `beforeExecute`，持久化完成后回读验证；最终 `mutate` 同步复核角色身份版本与技能资格，再写入职业合同。
- 终止合同：雇主欠薪扣款与账本更新移入异步 `beforeExecute`，持久化后回读核验；最终 `mutate` 同步复核员工版本、资金和合同状态，再完成工资入账与合同终止。
- 新增全源码 TS/TSX 异步上下文扫描，阻止未来再次在非 async 函数中使用 `await`。
- 新增典籍交易和专业雇佣/终止合同的同步命令处理器回归测试。

## 保持不变

- 存档 Schema 25；EP cap 195,312,500。
- V20.20.0 的 P1 世界初始化、角色、背包、NPC、人物资料、大事记及事务快照修正继续保留。
- V20.19.0 起的人物身份删除规则继续保留。
- 双模式使用同一人物实体和共享关系数据；14 个关系/模式保护文件逐字节不变。
- 本热修复不推进 P3、P4、P5、P6 或 P2，后续仍按既定顺序。

## 验证

- `npm test`：完整历史自动化测试及 V20.20.1 新增测试全部通过。
- TS/TSX 异步上下文扫描：133 个文件，0 项 `await` 非 async 上下文违规。
- TypeScript `transpileModule` 语法转换扫描：132 个非声明 TS/TSX 文件，0 项诊断。
- V20.20.0 的 14 个关系/双模式保护文件：与 V20.20.1 逐字节一致。
- 当前隔离执行环境未安装项目依赖。`npm install` 因 npm registry DNS `EAI_AGAIN` 失败，`npm run build` 因 `vite` 不存在而不能执行；`npm run typecheck` 仍因缺少 `vite/client` 类型定义而阻断。因此本版没有声称 Vite production build、Windows 实机或浏览器 E2E 已通过。

## 发布定位

V20.20.1 是针对 V20.20.0 的热修复版本。它修正了已确认的 Vite 转换错误及同类异步提交缺陷，并增强了静态回归防线；由于当前环境无法取得 Vite 等依赖，完整打包运行仍需在已安装依赖的机器上验证。
