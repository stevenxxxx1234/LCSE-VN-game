> **当前状态纠正（2026-12-23）：** 本文件后续章节包含多个历史快照，部分 GitHub HEAD、main 内容与 R1 导入状态已过时。最新事实以 [REPO_REALITY_2026-12-23.md](./engineering/REPO_REALITY_2026-12-23.md) 为准。当前 R1 完整源码已进入只读分支 `source/r1-v20.73.72.4`；工作分支为 `work/pre-v20.72.0-preparatory-r1`；基础候选 gzip 补丁已定位损坏，候选分支和 PRE 阶段交付均未完成。该状态纠正不把源码导入/CI 配置提交计为游戏功能完成。

# 当前工程状态快照

更新时间：2026-12-23  
当前实际阶段：**V20.72.0 阶段前的预备工程**  
唯一源代码基线：R1 / V20.73.72.4  
最新已核验工作分支 HEAD：`a6fb5fae6e43d5f5b979a5fa9dc3fef5525575fde52f1ef0233f569af23454b8`（当前候选补丁清单与测试边界记录）。此前旧快照中的 HEAD 均已过时。  
状态性质：项目总纲、资料权威、全阶段路线、逐项需求追踪、架构决策、LCSE 转化边界和交付门禁已经建立；代码仍处于候选审计，不是阶段版本验收。

## 1. GitHub 仓库真实状态

仓库：`stevenxxxx1234/LCSE-VN-game`  
默认分支：`main`  
开发分支：`work/pre-v20.72.0-preparatory-r1`

- `main` 仍只有初始 `LICENSE`，没有被用作开发分支。
- 开发分支最新已核验 HEAD：`772848e04ed8a95be492d4f5654e3d69430afb1be524c48a2d60d584f814078d`。该提交之后尚无新的仓库提交。
- 工作分支已建立并提交九份项目治理入口文件：README、项目章程、资料权威登记、V20.72—V20.80 全阶段路线图、总需求追踪矩阵、架构/决策、LCSE 理论—工程转化、发布门禁、当前状态。另有 PRE 审计、源码映射、候选差异审阅和功法设计等工程文档。
- 另有前期工程审计、功法设计、测试补遗和两个候选补丁记录。
- **GitHub 工作分支仍未导入完整 R1 游戏源码树**。目前这是一个已建立治理和需求基线的工程仓库，不是可直接构建的完整游戏仓库。
- 本轮没有把任何候选业务代码写入 GitHub，也没有触碰 `main`。

## 2. 唯一基线与文件完整性

基线文件：`VN-Simulator-V20.73.72.4-R1-Root-Cause-Fixes-Candidate.zip`  
SHA-256：`ca012c5fc0012f5bcd605c119699377d1f90e8642aa2f7ff5ac2fc7e6130ee31`

本轮重新从资料库物化原始压缩包并核验：
- 文件大小：2,923,615 bytes。
- ZIP 条目：1,271。
- ZIP 完整性检查：通过，无损坏条目。
- SHA-256：与项目指定基线完全一致。

R2、R3 只作为比较参考，不能替代/整体合并。原始 R1 ZIP 保持不变。

## 3. 本地源码副本和候选差异

本地工作路径：
- `/mnt/data/work/r1-clean`：从 R1 基线解压并保留的干净副本。
- `/mnt/data/work/r1`：此前中断前的隔离候选工作副本。
- `/mnt/data/work/patches/pre-v20.72.0-r1-candidate.patch`：候选工作副本差异。
- `/mnt/data/work/patches/pre-v20.72-dual-scene-isolation.patch`：双修状态作用域隔离候选。
- `/mnt/data/work/patches/pre-v20.72-indexeddb-test-fixture-v10.patch`：只读 IndexedDB 测试夹具修正。

重要纠正：
- 排除 `.test-build`、`node_modules`、损坏 ZIP 文件名恢复辅助文件后，干净副本与候选副本仍有 **58 个路径差异**（包含修改和新增文件），不是此前记录的 27 个文件。
- 其中涉及功法/潜力与运行等级、NPC 练习/悟道/读书、战斗效果解析、势力学院和图书馆、人物/势力 UI、技能库、版本元数据、测试以及部分其他先前候选修复。
- 这一差异量必须逐文件审阅并按功能拆分。不得整包应用、整包上传或视为已经通过阶段验收。
- 候选副本不等于 GitHub 已提交源码；任何候选功能的代码路径必须重新核对，不能只依据之前的文档记录。

## 4. 当前功法候选语义（必须遵守）

### 用户文档明确的运行规则

七阶功法可由三阶人物学习、持有、装备和选取。新学功法从一阶运行，当前最高只能运行至人物三阶。人物突破到四阶后才能继续提升至四阶。**人物当前等级是运行等阶上限，不是高潜力功法的学习/装备门槛；不能因此把整门功法变成无效。**

精神类功法还受精神等阶限制，当前运行等阶不能高于角色修为等阶、精神等阶和功法潜力等阶中的任一上限。显式的最低修为、悟性、资质、元素、前置功法等资格条件是独立规则，不能与潜力等阶混淆。

### 本地候选内容

- 新增 `potentialTier` 区分功法潜力；保留 `tier` 表示已掌握/当前运行等级。
- 新学潜力等级型功法从运行一阶开始。
- 运行效果按人物当前能力上限投影，不应破坏存档里较高的历史潜力/掌握记录。
- 精神相关技能同时考虑修为和精神上限。
- 引入了初步熟练度规则、技能使用次数幂等计数、四境界与超然境。
- 新增统一功法库定义/引用/编辑候选和 UI。
- 双修效果从普通被动成长投影隔离的实验仍需核实实际双修场景结算调用；不能声称完整双修场景闭环已经完成。

### 目前重新执行通过的功法候选专项测试

- `test:v385-technique-potential-runtime`
- `test:v386-technique-library`
- `test:v386-technique-library-source-guards`

