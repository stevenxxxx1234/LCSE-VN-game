# P1 组织身份及势力管理专项审计 — V20.24.0

## 范围

只审计 V20.24 本轮组织身份图谱、势力编辑和组织管理写路径。它是 P1 子域报告，不代表整个 P1 完成。

## 原问题

1. Faction 成员展示依赖 `members` 姓名数组，成员 ID 有数据但姓名数组缺漏时会消失。
2. 职业合同使用 `employerFactionId`，与 Faction 成员列表没有统一投影。
3. 角色 `assets.ownedFactions` 保存的企业镜像可能从未进入 Country/City/Faction 世界树。
4. 组织领导/掌控人通常以字符串保存，改名/重名可能断链。
5. 组织编辑、地图编辑、课程库存和职业合同分别位于不同 Store/UI，旧入口存在未等待异步提交的路径。

## 本轮处理

- `domain/factionIdentityRules.ts`：以稳定 ID 生成 `deriveFactionRoster` 和 `deriveCharacterFactionAffiliations`；兼容唯一姓名，重名拒绝自动关联。
- `services/factionIdentityService.ts`：保存组织、赋权、移除身份、AI 生成人物、旧公司登记、组织删除均经过 `executeAuthoritativeMutation`；跨 Store 写入用事务快照。
- `components/FactionOrganizationEditor.tsx`：名称/等阶/描述、领袖/所有者/掌控人、身份分配、课程/功法编辑、NPC 生成。
- `components/OrganizationAffiliationPanel.tsx`：人物资料中并列展示职业履历和组织身份；未登记的旧公司可按原 ID 选择国家和城市登记。
- `components/FactionScreen.tsx`：势力成员视图使用派生 roster；旧地图创建/修改入口迁入正式命令，城市迁移/删除增加引用约束。
- `services/characterLifecycle.ts`：角色彻底删除时清理稳定 ID 组织角色引用。
- `services/actionHandler.ts`：角色改名时同步 ID 绑定的组织和合同显示字段。

## 不变量

- 同一个角色可具有多个 FactionId 下的多个角色身份。
- 角色成员身份不是工作合同；取消 manager/leader 身份不会自动解雇。
- 在职合同雇主通过 `employerFactionId` 表示，不按 employerName 找组织。
- 势力改名不改变 FactionId，合同和旧镜像按 ID 同步显示名。
- 删除势力若有成员、职位合同、管理身份、课程库存、上下级、外交或余额引用则拒绝。
- 删除角色清理关联引用但不删组织主体；旧名冲突不做猜测性关联。
- 旧公司从 `assets.ownedFactions` 登记世界树时保留原 FactionId；不按同名组织合并。

## 风险和剩余工作

- `members`、`memberCharacterIds` 和 `roleAssignments` 仍是兼容/派生并存结构；后续 P1 应完成 canonical membership record 与旧字段迁移计划，在通过旧档回滚验收前不可直接删旧字段。
- 跨标签页事务竞争与浏览器异常尚未实测。
- 其他 Store/AI/定时任务的权威写入口仍须继续审计。
- 全面 typecheck/build 被当前依赖环境阻塞，需在完整 Windows/npm 环境完成。

## 测试证据

- `npm test` 完整链路成功。
- `test:v224-faction-identity`：领域与 UI source guard 成功。
- `test:v216-authoritative`、`test:v216-source-audit`、`test:v216-journal-recovery`、`test:v220-p1-write-boundary` 成功。
- 异步上下文扫描 145 files / 0 violations。
- 144 TS/TSX 语法转译 / 0 diagnostics。
- 14/14 受保护关系/双模式文件哈希保持 V20.23.0 不变。
