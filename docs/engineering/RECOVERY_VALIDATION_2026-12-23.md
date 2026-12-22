# 工程恢复核验记录 — 2026-12-23

本记录只登记本轮重新取得、重新执行或直接从当前 GitHub Tree 核实的事实。它不宣称任何版本已经正式验收。

## 1. 仓库和分支事实

- 仓库：\`stevenxxxx1234/LCSE-VN-game\`
- 默认分支 \`main\`：HEAD \`e6c9a085861e43e7f9871f45ef429711f18a555f18adece3bb81692a60a4e16b\`；当前仍只有 LICENSE。
- 工作分支：\`work/pre-v20.72.0-preparatory-r1\`
- 本轮核验 HEAD：\`772848e04ed8a95be492d4f5654e3d69430afb1be524c48a2d60d584f814078d\`（2026-12-22T22:07:28Z，\`docs: document progression overflow review result\`）。
- 研究审计分支：\`research/preparatory-audit-r1-2026-12-23\`，HEAD \`32dfbb57bfada2f07108ce4e4bd4b05ff800b18f7269dfa6256d8331276a6c6f\`。
- 工作分支当前仍只包含项目文档、审计记录和候选补丁记录；Git Tree 没有完整游戏源码、\`package.json\`、\`components/\`、\`services/\`、\`domain/\` 或测试树。没有发现 PR 或 issue。
- 因此 GitHub 工作分支目前是项目治理/需求基线，不是可直接 checkout/build 的游戏源码工程。未改写 \`main\`。

## 2. 唯一源基线与对比包

本轮从 Library 重新物化并计算 SHA-256：

| 文件 | SHA-256 | 完整性 |
|---|---|---|
| R1 \`VN-Simulator-V20.73.72.4-R1-Root-Cause-Fixes-Candidate.zip\` | \`ca012c5fc0012f5bcd605c119699377d1f90e8642aa2f7ff5ac2fc7e6130ee31\` | 1,271 个 ZIP 条目；\`testzip\` 通过 |
| R2 \`VN-Simulator-V20.73.72.4-R2-Technique-Insight-Faction-Root-Fixes-Candidate.zip\` | \`70f1c7d939293e64764719f6827243c5289907d1241d0ae41e9f1222804389f4\` | 1,274 个 ZIP 条目；\`testzip\` 通过 |
| R3 \`VN-Simulator-V20.73.72.5-R3-Technique-Core-Partial-Candidate.zip\` | \`0c2bfed3e5723c2e0b54466342e58a5d1e69995f0f7d31c388e88411f5264d3e\` | 1,275 个 ZIP 条目；\`testzip\` 通过 |

R1 是唯一源基线。R2/R3 只作定向差异参考，不整体覆盖或合并。R1 的两个异常超长文件名条目没有执行或恢复为源码。

本轮实际展开位置：
- \`/mnt/data/game-recovery/r1-clean\`：原始 R1 干净副本，12 MB，1,248 个可正常恢复的文件。
- \`/mnt/data/game-recovery/VN-Simulator-V20.73.72.4-R2-Technique-Insight-Faction-Root-Fixes-Candidate-clean\`
- \`/mnt/data/game-recovery/VN-Simulator-V20.73.72.5-R3-Technique-Core-Partial-Candidate-clean/vn_r2_work\`
- \`/mnt/data/game-recovery/r1-validation\`：仅用于隔离测试；其中 V280 的一个旧源码守卫正则已按当前真实源码行为修正。此目录不改变 R1 干净基线。
- 之前状态文档记载的 \`/mnt/data/work/r1-clean\`、\`/mnt/data/work/r1\` 和本地 patch 文件本轮未在当前运行环境中恢复；不将旧路径或旧 patch 记作当前工作树。

## 3. R2/R3 相对 R1 的实际差异

- R2 相对 R1：12 个修改文件、3 个新增文件；改动集中在人物/势力 UI、功法目录与悟道判重、势力学院重修、女性双修资格门槛及测试。
- R3 相对 R1：14 个修改文件、4 个新增文件；除 R2 改动外，额外改动集中在 \`domain/techniqueRules.ts\` 和功法运行时测试。
- R2 未改动 GameScreen 或双模式路由模块；其 CharacterScreen 技能/悟道面板确有改动。R2 报告明确未实现双修场景/效果完整结算闭环。
- R3 移除双修倍率在普通被动成长叠加中的键，并新增 \`resolveDualCultivationSceneBonusBps\`；在当前源码搜索中没有找到该函数的生产调用者。因此该改动属于隔离基础/候选边界，不代表双修场景已接通。主修心法的双修标记也尚未形成覆盖目录、书籍、悟道、势力课程、存档迁移的完整链路。
- R2/R3 均没有完整实现潜力等阶/运行等阶/熟练度体系、全局功法库、全类别模板及完整稀有度/效果区间，不能作为 PRE 交付版。

## 4. 本轮重新执行的专项测试

### 干净 R1 副本

下列命令本轮均返回退出码 0：
- \`test:v235-global-content-policy\`
- \`test:v236-single-relationship\`
- \`test:v238-relationship-semantics\`
- \`test:v239-dual-mode-preservation\`
- \`test:v338-npc-insight-rules\`
- \`test:v336-npc-practice\`
- \`test:v340-npc-book-study-rules\`
- \`test:v360-spirit-progression\`
- \`test:v371-faction-membership-confirmation-ui\`

关系权威/生命周期专项：
- \`test:v274\` 至 \`test:v279\)：通过。
- 原始 \`test:v280\` 的领域逻辑测试通过，但源码守卫仍匹配一个已不存在的旧注释/代码块外形，未匹配现有的等价行为 \`if (k === 'affinities' || k === 'relationships') continue;\`。
- 为确认这一点，在隔离的 \`r1-validation\` 副本中，仅把 V280 测试正则改为断言当前仍真实存在的关系字段排除语义；没有修改任何生产源码。调整后 V280 领域测试和源码守卫通过。
- \`test:v281\` 至 \`test:v295\)：全部通过。

因此本轮已在 R1 上重新执行并确认 31 组相关专项测试通过（其中 V280 需要上述隔离测试夹具对齐）。这不是全量 184 项测试通过声明。

### R2 对比副本

以下均通过：
- \`test:v385-technique-insight-faction-regressions\`
- \`test:v239-faction-admission\`
- \`test:v239-dual-mode-preservation\`
- \`test:v235-global-content-policy\`
- \`test:v236-single-relationship\`
- \`test:v238-relationship-semantics\`
- \`test:v371-faction-membership-confirmation-ui\`

### R3 对比副本

以下均通过：
- \`test:v335-technique-runtime\`
- \`test:v336-npc-practice\`
- \`test:v337-npc-practice-worldtick\`
- \`test:v340-npc-book-study-rules\`
- \`test:v385-technique-insight-faction-regressions\`
- \`test:v239-dual-mode-preservation\`

以上只表示对应测试入口通过，不表示全量集成或 UI 已验证。

## 5. 关系和双模式保护边界

当前 R1 同时保留：
- 一套 \`Character.affinities\` 与 \`RelationEdge.aToB/bToA\` 方向数值表示；
- 一套 \`Character.relationships\` 与 \`RelationEdge.tags\` 关系标签表示；
- \`authoritativeRelationshipService\` 的 pair writer、事务、Readback 与同步投影；
- Story/Interaction 共用关系数值，模式只影响本次增量/行为入口。

但 V274 的源码矩阵明确将方向好感和关系标签标记为 \`DUAL_PERSISTED_UNRESOLVED\`：两边仍持久化，且仍存在读取/写入者。V280 生命周期收敛方案仍是 read-only、\`DRAFT_NOT_EXECUTABLE\`、\`productionIntegration: NONE\`。所以“当前流程有共享服务和同步机制”不等于“单一存储权威已完成”。

后续关系系统处理必须保护现有游戏交互语义，不可直接删除角色侧字段或边表；须先建立字段级读写权、数据取证、存档迁移、逐边 Readback、回滚与旧档兼容方案，再决定渐进收敛。Story 与 Interaction 不能产生两套人物或两套关系值。

双模式完整规则已核对其全局主题排除条款：叙事/世界仅限人类范畴；动物/兽类、非人类怪物/妖魔鬼怪/非人类智慧种族，以及血腥、粪便、克苏鲁式恐怖等内容被排除。该规则属于最高内容策略，不得由模板、AI 生成、导入、世界演进、NPC 记忆或 UI 任何入口放宽。这里只记录技术实施边界，不复制具体成人描写指令。

## 6. 当前构建验证限制

在干净 R1 副本中本轮实际执行：
- \`npm run typecheck\`：退出码 2，缺少 \`vite/client\` 类型（TS2688）。
- \`npm run build\`：退出码 127，当前环境没有安装 Vite（\`vite: not found\`）。
- R1 压缩包无 package lock（\`package-lock.json\`、\`npm-shrinkwrap.json\`、\`pnpm-lock.yaml\`、\`yarn.lock\` 均未发现）。
- Node v22.16.0 / npm 10.9.2 / 全局 TypeScript 5.8.3；项目要求 TypeScript ~5.6.3、Vite 5.4.11。
- 在隔离的安装探测副本上尝试 npm 安装超过本轮时间限制；offline 模式明确失败 \`ENOTCACHED\`（缺少 \`@google/genai\` 缓存条目）。未产生可供构建的依赖环境。
- 因此完整 typecheck、生产 build、浏览器 UI、真实 IndexedDB、Windows 启动、旧档实机迁移、长周期 Tick soak、AI Provider 实际调用仍未核验。

## 7. 当前阶段判断与接续顺序

- 阶段仍为 PRE-V20.72.0；PRE-01 至 PRE-12 均未 RELEASE_ACCEPTED；V20.72—V20.80 尚未开始验收。
- 不是从零项目：R1 已有 Command、事务、事件日志、保存/恢复、NPC、职业、关系、战斗、功法、势力与 WorldTick 等实现，应复用。
- 下一工程门槛：先将确切 R1 源码快照原样导入独立 GitHub 工作分支并核验文件清单/哈希；再恢复依赖锁定、构建与全量测试证据；之后按 PRE-01 至 PRE-12 拆分最小差异，逐条完成集成、存档、回读、回归和浏览器验证。
- 未经这些门槛，不开始 V20.72.0，也不把候选或文档状态称为正式阶段版本。