这三项在当前隔离候选副本通过。它们只代表相应专项测试通过，不代表整套功法系统或游戏已验收。仍需检查旧存档、战斗、人物 UI、悟道、NPC 训练、势力典籍、双修场景、Readback 和回滚。

## 5. 当前源码测试规模与真实证据

以当前候选副本 `package.json` 统计：
- `test:v*` 命名脚本：184 项。
- 全部 `test:*` 脚本入口：190 项。
- `npm test` 串行聚合命令直接编排：111 个 `npm run test:*` 任务。

证据状态：
- `/mnt/data/work/test-batches` 内存在 112 份测试日志；这些日志混合了初次执行、修复前失败、后续专项复测和不含显式 PASS 字样的任务输出，**不能用日志文件数或先前摘要推断 184 项全部通过**。
- 先前修正过 V213 分类期望、V220/V242 版本表达、V228 存档导入源码断言、V249 SemVer 断言和 V306/V308/V311/V314 只读测试夹具；部分早期日志记录的是修正前失败，不能被当前通过状态覆盖。
- `npm test` 串行聚合在本次环境约 300 秒执行上限处中止，曾在 `test:v255c-payroll-integration` 附近停止。不能标记为聚合完成。
- 完整 TypeScript 检查仍因环境缺少 `vite/client` 类型而未认证。
- 生产构建仍因 Vite 依赖缺失而未认证。
- 干净安装曾遇到 DNS `EAI_AGAIN registry.npmjs.org`；R1 没有可确认的 npm lockfile。
- 未认证：真实浏览器 E2E、真实 IndexedDB、Windows E2E、旧存档实机迁移、长跨度巡航等价性/压力、长期世界 Tick/NPC autonomy soak 和性能门槛。

后续测试报告必须通过重新执行和记录退出码更新，不继承早期日志的结论。

## 6. 资料与阶段要求恢复进度

以下资料均在资料库“游戏更新与制作”内核验：
- G1：`VN Simulator — LCSE 结构约束驱动的优化工程顺序表`。
- G2：`VN Simulator — LCSE 核心技术转化应用详解及补充`。
- G3：`VN_Simulator_LCSE_Core_Technical_Implementation_Detail_V1.0`。
- G4：`VN_Simulator_LCSE_Virtual_World_Architecture_V2.0`。
- G5：`VN Simulator V20.72.0—V20.80.0 阶段详细内容扩展`。
- 最高规则：`双模式完整规则`。
- 理论来源：`爱与存在——逻辑迫使性结构存在论 V1.0` 指定章节。
- 参考代码：`LCSE_Middleware_V5.0_GA_BASELINE_CANDIDATE_DEV_0.17.0`。
- R1 唯一源基线，R2/R3 只作差异参考。

阶段扩展文档的第一内容顺序已经写入 `docs/ROADMAP_V20_72_0_TO_V20_80_0.md`：
- 第三部分：V20.72.0 前预备工程，PRE-01 至 PRE-12。
- 第三部分之后依次：V20.72.0（3.1–3.10）、V20.73.0（4.1–4.7）、V20.74.0（5.1–5.6）、V20.75.0（6.1–6.6）、V20.76.0（7.1–7.9）、V20.77.0（8.1–8.13）、V20.78.0（9.1–9.16）、V20.79.0（10.1–10.10）、V20.80.0（11.1–11.9）。
- 继续执行第十二部分 LCSE 应用边界、第十三部分工程依赖、第十四部分统一验收和第十五部分最终完成标准。
- **目前没有任何一个上述路线阶段被标记 RELEASE_ACCEPTED。**

## 8. 当前工程判断

当前不是从零开发，也不是进入 V20.72.0：
- R1 已经有不少命令、事务、事件、存档、归档、NPC work/job、关系、战斗、功法和 LCSE 模块，应先逐项复用/补足。
- 部分预备工程领域已有实现，但没有逐项完成“设计要求—代码路径—测试—真实运行—存档兼容”的完整闭环，因此仍属于未验收。
- 本阶段第一工作是逐项完成 PRE-01 至 PRE-12 并保留既有流程；不能跳到 V20.72.0 的新功能开发。
- 任何代码修改都必须先有具体 PRE 编号、来源条目、调用链、状态权威、保存/迁移影响和保护性测试。

## 9. R1 预备工程源码映射进度

- 已新增 `docs/engineering/R1_PREPARATORY_SOURCE_TO_REQUIREMENT_MAP.md`，按 PRE-01 至 PRE-12 逐项记录 R1 真实文件、函数和调用链，以及实现基础/未闭环差距。
- 已确认 Player/NPC 能力学习、NPC 读书/悟道/练习、势力课程、效果投影、战斗执行都读取同一旧 AbilityRecord.tier 语义；功法运行级别和书籍潜力存在跨域耦合。
- 已确认 R1 有 NPC 求职/雇主审核/雇佣事务基础，但 PRE-10 的玩家多轮面试流程未证实。
- 已确认 R1 有 WorldTick、最多 10 年单次时间推进和 Story Archive Generation/Cursor/索引/压缩/原子 manifest 能力；长跨度等价性、实机故障恢复与世界槽位导入导出仍未验收。
- 当前没有开始新的领域代码改动。

## 10. 下一步执行顺序

1. 完成阶段扩展文档的精确需求追踪登记，所有阶段需求均能对应到源码章节和验收条件。
2. 逐文件审阅 58 个本地候选差异，先修正文档中与实际代码不一致的结论；任何候选不合格则保留干净 R1 版本。
3. 为 184 个测试脚本建立重新执行状态/退出码清单，并按时间拆批验证；单测、聚合、完整构建和真实运行分别记录。
4. 明确 GitHub 完整 R1 源码树的导入方式并验证路径/内容哈希；导入前不把文档仓库称作游戏代码仓库。
5. PRE-01 至 PRE-12 按依赖逐项完成、独立回归和验收；全部通过后才开始 V20.72.0。


## 11. 本次恢复核验补充

