# GitHub 源码恢复与当前真实工程状态 — 2026-12-23

> 本文是按 GitHub refs、源码清单和 GitHub Actions 实际结果形成的当前事实快照。它优先于此前文档中“R1 尚未导入 GitHub”“main 只有 LICENSE”“最新 HEAD 尚未更新”等旧状态描述。历史审计仍保留其当时有效的观察，不追溯改写历史。

## 1. 当前分支事实（以 GitHub branch API 核验）

| 分支 | 当前 HEAD | 实际定位 |
|---|---|---|
| `main` | `2659b0fcbf41c81fafcbbf29ba2f47ebf12599d7e7d5a42cde8a5a556863971c` | 用户上传 R1/R2/R3 三份 ZIP 的入口分支；仍不是游戏源码开发分支 |
| `source/r1-v20.73.72.4` | `fd8edb9dd04cfcde7d7c34d610c4218bbf58503c7188b3dc99d3c7a4d3d6deee` | 已导入且以 R1 原始压缩包 SHA-256 和逐文件 SHA-256 清单核验的只读基线 |
| `work/pre-v20.72.0-preparatory-r1` | `dc4943f43a30504515a4f0551cf2be3204cf8e98f944553499a57fd5e27dda1d` | 工程治理/导入和验证工作流分支；本轮变更集中在 CI 导入恢复与补丁诊断，没有游戏业务功能变更 |
| `research/preparatory-audit-r1-2026-12-23` | `32dfbb57bfada2f07108ce4e4bd4b05ff800b18f7269dfa6256d8331276a6c6f` | 研究/审计资料分支 |

当前不存在 `candidate/pre-v20.72-r1-selective` 分支。不得把源码基线分支当成候选功能版本，也不得把工作流配置提交当成功能开发。

## 2. 三个 ZIP 的身份不变

- R1 `VN-Simulator-V20.73.72.4-R1-Root-Cause-Fixes-Candidate.zip`：唯一原始代码基线，SHA-256 `ca012c5fc0012f5bcd605c119699377d1f90e8642aa2f7ff5ac2fc7e6130ee31`。
- R2 `VN-Simulator-V20.73.72.4-R2-Technique-Insight-Faction-Root-Fixes-Candidate.zip`：缺陷对比候选，SHA-256 `70f1c7d939293e64764719f6827243c5289907d1241d0ae41e9f1222804389f4`。其 CharacterScreen 技能面板存在 `entry` 变量作用域错误，会触发人物详情面板渲染崩溃；不得整体合并。
- R3 `VN-Simulator-V20.73.72.5-R3-Technique-Core-Partial-Candidate.zip`：不完整对比候选，SHA-256 `0c2bfed3e5723c2e0b54466342e58a5d1e69995f0f7d31c388e88411f5264d3e`。只对少量双修效果隔离做了局部调整，不能代表完整功法体系。

三份 ZIP 现已在 GitHub `main` 根目录；R1 源码已另行解压到 `source/r1-v20.73.72.4`。R1 原包 SHA 与清单中的 1,250 个文件内容哈希通过验证。原包标识、`package.json` 的 `20.73.72+4`、`VERSION`/`APP_VERSION` 的 `20.73.72.1` 差异仍保留，不能未经版本决策静默改写。

## 3. 本轮导入流水线结果与真实阻塞

- Actions run `51375610066`：R1 ZIP 校验和导入成功，随后被 `git diff --cached --check` 的旧源码空白字符告警阻断。已确认它是历史源码格式，不是归档损坏或内容哈希不一致；导入校验保留逐文件 SHA，不以格式化改写基线。
- Actions run `51375723743`：完整 R1 基线分支成功创建，随后候选补丁解压失败。
- Actions run `51376215621`、`51376417274`：分别暴露“同一导入不能重复覆盖已存在的只读源码分支”和“切换分支前有未跟踪导入文件”的流水线幂等性问题。
- Actions run `51376606724`：从已存在的 R1 基线分支启动候选重放，定位到最早的 gzip 补丁资产损坏；这次运行未进入安装、typecheck、build 或候选全量测试。

