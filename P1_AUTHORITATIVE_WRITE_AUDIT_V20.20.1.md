# P1 权威写入专项审计 — V20.20.1

## 本轮范围

本版为 V20.20.0 热修复。审计重点是异步持久化动作是否被误放入同步 `GameCommand` handler，以及“命令完成”是否可能先于 Store 持久化完成。

## 关键契约

`executeAuthoritativeMutation` 当前刻意区分：

- `beforeExecute?: () => Promise<void>`：允许进行异步预检、异步 Store 写入和写后核验；此阶段处在外层快照事务内。
- `mutate: () => T`：必须同步。`GameCommandExecutor.execute()` 在 handler 同步返回后立即递增 worldVersion 并记录 command 完成。这里绝不可返回 Promise。

不能将含有 `await` 的 `mutate` 简单改成 `async`，否则可能出现 Promise 尚未完成、命令已被登记成功的竞态。

## 本轮修正路径

### 1. 组织典籍购买 — `services/factionLibraryService.ts`

`beforeExecute` 负责：

1. 重新校验购买者、组织、典籍内容快照、售价和库存。
2. 等待典籍进入背包，并重新确认物品确实存在。
3. 重新读取资金、组织和库存，构建买卖双方账本与组织库存的新状态。
4. 等待 `_internal_setCountries` 完成。
5. 回读组织状态，校验卖方账本记录、卖方余额和剩余库存与预期一致。
6. 仅在以上步骤全部成功后准备买方同步结算数据。

`mutate` 负责：重新检查购买者身份、生命状态、主角背包归属、资金未变化且买方账本无重复记录，然后同步写买方账本并返回结果。

### 2. 雇佣合同 — `services/professionalService.ts`

`beforeExecute` 负责复核角色技能资格、组织等级、资金承诺、招聘条件和名额；异步写入组织成员 ID、成员显示名、报名/学习记录及岗位名额；等待写入完成并回读验证。

`mutate` 负责复核角色 entityVersion、生命状态、合同唯一性和技能资格，再同步写入职业合同。组织写入若失败，外层事务不会进入最终提交。

### 3. 终止合同与欠薪结算 — `services/professionalService.ts`

`beforeExecute` 负责复核合同、当前游戏时间、应付工资与雇主资金；如需支付，先异步写入雇主余额扣款和卖方账本，并回读验证；然后准备员工侧工资账本和合同终止状态。

`mutate` 负责复核角色版本、资金余额与合同仍有效，再一次性同步写入员工资产和职业合同状态。

## 验证与限制

- 全部 TS/TSX 文件扫描未发现非 async 函数中的 `await`。
- 典籍购买、雇佣及终止合同新增静态回归约束，确保 async Store API 只出现在 `beforeExecute`。
- 完整跨 Store 回滚仍由应用层事务快照与事件日志协调，并非单一物理 ACID 数据库事务。
- 当前执行容器未能安装 Vite 及项目依赖（npm registry DNS EAI_AGAIN），所以本轮无法执行真正的 Vite production build；不将 TS 语法扫描等同于完整打包验证。