- 最新工作分支 HEAD 已重新从 GitHub 分支 API 与 commit history 核验为 `772848e04ed8a95be492d4f5654e3d69430afb1be524c48a2d60d584f814078d`；不能沿用早期快照中的 `602aab...`。
- `main` 仍停留在初始 LICENSE 提交 `e6c9a085861e43e7f9871f45ef429711f18a555f18adece3bb81692a60a4e16b`，本项目尚未向 main 写入。
- 当前 GitHub 工作分支的树包含项目治理文件、技术/阶段规划、审计及候选 patch 记录；**仍无完整 R1 应用源码**。
- 已核验项目总纲、全阶段路线、PRE 12 项详细要求、V20.72–V20.80 九阶段及第十二至十五部分要求已有仓库文档承载，不应重复创建；后续应将它们作为唯一需求追踪入口持续维护。
- 阶段当前仍为 PRE-V20.72.0。PRE-01 至 PRE-12 均未 RELEASE_ACCEPTED；V20.72–V20.80 全部尚未开始/验收。
- 功法潜力/运行/熟练度合同已明确高潜力功法允许低阶人物学习/持有/装备/选择；R1 现有 Growth/Combat 数值公式已从拟议训练进度公式中区分，候选平衡系数尚未接受。


## 12. 2026-12-23 恢复核验补记

