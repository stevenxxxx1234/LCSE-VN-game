# PRE-07 V424：A 层领地身份与 Country / City / Faction 图谱引用完整性

## 1. 来源与范围

依据《VN Simulator V20.72.0—V20.80.0 阶段详细内容扩展》第 34–37 页：
- A 层是领地民众/公民或军队身份；
- B 层是统治领地势力聚集总成员、非领地组织成员或服务运营成员；
- C 层是组织运营职能职位；
- A/B/C 是并列身份维度，不应由姓名、所在地、成员名单、课程 Enrollment 或雇佣合同互相推断。

V423 建立 A 层记录与角色运行时持久化投影。V424 补上 V423 明确遗留的下一项：A 层记录必须引用真实世界图谱中的稳定 CountryId / CityId / FactionId，而不是只通过自身结构校验。

本单元仅实现纯领域引用校验和专项测试；不创建国家/城市/军队的授权授予入口，也不假设当前 Country/City 已有统治者字段。

## 2. 当前 R1 世界图谱语义（修改前审计）

当前真实结构为 `Country -> City -> Faction`：
- Country 和 City 均有稳定 ID；City 可通过 `parentRegionId` 构成任意深度地域层级；
- Country 根层与 City 子层均可以登记 Faction；
- Faction 的 `organizationType` 已覆盖 government、company、association、school/sect 等组织类型，但没有可直接作为“国家主权/国籍签发机关”的统一治理字段；
- `worldGraphRules.normalizeWorldGraphIds` 负责旧档缺省 ID 迁移、重复 ID 与地理父子循环检查；`worldTerritory` 提供真实图谱查找和组织位置投影。

V424 不把 `Faction.leader`、`owner/controller` 旧兼容字段、城市登记先后、Faction 成员名单或角色当前位置解释为主权/授籍权限。

## 3. 新增规则

在 `domain/territorialAffiliationRules.ts` 新增：

- `validateTerritorialAffiliationWorldReferences(records, worldCountries)`
- `assertTerritorialAffiliationWorldReferences(records, worldCountries)`

校验内容：
1. 先运行 V423 的 A 层记录结构/历史校验；
2. 对当前 Country/City 图谱执行 `normalizeWorldGraphIds`，确保图谱 ID 唯一且层级结构有效；
3. 以 `(territoryKind, territoryId)` 二元组绑定国家/地域实体，不使用名称匹配；
4. 公民/国籍记录必须指向 Country 根级法域；居民身份可指向 Country 或 City；
5. 军籍/服役记录必须同时引用图谱中真实存在的 FactionId；
6. 区分“ID 不存在”和“ID 存在但类型声明错误”；
7. 名称快照仅保留历史显示，即便 Country/City 后续改名也不重写过往记录；
8. Country/City/Faction 任一引用无法解析时明确失败，不能自动回退到同名区域或普通成员名单。

`assert...` 是供后续授予/退出服务、图谱删除/迁移事务和存档预检使用的抛错适配器；本版尚未把它接入所有世界写入口。

## 4. 测试

新增 `tests/v424-territorial-affiliation-world-reference.test.mjs`，由 `test:v424-territorial-affiliation-world-reference` 单独编译并运行。

覆盖：
- 同一图谱中的 Country 公民、City 居民与有真实 FactionId 的军籍记录通过；
- 改名不改变历史身份引用；
- 公民记录指向 City 被拒绝；
- 正确 ID 搭配错误 territoryKind 被判为类型不匹配；
- 不存在的 Country/City ID 被拒绝；
- 不存在的 MilitaryFactionId 被拒绝；
- 旧式只有姓名/成员数组的 Faction 无法代替稳定军队 FactionId；
- 删除已引用 City 后出现明确悬空引用错误；
- CountryId / CityId 字符串碰撞时以带类型的二元组区分；
- 无效/重复 ID 世界图谱被拒绝；
- throwing adapter 会将失败提升为明确领域错误。

## 5. 不变式和未完成项

- V423 的历史记录、时间、事件来源和角色持久化契约不变。
- A 层公民、居民、军籍记录不创建 B 层 MembershipRecord，不创建 C 层雇佣/职位，不改变关系或好感。
- 当前世界图谱没有 `sovereignFactionId` / `legalAuthorityFactionId`；V424 不凭空认定某个 Faction 有授籍、退籍、军队征募或迁入迁出权限。
- V424 还没有真实授籍/居民登记/退籍/迁居/入伍/退伍命令、授权矩阵、DomainEvent 后回读或 UI；这些属于后续接入切片。
- 图谱删除/移动服务尚未统一检查所有 Character 的 A 层引用；本单元提供纯校验器，但不得因此宣称 dangling-reference lifecycle 已完成。
- 当前模型只支持 Country 根和 City 后代作为 A 层法域节点；更高层级的多洲/星域/星系等需要未来通用 Territory/MapNode 模型，不在本单元偷跑。

## 6. CI 与状态

代码、专项测试、独立 CI 步骤和本报告已提交到 `feature/pre-01-02-technique-progression`。必须等待对应完整 GitHub Actions 运行通过后，V424 才可标记为 UNIT_TESTED / CI_VERIFIED。浏览器/IndexedDB、真实旧存档、领地授权 UI、图谱删除事务和 Windows 实机尚未验证。

PRE-07 整体仍未完成：后续仍须完成 A 层授权授予/终止与治理来源、三类组织准入分流、B 层五阶组织特性策略及真实贡献来源、C 层职位五阶和三层联合准入/回读。
