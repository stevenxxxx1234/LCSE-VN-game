# VN Simulator — LCSE Virtual World Project

> **当前实际阶段：V20.72.0 阶段前的预备工程（PRE-01—PRE-12 已闭合；阶段已 RELEASE_ACCEPTED）。**  
> **代码包版本：20.73.72+4（仅 package metadata，不代表 Roadmap 阶段版本）。**  
> **唯一代码源基线：R1 — VN-Simulator-V20.73.72.4-R1-Root-Cause-Fixes-Candidate。**  
> **开发仓库：stevenxxxx1234/LCSE-VN-game。**

本仓库的首要工作不是持续堆叠零散代码，而是以游戏更新文件为范围依据、以 R1 为唯一代码起点、以 LCSE 技术为可选择的工程支撑，逐项完成预备工程，再按顺序完成 V20.72.0 至 V20.80.0。

## 项目文档入口

| 文档 | 用途 |
|---|---|
| [项目总章程](docs/PROJECT_CHARTER.md) | 用户目标、设计原则、内容边界、平台愿景与不可破坏机制 |
| [资料来源与权威顺序](docs/SOURCE_REGISTER_AND_AUTHORITY.md) | 五份游戏工程文档、双模式最高规则、理论文本、旧中间件和 R1/R2/R3 的使用方式 |
| [V20.72.0—V20.80.0 总路线图](docs/ROADMAP_V20_72_0_TO_V20_80_0.md) | 预备工程 12 项和九个版本的逐项目标、交付物及验收清单 |
| [总需求追踪矩阵](docs/MASTER_REQUIREMENT_TRACEABILITY.md) | 原始阶段章节、需求编号、现状证据与逐项验收状态 |
| [统一世界架构与技术决策](docs/ARCHITECTURE_AND_DECISIONS.md) | 世界核心、LCSE、NPC、经济、地图、资产、引擎解耦的架构决策 |
| [LCSE 理论—工程—游戏转化规范](docs/LCSE_THEORY_TO_GAME_ENGINEERING.md) | 理论、工程契约、游戏运行三个层级；开放域局域分支、NPC 代理、中间件边界与 R1 渐进接入 |
| [阶段交付与质量门禁](docs/RELEASE_GATES.md) | 设计、实现、测试、运行验证、版本交付的状态定义和门槛 |
| [当前工程状态](docs/CURRENT_ENGINEERING_STATUS.md) | 仓库真实状态、基线、分支、候选补丁、测试证据和未解决阻塞 |
| [R1 预备工程源码映射](docs/engineering/R1_PREPARATORY_SOURCE_TO_REQUIREMENT_MAP.md) | PRE-01 至 PRE-12 与 R1 文件/函数/调用链/缺口的逐项映射 |
| [仓库结构与源码导入计划](docs/REPOSITORY_STRUCTURE_AND_SOURCE_IMPORT_PLAN.md) | 分支、目录、R1 完整源码导入、测试和阶段发布流程 |
| [R1 源码导入工具](scripts/import_r1_baseline.py) | 校验 R1 ZIP 哈希、完整导入 1,250 个文件并生成逐文件 SHA-256 清单 |
| [GitHub 源码导入工作流](.github/workflows/import-r1-source.yml) | 将 R1 ZIP 上传至 incoming/ 后，自动创建独立的 source/r1-v20.73.72.4 基线分支 |
| [双模式与全局内容最高规则](docs/architecture/DUAL_MODE_AND_GLOBAL_CONTENT_POLICY.md) | 两模式共享人物/关系权威、不可修改的内容禁令与验证边界 |
| [R1 候选补丁与测试证据](docs/engineering/R1_SELECTIVE_CANDIDATE_PATCHSET_2026-12-23.md) | 基于 R1 的选择性根因修复补丁、校验哈希、应用顺序和测试范围 |
| [R1 基线版本交叉表](docs/engineering/R1_BASELINE_VERSION_CROSSWALK.md) | 区分归档标签、npm build metadata、游戏内版本、路线阶段和基线哈希 |
| [R1 测试覆盖审计](docs/engineering/R1_TEST_COVERAGE_AUDIT_2026-12-23.md) | 187 个 test 脚本的完整覆盖清单、未纳入 npm test 的 80 项及验证边界 |

## 当前阶段验收证据（2027-01-01）