- 当前工作分支实际 HEAD 已由本轮重新核验为 \`772848e04ed8a95be492d4f5654e3d69430afb1be524c48a2d60d584f814078d\`；此前本文件中的 \`955845...\` 已由后续两次文档提交推进，不能再作为当前 HEAD。
- R1/R2/R3 压缩包重新计算 SHA-256 并通过 ZIP 完整性检查；R1 仍是唯一源码基线，R2/R3 仅作候选对比。
- 本轮对 R1 干净副本重新执行全局内容策略、单一关系、关系语义、双模式、NPC 悟道/修炼/书籍研修、精神修为、势力成员退出等定向回归；另执行关系生命周期 V274–V295 专项。V280 原源码守卫引用旧注释格式；隔离验证副本中仅修正了测试断言以匹配仍存在的关系字段排除分支，没有修改生产源码。
- R2/R3 的相关专项对比测试重新执行通过；它们仍未满足完整功法进度模型、统一功法库、双修场景结算、完整浏览器/存档验收。
- 关系方向数值和关系标签当前仍是 Character 字段与 RelationEdge 双份持久化表示，V274 标记为 \`DUAL_PERSISTED_UNRESOLVED\`；不得将它描述为单一权威存储已完全实现，也不得未经迁移设计直接删除任一侧。
- R1 的项目级 typecheck 和 Vite build 本轮实际无法通过：缺失 \`vite/client\` 类型与 Vite 可执行文件；压缩包没有 lockfile，依赖安装探测因超时/离线缓存缺项未完成。
- GitHub 工作分支仍未包含完整游戏源码树，main 未改动。阶段维持 PRE-V20.72.0，PRE-01 至 PRE-12 均未 RELEASE_ACCEPTED。

详细测试命令、候选差异、源码状态和未验证边界见 \`docs/engineering/RECOVERY_VALIDATION_2026-12-23.md\`。


## 13. Historical patch recovery and archive chronology

- The user-specified R1 V20.73.72.4 remains the only recoverable current code baseline. Earlier V20.72.1 job-application and V20.73.72.1 employer-review packages were separately CRC-checked and their own acceptance documents reviewed; V20.73.72.1 explicitly remains candidate-only and did not implement actual interview attendance/final hire.
- A prior engineering register records a 59-path candidate patch at \`/mnt/data/work/patches/pre-v20.72.0-r1-candidate-current.patch\`, SHA-256 \`e324f0256837df7e0bec726880bce37a42366ac086bc1ae5d2503d062d193102\`. That patch/worktree is absent from the current session and Library lookup; the register says it was still under review and not accepted. Do not claim it is restored or rebuild it from summaries. R1 stays the source baseline until the exact patch is recovered and hash-verified.
- Version mapping needs explicit release resolution: R1 archive filename says V20.73.72.4 and package.json says 20.73.72+4, but VERSION and APP_VERSION remain 20.73.72.1. Preserve these values until a dedicated release-version decision is made; do not silently alter version identifiers in feature work.
- Detailed evidence and ordered PRE-01..PRE-12 closure dependencies are in \`docs/engineering/RECOVERY_VALIDATION_2026-12-23.md\`, sections 8–9.



## 14. Selective R1 root-fix candidate — local only, not yet imported

- A local isolated R1 worktree now contains a narrow candidate patch with commits `b055a8b`, `51c8ccc`, `d100748`; local HEAD `d1007488409033a3b7a8c08af8fd0492d669ef27`.
- Candidate patch: `R1-Selective-NPC-Insight-Faction-Course-Root-Fixes.patch`; SHA-256 `03229b87ac962c4babe3eb1757ca5c721cf987e1e58acd476ec74315b02792b2`.
- It ports R2's effect-aware NPC insight duplicate identity and faction course re-study roots, plus bounded readback/eligibility guards. It deliberately excludes the R2 CharacterScreen/FactionScreen/FactionOrganizationEditor changes implicated by the reported character-panel blue-screen concern.
- Nineteen focused test scripts passed in the local patched R1 worktree; a second clean R1 worktree successfully applied the patch and re-passed four critical tests. Full build/runtime remains blocked by missing Vite and no lockfile.
- The local patch is not in GitHub yet because the current session cannot resolve github.com from the container and the GitHub connector cannot bulk import a local source tree. This branch entry documents the local candidate; it does not represent a GitHub source commit.
- GitHub Issues are disabled for this repository (GitHub API returned HTTP 410), so current project tracking continues through the roadmap, requirement matrix and versioned engineering records until an issue board is enabled.
- No PRE phase is accepted by this candidate. Real-browser persistence, old-save migration, full build, full aggregate tests and all release gates remain outstanding. See `docs/engineering/R1_SELECTIVE_ROOT_FIXES_REVIEW_2026-12-23.md`.



## 15. PRE-02 second full R1 consumer audit

- The R1 technique-rank source-to-consumer audit is now recorded in \`docs/engineering/PRE_V20_72_TECHNIQUE_POTENTIAL_RUNTIME_MASTERY_CONTRACT.md\` sections 7–9.
- Confirmed central hydration: \`stores/useCharacterStore.ts::sanitizeAndCalculateStats\` passes every Character skill through \`normalizeAbilityList\`; this is the canonical additive legacy normalization boundary.
- Confirmed definition path: \`resolveBookAbility\` keeps \`bookTier\` as a distinct source value, but \`toAbilityRecord\` writes \`max(existing.tier, bookTier)\` into attained \`tier\`. Faction academy has the same write behavior.
- Confirmed eligibility coupling: \`validateAbilityLearning\` currently makes generic enlightenment and cultivation gates depend on \`ability.tier\`; PRE-02 must make authored minimums explicit and preserve non-technique/legacy semantics.
- Confirmed runtime coupling: player/NPC training both use cultivation tier for all categories; NPC spirit practice currently has no spirit-tier contract snapshot. Technique effect projection and combat attack multiplier also consume stored \`tier\`/profile without current Character rank cap.
- Confirmed active-use data source: successful combat and \`useAbility\` mutations increment \`AbilityRecord.uses\`; there is no training-credit watermark, so PRE-02 needs an atomic \`creditedUseCount\` to prevent repeated rewards.
- Confirmed scope quarantine: career skills and legacy \`combat\` skill tier are used by hiring/job qualification; the new potential/runtime split must only cover \`technique\`, \`spirit_technique\`, and \`secret_art\`.
- The design contract records additive fields and legacy policy: potentialTier, progressionModelVersion, masteryRealm, creditedUseCount and optional explicit minimum enlightenment. Runtime projection is capped without mutating saved records. No save version bump is authorized at this point.
- Current state: **PRE-02 SOURCE AUDIT / CONTRACT COMPLETE; IMPLEMENTATION NOT STARTED; NOT RELEASE ACCEPTED.** This is not completion of PRE-02. Continue with a focused V2 schema/migration implementation and all affected consumers only after the source-import/build baseline is restored.


## 16. Fresh source recovery and R1 baseline verification — 2026-12-23

This section supersedes earlier branch-head and local-worktree snapshots where they differ.

- At the start of the fresh recovery pass, the working ref HEAD was `adc5f5cafb3a4cc5c38f6734f9f23eb5401cc3a6e1521a7424340cbce05d7ae0`; its recursive tree contained 26 entries and no game source code. The branch remains a governance/documentation tree, not a runnable game repository. `main` remains untouched.
- The exact user-designated R1 archive was rematerialized and reverified: SHA-256 `ca012c5fc0012f5bcd605c119699377d1f90e8642aa2f7ff5ac2fc7e6130ee31`; 1,271 ZIP entries; CRC/integrity passed; 1,248 ordinary files safely extracted. Two malformed overlong non-source batch-file names were excluded from extraction.
- R1 contains no package lock. Its package version is `20.73.72+4`, while `VERSION` remains `20.73.72.1`; preserve this discrepancy until an explicit release-version decision.
- A fresh R1 code search found no `potentialTier`, `progressionModelVersion`, `creditedUseCount`, `TECHNIQUE_PROGRESSION_RULESET_V2`, or AbilityRecord technique `masteryRealm`. The `masteryRealm` fields found belong to the separate battle-skill progression model. The V2 progression statements in the previous chat are not verified in the currently recovered source and are not treated as implemented.
- Targeted R1 tests freshly executed: 15 PASS (V235, V236, V238, V239, V335–V342, V360, V371, V384); V213 FAILS on the pre-existing assertion at tests/v213-domain.test.mjs:88 because its expected category list omits the existing `元素能量防御` category. This is a baseline test fixture mismatch, not a production-code change.
- `npm run typecheck` fails with TS2688 missing `vite/client`; `npm run build` fails because Vite is not installed. Dependency installation timed out. Full browser, IndexedDB, Windows and long-horizon runtime validation remain unavailable.
- The earlier local selective-root-fix and 59-path candidate worktrees/patches are not present in this fresh runtime. Their historical review records remain useful evidence but are not active source changes and must not be described as restored or committed.
- Detailed evidence: `docs/engineering/R1_SOURCE_RECOVERY_CHECKPOINT_2026-12-23.md`.
- Current engineering state: **R1 recovered locally; GitHub source import still blocked; PRE-V20.72.0; PRE-01..PRE-12 not RELEASE_ACCEPTED; no phase release.**


## 17. Selective R1 candidate patchset committed as a GitHub artifact — 2026-12-23

- Added the compressed patchset at `docs/engineering/patches/R1-PRE-V20.72-Selective-Candidate.patch.gz`; GitHub commit `124b6d5e831cc921284911842fd68b1dfba70e55835ab9021cc66057ed0470d4`, blob SHA `67060a6790b6ee93e2ee86d9f5088817cfbaa9cf4db3d3841fcb9ef0ee4ccbb9`.
- Added its application and verification manifest at `docs/engineering/R1_SELECTIVE_CANDIDATE_PATCHSET_2026-12-23.md`.
- The raw patch SHA-256 is `d283f209115db430110c706de09ef647c46d7b30080021b6f094ce34d07b1619`; compressed SHA-256 is `880ec272fc33c628fc087b0560d3ac0a586b253a66bf9b7ddf582463c520417e`. It is bound to the exact R1 archive SHA in section 16.
- The patch contains selective R2 NPC-insight/faction-course root fixes, dual-scene passive-effect isolation, correction of stale V213 test expectations, and closure of missing global content-policy terms plus the visible old-road wording.
- It deliberately excludes R2 CharacterScreen/FactionScreen/FactionOrganizationEditor UI refactors, actionHandler/mode dispatch, relationship stores, Character identity, combat/scene entry flow and save migration.
- Replayed on a second clean R1 extraction. 17 focused tests and 14 protected regressions passed (31 distinct scripts total); V372 passed after an environment-only link to the already installed global TypeScript package. Six changed TypeScript modules passed transpile diagnostics.
- Full `npm test` (188 test scripts) was not run. Full typecheck and Vite build remain blocked by missing dependencies; no browser/Windows runtime release verification is claimed.
- PRE-01..PRE-12 remain NOT_ACCEPTED. The dual-scene resolver still has no verified production settlement caller; female dual main-heart authoring remains blocked pending full end-to-end gates. PRE-02 potential/runtime/mastery code is not implemented in the recovered R1 tree.
- Added `docs/REPOSITORY_STRUCTURE_AND_SOURCE_IMPORT_PLAN.md` to govern source import, branch policy, code layout, engine-independent architecture, review and release evidence.
- Current status: **CANDIDATE PATCHSET COMMITTED TO GITHUB / FULL SOURCE IMPORT STILL BLOCKED / PRE-V20.72.0 / NO RELEASE ACCEPTED**.


### 17.1 Candidate revision 2 delta and final transaction checks

- Added incremental patch asset `docs/engineering/patches/R1-PRE-V20.72-Selective-Candidate-v2-delta.patch.gz` (commit `a93e18b4f88180d3b9d7d16462a6fc0ef5f8e1e03197a3d57c978cc838de6c06`, blob `eb8bdceb1d479da13d085c2efeb525163230f95b4630f7343f9d1c1e7db4e8e4`).
- The delta closes player/NPC insight identity readback for effect-kind and killing damage/affinity, adds faction-course ability/source/enrollment/quota/currency/ledger readback before transaction success, replaces an unsafe any-cast with the canonical effect-kind resolver, and safely migrates only the deprecated 道路 label to 街道.
- Delta replayed on the v1-patched R1 worktree; all 15 touched source/test/config files match the final candidate byte-for-byte.
- After these final changes, all 17 focused scripts and 14 protected regression scripts passed again. Seven changed TypeScript modules passed transpile diagnostics. Selected strict service diagnostics are identical to baseline (653 existing diagnostics; zero new diagnostic keys).
- Full npm typecheck/build remain blocked by missing Vite dependencies; no release claim is made.


## 18. Reproducible R1 source import path established — 2026-12-23

- Added scripts/import_r1_baseline.py. It validates the exact archive SHA, package version 20.73.72+4 and VERSION 20.73.72.1; safely reads GBK ZIP filenames; imports all 1,250 archive entries; preserves the current project README; stores the archive README as legacy evidence; maps only filesystem-unsafe long filename components to deterministic paths; and emits a per-file SHA-256 manifest plus report.
- Tested the importer against the actual R1 ZIP in isolated temporary destinations. Dry-run passed; full import wrote 1,250 entries; all 1,250 file hashes matched the manifest; three path mappings were documented (archive README plus two oversized/legacy path cases). Existing project README preservation was verified.
- Added .github/workflows/import-r1-source.yml and incoming/README.md. After the user uploads the exact ZIP to incoming/, the workflow verifies it and creates a dedicated source/r1-v20.73.72.4 branch. It does not alter main or the active governance branch and does not claim build/runtime acceptance.
- This solves the bulk source-import handoff without pretending the source tree is already present in GitHub. The archive itself is not stored in the resulting source branch.
- Before any import workflow run, the uploaded archive must remain the exact hash and must not contain secrets, saves or personal configuration. A source scan of the current R1 archive found no credential-like value; the only bearer-looking string was the intentional test placeholder test-key-never-used-for-network.
- Current state remains PRE-V20.72.0 preparation; no V20.72 stage release exists.


## 19. PRE-01 technique defense channel root fix — 2026-12-23

- Source audit found that 元素能量防御 was incorrectly stored/projected as physical external defense, while ENERGY damage used internal resistance. This collapsed three distinct defense domains (body, mental, elemental-energy) into two.
- Added v3 incremental candidate patch: docs/engineering/patches/R1-PRE-V20.72-Selective-Candidate-v3-energy-defense.patch.gz (commit 9422708e77f5bc1d7ab77d23754f5152f71e81e22c447d776c916b21b4f15e74; blob 438ff6b0ad6ddc23acb7d1e6ee2383c6b793ad80673ac2bbd27dbec4534ea7a3).
- Adds elementalDefenseBonusBps and effect schema version 2 while keeping TECHNIQUE_RULESET_V1 coefficients unchanged. CombatStats has optional energy-resistance fields; no explicit energy defense means the old internal-resistance baseline is preserved. The combat resolver selects the distinct energy resistance for ENERGY damage.
- Legacy V1 energy-defense profiles that stored externalDefenseBonusBps are projected to the energy channel, not physical defense, without rewriting the saved profile. The general amplification profile is unchanged.
- test:v335 verifies new profile, legacy adapter, physical/internal non-leakage, numeric projection and actual physical/energy/mental damage calculation. v335 passed on both the final candidate and clean v2 replay with v3 applied.
- Additional post-change tests passed: v239 dual-mode preservation, v336, v337, v338, v339, v340, v341, v342, v360, v239 faction admission and v385.
- Ten changed TypeScript files passed transpile diagnostics. Selected strict service diagnostics remain identical to R1 (653 existing, zero new).
- This closes one PRE-01 root issue only. The full technique category/mode registry, rarity templates, descriptions, unified library and all other PRE requirements remain open. PRE-01 is still NOT_ACCEPTED.


## 20. Version-axis reconciliation and full-suite test-harness correction

- The exact R1 archive has package.json `20.73.72+4`, while `VERSION` and `APP_VERSION` are both `20.73.72.1`. The archive label is V20.73.72.4-R1. These are separate axes, not a reason to silently rewrite the app-visible version.
- Updated the V20.20 source-boundary test to assert VERSION equals APP_VERSION, the package SemVer base equals the first three app-version components, and numeric build metadata exists. It no longer incorrectly requires string equality between four-part game version and package build metadata.
- Updated the V20.12 positive life-profession fixture from prohibited cooking to non-animal textile craft; production policy remains unchanged.
- Added the version crosswalk document and link in README.
- test:v212-domain, test:v216-source-audit, test:v217-contracts and test:v220-p1-write-boundary now pass individually after these fixture/contract corrections.
- The aggregate npm test is being rerun from the beginning. Its prior attempt exposed only the stale V20.12 positive fixture, protected-file hash expectations for the additive types.ts change, and the incorrect V20.20 version equality assertion; those are now reconciled without relaxing production invariants.


## 21. Aggregate test follow-up — v4 harness corrections

- Added v4 patch delta `R1-PRE-V20.72-Selective-Candidate-v4-test-and-version-delta.patch.gz` (commit `2bb16dd8093de8abb9f7b8e133ad148d9d9a0525ead92e77bdfa642eb9305e09`; blob `4fb2229859697991677cf87e66de568439b0c31e0b2d445052aa7332bad5d746`).
- Full-suite run exposed a stale positive fixture containing prohibited cooking content, old protected-file hash expectations after the additive optional CombatStats type extension, and a V20.20 test that incorrectly equated four-part game version with npm SemVer build metadata.
- Corrected only test fixtures/guards and added version-axis errata; production world-content policy, VERSION and APP_VERSION remain unchanged.
- Clean v3 replay plus v4 delta matched the final candidate byte-for-byte across all five changed files. test:v212, v216 source audit, v217 contracts and v220 write-boundary passed on that replay.
- The aggregate `npm test` is being rerun from the beginning against the v4 final candidate. It is not yet marked PASS.


## 22. Full-suite V20.28 save-import guard reconciliation

- The v4 aggregate run reached V20.28 and exposed a stale source guard that searched for the low-level IndexedDB writer inside importFullSave, although the actual write is encapsulated by commitStoryArchiveActivation.
- Read-only inspection confirmed validateSaveBundle(parsed) executes before commitStoryArchiveActivation(activation, ..., writes); the production transaction order is already correct.
- Added v5 test-only delta `R1-PRE-V20.72-Selective-Candidate-v5-save-preflight-guard.patch.gz` (commit `f030164d0d3a0131f4bc4674c30d0908b906c834caf47b54e385e8db76e0bd64`; blob `2e555ef4c408b42682441d579e66519ee100c44df9bcf328896c7d87df772731`).
- Confirmed the stale guard also fails on untouched R1; corrected it to assert the actual authoritative commit boundary. test:v228-p1a-save-preflight now passes on the final candidate and clean v4+v5 replay.
- No production save/import code was modified. The aggregate npm test is being rerun from the beginning after this correction.


## 23. Git branch checkpoint

- Governance/engineering branch: `work/pre-v20.72.0-preparatory-r1`
- Current work-branch head at checkpoint: `db1a247e880ee7dcb1772823eecc18917aaa567b92431a7914d504d9f5baf4db`
- main ref at checkpoint: `e6c9a085861e43e7f9871f45ef429711f18a555f18adece3bb81692a60a4e16b`
- Source baseline branch `source/r1-v20.73.72.4` is not yet created; it is created only by the verified import workflow after the exact archive is uploaded.
- No code has been merged into main; all current work is isolated to the governance branch and local R1 patch candidate.


## 24. Source-import workflow trigger hardening

- The R1 import workflow now triggers automatically on a push to `work/pre-v20.72.0-preparatory-r1` that adds an `incoming/*.zip` file. Manual dispatch remains configured where available.
- This avoids relying exclusively on workflow_dispatch, which may not be exposed for a workflow that has not been merged to the repository's default branch.
- The workflow still imports only the exact expected archive, creates the isolated `source/r1-v20.73.72.4` branch and leaves main untouched.
- The archive is removed from the source branch's final tree but remains in the work-branch upload commit history. This is explicitly documented; no archive has been uploaded yet.


## 25. V20.45 launcher version guard reconciliation

- The aggregate v5 run reached V20.45 and found another baseline-stale assertion equating package.json version with the four-part app VERSION.
- Confirmed the same assertion fails on untouched R1. Updated only the launcher test to enforce the established version crosswalk: app VERSION equals APP_VERSION; package SemVer base matches the first three components; numeric build metadata remains separate.
- Added v6 test-only patch `R1-PRE-V20.72-Selective-Candidate-v6-version-guard.patch.gz` (commit `8b714ff6c0988fa378e17419398c8ec06098376bd8b264a83d270324b925deed`; blob `a00f8eca74f0e69c748041bc7b8a24e18f2da67454302cc59ecf30c6f0eb27d9`).
- test:v242-launcher passed on final candidate and clean v5+v6 replay. No production launcher/version code changed.
- The full aggregate npm test is rerunning after the correction; no aggregate PASS is claimed yet.


## 26. 2026-12-23 session recovery, source revalidation and V7 test guard

### Repository truth at this checkpoint

- Work branch: `work/pre-v20.72.0-preparatory-r1`
- Current work-branch HEAD before this status update: `a6fb5fae6e43d5f5b979a5fa9dc3fef5525575fde52f1ef0233f569af23454b8`
- `main` remains `e6c9a085861e43e7f9871f45ef429711f18a555f18adece3bb81692a60a4e16b`.
- The GitHub tree contains project governance documents, source-import tooling, and compressed R1 candidate patch artifacts. It still does **not** contain the full 1,250-file R1 application source tree.
- The import workflow file exists in the branch, but no Actions run is visible for this branch and the workflow API read returned 404. Do not claim the workflow has run or that the source baseline branch exists.

### Exact R1 archive recovered in the current working container

- Materialized the exact R1 ZIP from Library folder `游戏更新与制作`.
- SHA-256 rechecked: `ca012c5fc0012f5bcd605c119699377d1f90e8642aa2f7ff5ac2fc7e6130ee31`.
- Size: 2,923,615 bytes; ZIP integrity check passed; 1,271 ZIP entries, including directory entries.
- Safely extracted 1,250 files using Python 3.11 ZIP GBK filename decoding and the same documented path policy (archive README retained under docs/legacy; overlong path components mapped deterministically). The local extraction is at `/mnt/data/r1-source` in this session only; it is not a GitHub branch.
- Confirmed package.json `20.73.72+4`, `VERSION` `20.73.72.1`, and `domain/version.ts::APP_VERSION` `20.73.72.1`. These version axes remain separate.

### Fresh R1 baseline verification

After applying only the v6 test-guard delta locally (no v1–v5 production candidate code was applied to this local baseline), 19 focused R1 tests passed:

`v212-domain`, `v235-global-content-policy`, `v239-faction-admission`, `v239-ui-regressions`, `v239-dual-mode-preservation`, `v242-launcher`, `v335-technique-runtime`, `v338-npc-insight-rules`, `v356-npc-job-search`, `v357-npc-job-application`, `v358-faction-organization-repair`, `v360-spirit-progression`, `v363-startup-recovery-safety`, `v364-startup-single-flight`, `v375-story-archive-generations`, `v376-lcse-l0-authoritative-boundary`, `v382-legacy-idb-archive-object-compatibility`, `v383-persistent-storage-legacy-object-runtime`, and `v384-ability-service-store-api`.

The unmodified R1 baseline test harness also exposed stale expectations:
- `v213-domain`: test taxonomy omits the already-existing 元素能量防御 subcategory.
- `v220-p1-write-boundary`: test equates four-part VERSION with package SemVer/build metadata.
- `v228-p1a-save-preflight`: test looks for a low-level IDB write in the wrong function instead of checking the actual commitStoryArchiveActivation boundary.
- `v249-regression`: test rejects the valid R1 SemVer build metadata `20.73.72+4`.
- `v242-launcher` failed before applying v6; after applying the v6 test-only delta it passed.

A full `npm test` attempt reached the V20.13 test entry and exceeded the 300-second tool limit; it did not complete and is not a PASS. The 19 focused tests above were rerun individually and all passed. Project-wide `npm run typecheck` still fails because `vite/client` types are not installed; `npm run build` fails because the Vite executable is not installed. No browser, Windows or long-horizon runtime verification is claimed.

### V7 correction committed to the engineering branch

- Added `docs/engineering/patches/R1-PRE-V20.72-Selective-Candidate-v7-v249-version-guard.patch.gz`.
- Commit: `cf845229dcf994f84de67783628f289a7f0287e65fe8f58439162dd1935835c7`; blob: `66f381d3d36a1580020081988a2830e8302b690eb40614ace79d5aeb0e2d80c7`.
- Raw patch SHA-256: `2ef6a9cf5925e728e076511c081c857dc82100d7e998d3bf819ba4efc501d6ae`; gzip SHA-256: `06c501d35d84733e34839109c9fc677c54cbda37a49b6d7730b7a4488a9607c3`.
- The patch changes only `tests/v249-target-video-template-regression.test.mjs`: accept valid SemVer prerelease/build metadata, validate the package core against the first three VERSION components, and validate APP_VERSION against VERSION.
- `test:v249-regression` failed on untouched R1 only at the stale package-version regex; it passed after the V7 test-only correction.
- The candidate patch manifest was updated to include V7 and the additional test path.

### Engineering decision

- Do not start V20.72.0 or label PRE accepted. PRE-01 remains open; PRE-02 and PRE-03 still require a full consumer migration and unified library; PRE-04 dual-scene settlement still has no verified production caller; PRE-05 through PRE-12 remain unaccepted.
- Do not port the older 59-path candidate from memory. It is not present in this session and has no recovered, hash-verified artifact.
- The next source-dependent engineering action is to synchronize the exact R1 source tree into the GitHub repository's dedicated `source/r1-v20.73.72.4` branch, then apply/replay the v1–v7 patch chain in a clean candidate branch and run the full verification batches. The current connector exposes text/blob writes but no direct local-file/binary ZIP upload action; therefore this session has not yet transferred the 2.9 MB Library archive to GitHub. Do not pretend that source import has completed.


## 27. R1 test inventory execution and V8 provenance fixture correction

### Current R1 test inventory

- `package.json` contains 187 scripts whose names start with `test:`, while the aggregate `npm test` command references 107 of them. The remaining 80 scripts are not part of the aggregate command; they require a separate inventory before claiming full project coverage.
- All 107 scripts referenced by `npm test` were executed individually in their aggregate order against the recovered R1 source tree, with the test-only baseline corrections documented in v4–v8. All 107 completed successfully.
- The v365 runtime test initially failed because the source archive has no installed local TypeScript package. It passed after an environment-only symlink to the already-installed global TypeScript package; no tracked source or package manifest was changed.
- A single `npm test` aggregate invocation previously exceeded the 300-second tool limit after the early V20.13 entry. It is not reported as a completed aggregate PASS. The individual script evidence is complete for the 107 commands in the aggregate definition.
- Project-wide `npm run typecheck` remains blocked by missing `vite/client` type definitions; `npm run build` remains blocked because the Vite executable is not installed. No browser/IndexedDB UI, Windows packaging/startup, or long-horizon runtime acceptance is claimed.

### Test-only baseline correction chain

- V4-equivalent local corrections: the V20.12 positive fixture now uses non-animal textile craft; V20.13 expected taxonomy matches the actual R1 technique/spirit/secret-art catalog; V20.20 validates the separate app-version/npm-SemVer crosswalk.
- V5-equivalent local correction: V20.28 checks the real `validateSaveBundle(parsed)` → `commitStoryArchiveActivation(...)` preflight/commit boundary rather than searching for an encapsulated low-level IndexedDB writer in the wrong function.
- V6/V7 test-only corrections are represented by their committed patch artifacts.
- V8 aligns the V306/V308 read-only provenance fixtures with the current v10 IndexedDB authority; v9 remains the explicit legacy source, not the current database.

### V8 artifact and evidence

- Asset: `docs/engineering/patches/R1-PRE-V20.72-Selective-Candidate-v8-persisted-db-test-guards.patch.gz`
- Git commit: `5f669d7de71d073a74a83f6a9e48dcd4c86f0f621ffbe9590ff13d91b486a999`
- Blob SHA: `8a9025b0562cce1a67acb6df5bfdd2c30db4142164d08a081d1b295135319b3e`
- Raw patch SHA-256: `4ca251d3cee9793c164c405bb67da9e80ff13f8e5d09150cc3bb2aa5a8813b73`
- Gzip SHA-256: `7ffbe2db5f953c6ac6d0c544e54679ff08a7c27f662c5db190963d993ec4e267`
- Raw size 1,380 bytes; gzip size 473 bytes; two test files only.
- `test:v306-persisted-provenance-resolver` and `test:v308-profession-hire-runtime-isolation` both passed after the fixture-only v10 correction.

### Next engineering gate

Before any PRE-01 acceptance or V20.72.0 work:
1. Transfer/import the exact R1 source tree into the dedicated source branch and replay v1–v8 on a clean extraction.
2. Audit the 80 non-aggregate test scripts and classify each as current regression, superseded historical test, manual/browser integration, or broken/stale; do not silently omit them.
3. Restore the full candidate source patch locally and run the same 107-script aggregate coverage against the candidate, plus the relevant non-aggregate PRE tests.
4. Complete the missing PRE-01 category/mode/rarity/template registry and only then PRE-02/03. Do not treat test-harness cleanup as feature completion.


## 28. Complete 187-script R1 coverage and v9–v11 source-guard corrections

- Added the full coverage audit at `docs/engineering/R1_TEST_COVERAGE_AUDIT_2026-12-23.md` and linked it from README.
- R1 `package.json` contains 187 `test:*` scripts: 107 referenced by `npm test`, plus 80 omitted from the aggregate. All 187 were executed individually. After the documented test-only guard corrections, every one passed.
- The aggregate `npm test` command itself did not complete within the 300-second execution limit; therefore no single-process aggregate PASS is claimed.
- The non-aggregate audit found stale source guards in V257/V262 (actual `acquireSaveBarrier` + `commitStoryArchiveActivation`), V280 (direct `continue` exclusion for affinity/relationship profile fields), V296 (IndexedDB authority and best-effort localStorage mirror semantics), and V311/V314 (current database is v10; v9 is legacy). These were corrected in test files only and passed.
- V9 artifact: `R1-PRE-V20.72-Selective-Candidate-v9-save-restore-test-guards.patch.gz`; commit `595c85ffd7a1b7b01e6cb213fbe2f360b75252d3d9f92724b22ac99f528eac4e`.
- V10 artifact: `R1-PRE-V20.72-Selective-Candidate-v10-relationship-and-persistence-guards.patch.gz`; commit `02a08ddb9a937fe0779eab027b1fb8dc2c505e7514e39326328f57a15f6abe27`.
- V11 artifact: `R1-PRE-V20.72-Selective-Candidate-v11-persisted-provenance-wrapper-guards.patch.gz`; commit `dfc46c582d4005bc85e7e3ef012885045d62d0dbdec8355498d8e6b064bdd05a`.
- The local 187-script run is against the recovered R1 baseline with test-only compatibility/source-guard corrections. It is not evidence that the v1–v3 production candidate patch has passed all 187 scripts. The production candidate chain still requires clean replay and full-candidate test execution.
- Full project typecheck and production build remain blocked by missing Vite dependencies. Browser E2E, Windows package/startup, and long-horizon world-runtime acceptance remain outstanding.


## 29. PRE-01/02 source mechanism recovery and dual-scope root gap

- Read the R1 ability model and full technique/ability call paths: `AbilityRecord` in `Character.skills`, `resolveBookAbility`, `toAbilityRecord`, `validateAbilityLearning`, `addTrainingProficiency`, player `trainAbility`, NPC `executeNpcPracticeDuringWorldTick`, NPC insight, faction-course acquisition, `resolveTechniqueRuntimeBonuses`, `calculateCombatStats`, combat use counters and CharacterScreen.
- The detailed PRE-02 contract already exists at `PRE_V20_72_TECHNIQUE_POTENTIAL_RUNTIME_MASTERY_CONTRACT.md`; the new PRE-01 design/source-audit document now defers to it for potential/runtime rank and mastery schema rather than creating a competing rank model.
- Confirmed R1 gaps: book tier is copied into attained `AbilityRecord.tier`; learning validation treats that same tier as both enlightenment and cultivation requirement; `addTrainingProficiency` adds 1 point per hour and omits wisdom/rank-gap/credited-use factors; `SkillType` has only LIFE/CULTIVATION and no active/passive/state mode; CharacterScreen only shows numeric proficiency; faction course effect generation does not use the complete secret-art template path.
- Confirmed PRE-04 issue: a dual-only ability is shown with the generic CharacterScreen “施展/执行” action. `abilityService.useAbility` validates female-NPC identity but does not require an authoritative dual-scene context or protagonist target; `validateAbilityUse` does not recognize dual-only as scene-only. This can increment `uses` outside the dual scene. No mode dispatcher or relationship code was modified.
- Confirmed female NPC insight gap: the current main-heart candidate is the same for male/female NPCs; only auxiliary/secret-art dual branches are female-gated. The target female-NPC main heart must be female-only + dual-marked + state-only, while its ordinary cultivation growth remains for its own cultivation and its extra dual growth is scene-only.
- Added these findings and implementation boundaries to `PRE_V20_72_TECHNIQUE_SCHEMA_AND_LIBRARY_DESIGN.md`; updated PRE-01/PRE-04 traceability. No production code changed.
- The next code work must first restore/replay the existing v1–v11 selective patch chain against the exact R1 source, then complete the canonical category/mode/effect templates. PRE-04 must not be implemented by changing the existing dual-mode dispatcher or by exposing a caller-supplied scene boolean.
