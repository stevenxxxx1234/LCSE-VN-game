# PRE-07 V425：A 层领地身份签发权限显式配置

## 1. 目标和身份边界

V423 建立了 Character 的 A 层领地身份历史；V424 让身份记录引用真实 Country/City/Faction 稳定 ID。V425 继续补足实际授予前的权限边界：即使一个 Faction 已经登记在某个 Country/City 下，也不代表它天然拥有国籍签发权、居民登记权或军队征募权。

V425 新增的是**A 层身份登记机关配置**，并非完整主权/所有权/控制权模型。它不把 Faction.ownerCharacterId、controllerCharacterId、旧 leader 姓名、根节点首个 Faction 或角色 Location 等同于主权。

## 2. 数据模型

新增 domain/v425ModelExtensions.ts：

- Country 可选 territorialAuthority：
  - citizenshipIssuerFactionId：该根法域明确授权的公民/国籍登记机关；
  - residencyIssuerFactionId：该根法域明确授权的居民登记机关；
  - militaryRecruitmentAuthorityFactionId：军事征募登记机关；
  - militaryFactionIds：该根法域明确允许建立军籍引用的武装组织 FactionId 集合。
- City 可选 territorialAuthority.residencyIssuerFactionId：城市本地居民登记机关。

字段全部可选。旧存档缺少配置时保持“无权/未配置”语义，不根据已有组织位置或身份快照自动补写。City 不隐式继承 Country 的居民登记机关；需要在 City 明确配置本地授权。

## 3. 集中规则与授权决议

新增 domain/territorialAuthorityRules.ts：

- validateTerritorialAuthorityWorldGraph：先按既有 R1 世界图谱规则规范化 Country/City/Faction ID，再检查每个授权机关是否为同一 Country 法域图谱中真实存在的 Faction；拒绝未知字段、错误 schema、重复/非法军队集合和不完整军籍配置。
- resolveTerritorialAffiliationIssuer：按目标 Country/City 与身份类型解析唯一 issuer：
  - Citizen 仅能由 Country 根法域配置；
  - Country resident 使用 Country 的明确配置；
  - City resident 只使用 City 自己的明确配置，不向父 Country 静默回退；
  - Military 必须同时满足该 Country 明确配置征募机关和获准军队 FactionId。
- assertTerritorialAuthorityController：执行人必须是签发 Faction 唯一且有效的稳定 Controller CharacterId；owner 不是 Controller 的替代授权；旧领袖仅姓名字符串不能授权；多个冲突 Controller 拒绝。

所有授权决议都是纯领域读取，不创建/修改角色、成员、职位、合同或关系。V425 不开放实际授籍、退籍、迁入迁出或征兵命令。

## 4. 与现有机制的兼容约束

- Country/City/Faction 的既有 Country → City → Faction 图谱、稳定 ID 和根/子地域登记语义不改变。
- 组织 B 层会员和 C 层职位/雇佣不参与 A 层签发权限推断。
- 既有双模式、NPC 机制、关系/好感 SSOT、女性专属及全局内容禁令均不修改。
- 权限只通过独立 territorialAuthority 字段显式声明；旧存档没有字段就不会突然产生新的国籍/居民/军籍授予入口。

## 5. 专项测试

新增 tests/v425-territorial-authority-policy.test.mjs 与 test:v425-territorial-authority-policy 独立 CI 门禁，覆盖：
- 有效 Country 公民/根居民、City 居民、Military issuer/authorized force 解析；
- City 不继承 Country issuer；City citizen/military 被拒绝；
- 旧档未配置时不推断 issuer；
- 空政策、未知字段、错误 schema、缺失 issuer/force 配对、重复军事 FactionId 被拒绝；
- issuer 必须属于当前法域图谱；其他 Country 的 Faction 不能充当；
- 稳定 Controller 唯一性与 CharacterId 身份核验；
- owner、外部角色、纯姓名 legacy leader、冲突 Controller 均不能执行登记授权；
- 非法 resolver 输入失败关闭。

## 6. 明确未完成项

- V425 不宣称法域的主权、法理所有者、实际控制者、占领、影响力、税权或地方治理已经建模；这些属于后续 Territory Governance 设计，不能把“身份登记机关”替代这些概念。
- V425 尚未接入授籍/居民登记/退籍/迁入迁出/入伍/退伍 Command、DomainEvent、事务、角色历史更新和 Readback。
- 尚未提供世界地图/地域治理 UI 供作者配置机关；当前配置需由后续授权编辑入口维护。
- 尚未在所有 Country/City 删除、迁移、合并服务及旧存档导入/快照恢复中统一强制 V424 引用校验。
- 尚未完成组织的三类准入、职位五阶与 B 层贡献体系整合，也没有把 PRE-07 整体标为完成。

## 7. 验收状态

本单元代码、测试、独立 workflow 步骤和本报告已提交到 feature/pre-01-02-technique-progression。本单元须等对应 CI 成功后，才可标记为 UNIT_TESTED / CI_VERIFIED。浏览器/IndexedDB、真实旧存档、授权编辑 UI、真实 A 层登记交易及 Windows 实机仍待后续验收。