- PRE-01—PRE-12：均已在各自预备工程定义范围内闭合并正式 `RELEASE_ACCEPTED`；详见 [PRE 实时交叉核对](docs/engineering/PRE_V20_72_PREPARATORY_CROSSWALK_LIVE_2026-12-26.md)、[阶段交付接受报告](docs/releases/PRE_V20_72_PREPARATORY_RELEASE_ACCEPTANCE.md) 和 [最终可玩性审核报告](docs/engineering/PRE_V20_72_PRESTAGE_PLAYABILITY_AUDIT_FINAL_2027_01_01.md)。
- Full PRE CI：Run [#1520](https://github.com/stevenxxxx1234/LCSE-VN-game/actions/runs/52857442253)，196/196 steps 成功，含全项目 TypeScript、PRE-01—PRE-12 综合回归与 3,600 日真实 WorldTick 巡航。
- 最新 Linux Chromium：Run [#53002171891](https://github.com/stevenxxxx1234/LCSE-VN-game/actions/runs/53002171891)，21/21 steps 成功；包含 production dist 启动 smoke、IndexedDB 中断恢复、真实 UI 开局、玩家选择后的第二段剧情、游戏时间/世界版本推进、StoryArchive 读回及 SaveBundle 往返。
- 最新 Windows 2022 Chromium：Run [#53002171972](https://github.com/stevenxxxx1234/LCSE-VN-game/actions/runs/53002171972)，17/17 steps 成功；全项目 TypeScript、Vite production build、production dist 启动 smoke、真实 UI 普通剧情回合、IndexedDB 和 SaveBundle 恢复全部通过。
- 最终生产构建/源码包：Run [#53002639972](https://github.com/stevenxxxx1234/LCSE-VN-game/actions/runs/53002639972)；artifact [PRE-V20.72.0-preparatory-release-candidate](https://github.com/stevenxxxx1234/LCSE-VN-game/actions/runs/53002639972/artifacts/18344488463)，ID `18344488463`，外层 artifact SHA-256 `a998338a90a653b90171658bd2cc85dae9b06878a6ee08f3f3685d5007b67659`；内层 `source.zip` SHA-256 `2614a4fa830d9cee78a082ad2ff0b6aea807fc791bc9ae68484d3adfe43916f6`。两个 SHA-256 manifest 均已实测校验通过。
- **PRE stage RELEASE_ACCEPTED**。V20.72.0 尚未开始；其 NPC Employment/World Runtime/基础生产闭环不得误记为 PRE 已实现。

## 核心目标

1. 建立引擎独立的 VN Simulator 世界模拟核心。统一对外接口为 Command / Query / Event / Readback / Save。
2. 让人物、NPC、势力、组织、地点、地图、职业、技能、物品、资产、市场、生产、人口和资源在同一套可验证世界规则下持续演进。
3. NPC 作为有自身身份、认知边界、记忆、关系、能力、目标、预算和行动反馈的自主代理运行；AI 只能提出候选，不能绕过规则写入世界事实。
4. 先完成浏览器完整版世界，再以纯表现客户端方式接入 Godot；未来再接入 UE5。更换引擎不得重建世界身份和领域规则。

## 开发纪律

- 双模式规则是不可修改、不可放宽的最高规则；所有内容入口和游戏维度都受其约束。
- 现有双模式分流、情爱交互入口、玩家/人物既有流程和刻意设计的数值机制原则上冻结。只修有证据的根因，或按路线增加能力；不为“架构整洁”任意重构。
- R1 是唯一基线。R2/R3 是对比参考，不能替代或整体合并。
- R1 完整源码已在当前分支形成完整游戏源码树；Full PRE Run #1520 的全项目 TypeScript/综合回归通过，最新 Linux/Windows Chromium 均验证 production dist 启动、真实 UI 开局与普通剧情回合推进、IndexedDB 恢复和 SaveBundle 往返；最终 Vite 生产构建及源码/产物 ZIP 已通过并上传。原生 Windows 桌面安装包和 Godot/UE5 客户端不属于本阶段交付。
- 不以“零 BUG”作无证据承诺。每次交付报告必须明确测试范围、运行环境、未验证风险与回滚方式。
- 未经阶段文档要求或用户明确规则允许，不增加动物、妖兽、怪物、灵异、克苏鲁式恐怖、通灵、重口恶心内容，也不引入食物/动物原料供应制作体系。

## 当前 Git 工作流

- 当前完整源码开发分支：`feature/pre-01-02-technique-progression`。
- PRE 阶段接受发布引用：`release/pre-v20.72.0-preparatory`；阶段交付时必须与已验收候选提交同步。
- `main` 当前不是完整游戏源码的权威工作分支；不得仅凭默认分支名称从 `main` 恢复、覆盖或合并生产源码。
- R1 唯一基线：`source/r1-v20.73.72.4`，SHA-256 `ca012c5fc0012f5bcd605c119699377d1f90e8642aa2f7ff5ac2fc7e6130ee31`。
- 每一阶段或功能切片应有独立差异、测试证据、变更记录；通过阶段验收后再同步发布引用并形成阶段版本。
