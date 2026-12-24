# PRE-07 V437：Country 根治理章程、A 层签发授权与 City 行政登记委托

## 1. 阶段对应要求

本单元对应《VN Simulator V20.72.0—V20.80.0 阶段详细内容扩展》中的组织/领地分离原则，以及 V20.77「领地治理」要求的前置治理授权：
- 法域必须有明确治理主体，不从根节点第一个 Faction、组织名称、所有者、旧 leader 姓名或 Character.Location 推断主权/行政签发权；
- Country 根级政府与 City 本地登记机关分离；
- City 登记机关必须由根治理主体显式委托，不能只因登记在某城市就自动取得法域权限；
- A 层居民、公民、军籍签发仍与 B 层组织会员、C 层职位/雇佣分离。

V437 只建立治理章程与登记授权的权威起点，不将登记权宣称成完整主权、土地所有权、实际控制或税权系统。

## 2. 数据与领域校验

domain/v437ModelExtensions.ts：
- Country 增加可选 territorialGovernance 章程快照，包括 governingFactionId、建立世界时刻、建立者 CharacterId、来源 DomainEvent ID；
- City A 层居民登记策略增加可选 delegatedByFactionId、delegatedAtWorldHours、sourceEventId。

domain/territorialAuthorityRules.ts：
- Country 章程严格校验 schema、字段、稳定 FactionId、有效建立者身份、时间及来源事件；
- governingFactionId 必须唯一地直接登记在 Country 根 factions，且 organizationType 必须为 government；城市政府不能充当 Country 根政府；
- 如果 Country 已配置 citizen/resident/military issuer，所有现有根签发机关必须与 charter government 相同；V437 不会通过建立章程静默转移旧权限；
- Country A 层签发策略仍按 V425 原规则校验，军队白名单必须是同一根法域图谱中真实 Faction；
- City 旧版策略缺少 delegation 元数据时仍可读取，保持既有兼容；
- 新式 City delegation metadata 必须完整，delegatedBy 必须与 Country charter government 一致，并且 residencyIssuerFactionId 必须唯一且直接登记在该 City 的 factions 中；不能用根政府或其他 City 的 Faction 冒充本地登记机关。

## 3. 权威服务与授权边界

新增 services/territorialGovernanceService.ts，全部通过现有 executeAuthoritativeMutation、内部 WorldStore 命令事务和最终回读：

- establishCountryTerritorialGovernanceCharter：只有 Country 根政府 Faction 的唯一 Controller 可建立一次性章程；不允许从城市政府、普通组织、owner 或其他角色接管；既有 Country 签发机关若与拟建立政府不一致，拒绝自动转移。
- configureCountryTerritorialAuthority：只有章程政府 Controller 可分别设置公民、根居民、军事征募签发入口；军事征募必须显式选择真实 militaryFactionIds；保存后进行 world graph validation 和精确读回。
- delegateCityTerritorialResidencyRegistrar：只有根章程政府 Controller 可将某 City 的居民登记职责委托给直接登记在该 City 的政府 Faction；委托记录来源和时间，保存后验证全图及读回。
- revokeCityTerritorialResidencyRegistrar：只有根章程政府 Controller 能撤销本政府名下的 City 委托；旧版无 delegation provenance 的城市政策不会被本服务伪装成新式委托。

四项命令已加入集中 GameCommandType 与 GAME_COMMAND_TYPES 注册表。服务通过稳定 requestId 派生命令幂等 ID，每次尝试使用独立事件 ID；WorldStore 写入在同一父事务内执行，且通过 committed readback 确认结果。

## 4. 活跃身份保护

- 关闭 Country 公民/居民/军事签发权前，若仍有依赖该入口的活动 A 层记录，拒绝修改；
- 收窄军事白名单时，如果存在引用被移除军事 FactionId 的活动军籍，拒绝保存；
- 替换 City 登记机关或撤销委托前，若该 City 仍有活动居民身份记录，拒绝撤换；
- 必须先使用已有 V426 对具体 affiliationId 作合法终止，再变更授权；不会静默删除角色身份历史。

这项保护只约束 A 层授权配置，不改变 Character.Location，也不触发迁居、迁籍、组织 B 层成员或 C 层雇佣变化。

## 5. UI 接入

新增 components/TerritorialGovernancePanel.tsx，并接入 FactionScreen：
- 只有直接登记在 Country 根级且 organizationType 为 government 的 Faction 才显示治理入口；
- 先建立一次性根治理章程，再分别配置 Country citizen/resident/military 签发入口；
- Military 需明确勾选真实武装 Faction；
- 逐个 City 选择本地政府登记机关并建立委托，已记录本政府委托的城市才可通过面板撤销；
- 对旧版城市登记配置显示“旧版/未核验委托”，不自动补写授权来源；必须由有权 Controller 明确执行建立/更新委托；
- 所有服务状态和错误在面板中反馈，主角 CharacterId 缺失或不是唯一 Controller 时由权威服务拒绝写入。

## 6. 测试与 CI

新增 tests/v437-territorial-governance-charter-delegation.test.mjs 和 test:v437-territorial-governance-charter-delegation：
- 命令注册；
- 一次性 Country charter 建立与同 requestId 幂等重放；
- 根 government Controller / owner / City government / 其他角色权限边界；
- Country 公民、居民和军事 issuer 配置与解析；
- City registrar 只能取自该 City，委托者必须是 Country charter government；
- City delegation provenance、时间和来源 DomainEvent；
- 有活动 City resident 或 Country citizen 时阻止撤销相应授权；
- 错误军队白名单、重复军队 ID、错误 delegator、非根 government charter 拒绝；
- UI 入口只对根级 government Faction 暴露并验证面板与 FactionScreen 连接。

独立 GitHub Actions 步骤已加入 verify-pre-01-02-technique.yml。当前状态必须以最新 HEAD 对应的 GitHub Actions 实际结果为准；先前失败日志指出 augmentation 原来指向错误模块，已修正为扩展其定义所在的 v425ModelExtensions，后续运行仍待确认。

## 7. 未完成项与不作过度宣称

- V437 只建立 Country 根章程与 A 层登记授权；法理土地所有权、实际控制、主权、占领、宣称、影响力、税权仍未全部建模。
- 章程当前为一次性建立；尚未实现政府更替、根政府失能、授权移交、章程撤销/继任、争议仲裁和紧急代理状态机。
- City 委托限定本地居民登记；尚未扩展城市财政、地方税权、治安、公共服务、基础设施、地方官员任免和行政成本。
- 尚未建立领地树跨区域合并、分离、占领状态、控制权变更和政权交替的完整事务。
- A/B/C 准入已经有选择、提交和分维度审批流程，但审批后的跨维度联合事务与大规模旧档/IndexedDB/Windows 实机验收仍需持续完善。
- 本单元不修改玩家/剧情双模式，不改变共享 CharacterId、NPC 身份、关系/好感 SSOT、战斗、修行、职业或既有内容禁令；不自动新增居民、NPC、组织身份或地理位置。

## 8. 交付状态

V437 的领域规则、权威事务服务、命令注册、UI、专项测试、CI 步骤及本报告均已提交到 feature/pre-01-02-technique-progression。不得在最新 HEAD 完整 CI 成功前将 V437 标记为 CI_VERIFIED；也不得据此将 PRE-07 或 V20.72.0 前预备工程整体标记为完成。