**补丁资产根因已定位：**

- `docs/engineering/R1_SELECTIVE_CANDIDATE_PATCHSET_2026-12-23.md` 将基础补丁的原始 SHA-256 登记为 `d283f209115db430110c706de09ef647c46d7b30080021b6f094ce34d07b1619`，gzip SHA-256 登记为 `880ec272fc33c628fc087b0560d3ac0a586b253a66bf9b7ddf582463c520417e`。
- 仓库当前基础补丁文件实际 gzip SHA-256 是 `38c81263b1d5e904902747e71ca58d082221ab48179a7eef8267ae32cfa36432`，`gzip.decompress` 报 `invalid distance too far back`。
- Git 历史中的另一份版本实际 SHA-256 是 `d6e9da259d2b2321ecde0bcfbf729f555a29253195ff4fc42447f2585a185ea7`，同样无法解压。登记的 `880ec...` 对象在当前可见 Git 历史中没有找到。
- v2 至 v11 十个 gzip 增量文件逐个通过 gzip 完整性检查。它们是基于 v1 的增量，不能跳过基础补丁直接应用。
- 因而不能声称已恢复/重放完整选择性候选链，也不能根据其摘要自行伪造缺失 hunk。必须找到并验证登记的原始 patch，或重新在 R1/R2 完整源码之上逐项重建、逐项审查一个新的候选补丁；这两者必须明确区分。

## 4. 当前代码和测试验收状态

- R1 是完整可定位的 GitHub 源码基线；本轮没有修改其业务源码。
- 当前工作分支的变更是导入工作流的幂等和诊断改动，不是 PRE-01 至 PRE-12 的游戏功能。
- 候选分支未创建；本轮未运行依赖安装、完整 TypeScript 检查、Vite build 或候选全量 190 项 `test:*` 脚本。
- 旧 R1 隔离测试的 15 项专项 PASS 等证据继续按既有报告保留，但不是本次新跑，也不是完整验收。
- R1 没有可确认的 npm lockfile；R1 的 `package.json`/游戏版本映射差异尚未处理。

## 5. 当前阶段及后续工程门槛

当前实际阶段仍为 **V20.72.0 阶段前的预备工程**，PRE-01 至 PRE-12 均未 RELEASE_ACCEPTED；V20.72.0—V20.80.0 尚未进入阶段验收。

下一工作必须先完成以下基线动作，然后才能开始业务实现：
1. 恢复/重建基础候选补丁链，且每个 patch 都必须有原始 SHA、gzip SHA、基线 SHA、变更文件清单和可重放验证；不允许跳过 v1。
2. 以独立 R1 baseline 工作副本做依赖安装、typecheck、build 和分批测试，明确区分 R1 自身已有失败与候选新增失败；不得把无 lockfile 的临时依赖安装冒充可复现构建。
3. 依据 `PRE_V20_72_PREPARATORY_AUDIT.md` 与 `R1_PREPARATORY_SOURCE_TO_REQUIREMENT_MAP.md`，先实施 PRE-01/02。功法等级拆分必须先覆盖书籍、悟道、NPC 训练、精神训练、战斗投影、技能栏/装备栏、学院/势力课程、存档水合和 Readback 所有消费者；只改 UI 或单个算法不够。
4. 保留双模式最高规则、一个人物主体/一个关系权威、全局内容禁令、现有时间推进/归档和存档兼容。没有证据证明原有成熟流程有问题，不动其流程。
5. PRE-01—PRE-12 每一项分别实现、测试、记录版本，全部满足阶段验收后才开始 V20.72.0。

本状态快照禁止将“源码已导入”写成“候选已构建”，禁止将“补丁文件存在”写成“补丁有效”，禁止将“局部测试 PASS”写成“阶段完成”。
