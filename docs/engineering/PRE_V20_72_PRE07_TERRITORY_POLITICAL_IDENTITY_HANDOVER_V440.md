# PRE-07 V440：法理所有权、实际控制与主权独立交接

## 1. 目标

V438 已将 LegalOwner、Controller、Sovereign 分成 TerritoryState 三个独立字段；V439 已提供授权初始化与宣称生命周期。V440 增加三个政治身份字段各自的权威变更命令，解决“字段已经分开，但变更权限仍可能混用”的问题。

本单元不处理战争占领、主权征服、领地买卖结算或财政；它只允许具有对应当前身份授权的 Controller 以明确事件方式变更单一政治身份。

## 2. 新增 GameCommand

在集中 GameCommandType / GAME_COMMAND_TYPES 注册：
- territory.state.legal-owner.change
- territory.state.controller.change
- territory.state.sovereignty.change

新增公开服务：
- changeTerritoryLegalOwner
- changeTerritoryController
- changeTerritorySovereignty

三项命令均要求唯一 Country/City 目标、有效 Faction、新值或明确 null 释放、有效 Actor、稳定 requestId、非空且符合全局内容规则的变更说明。

## 3. 不同身份不同授权主体

### 3.1 法理所有权

- 已登记 LegalOwner：只有该 LegalOwner Faction 的当前稳定 Controller 能转移或释放该项法理所有权。
- 尚未登记 LegalOwner：只有该 Territory 所属 Country 的治理章程 Government Faction 的 Controller 可以执行一次明确初始登记。
- 新所有者必须是当前世界中真实且唯一的 Faction。
- 所有权变更只更新 legalOwnerFactionId；不自动改变实际控制、主权、占领、宣称、税收或地方官员。

### 3.2 实际控制

- 已登记 Controller：只有当前 controllerFactionId 对应 Faction 的 Controller 能交接或释放该项实际控制权。
- 尚未登记 Controller：由 Country charter Government Controller 显式登记首次实际控制主体；不是自动使用该 Government。
- 控制交接只更新 controllerFactionId；不自动改变法理所有权或主权。

### 3.3 主权

- 已登记 Sovereign：只有当前 sovereignFactionId 对应 Faction 的 Controller 能移交或释放主权。
- 尚未登记 Sovereign：由 Country charter Government Controller 显式登记首次主权主体；不从 LegalOwner、Controller、Occupation、Claims 或影响力推断。
- 主权交接只更新 sovereignFactionId；不自动改变 LegalOwner 或 Controller。
- V439 的 Claims review 仍只由明确 Sovereign Controller 裁定；没有 Sovereign 时保持拒绝，不从 charter Government 退化推断。

## 4. 数据/事务边界

- 变更经 applyTerritoryStatePatch，分别产出 ownership / control / sovereignty Transition，包含 from/to revision、唯一来源 DomainEvent、Actor 和发生世界时刻。
- 写入前再次读取当前 territory state、当前授权 Faction 和目标 Faction；写入后执行全体 TerritoryState world validation 与目标对象精确 readback。
- 已登记身份的 Controller 才能让渡该身份；Country Government 不能在其他 Faction 已是 owner/controller/sovereign 时越权覆盖。
- 首次登记权来自现有 Country governance charter；这只是显式登记授权，不代表系统自动把该 Government 设为三种身份中的任意一项。
- requestId 派生命令幂等 ID，事件 ID 独立；命令失败由 executeAuthoritativeMutation 回滚。
- 变更说明经过全局内容规则，拒绝命令禁用文本。

## 5. 测试

新增 tests/v440-territory-political-identity-handover.test.mjs、独立 npm 脚本和 workflow 步骤，覆盖：
- Country charter Government Controller 可分别首次登记 LegalOwner、Controller、Sovereign；
- 初始指定三项身份均独立存储；
- Government Controller 不可绕过已有 LegalOwner、Controller 或 Sovereign 转移其身份；
- Owner Controller 只能移交法理所有权；Controller Controller 只能交接实际控制；Sovereign Controller 只能移交主权；
- 跨身份代签被拒绝；
- 释放只清空指定身份字段，另两项身份保持；
- 不存在的目标 Faction、重复 no-op、禁用内容说明拒绝；
- 每条实际 Transition 只标记一个政治身份 facet。

## 6. 未完成项

- V440 不把军队占领/战争胜利当成 Controller 或 Sovereign 自动转换；Occupier、Controller、LegalOwner、Sovereign 仍保持独立。
- 尚未将 LegalOwner 变更连接到土地/资产买卖合同、价款托管或 Estate/Inheritance 结算；本单元的“转移”仅记录授权事实，不扣资金。
- 尚未加入法理所有权争议、国际承认、政权合法性、多主权争端、条约保障、占领法状态或撤军命令。
- 尚未实现军事/外交行动结果对 Controller、Sovereign、Occupation 的真实证据接入；不能由手工 UI 直接覆盖这些身份。
- TaxPolicy、LocalGovernor、行政容量、FactionReach、SupplyReach、GovernanceCost 的权威业务来源和财政账本仍待各自独立工程单元。
- V440 不修改 A/B/C 身份、Country/City 空间父子关系、Faction OrganizationHierarchy、NPC 身份/关系、玩家与剧情双模式或既有游戏内容规则。

## 7. CI 状态

V440 的服务扩展、GameCommand 注册、专项测试、npm script、workflow 路径和本报告已提交到 feature/pre-01-02-technique-progression。必须以最新 HEAD 全量 GitHub Actions 成功为准；当前不得仅凭代码提交或旧 HEAD CI 结果标记 CI_VERIFIED。
