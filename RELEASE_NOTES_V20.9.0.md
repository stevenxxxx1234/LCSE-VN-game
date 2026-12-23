# VN Simulator V20.9.0 — 升级说明

**唯一代码基线：** V20.8.0  
**本轮阶段：** P1「权威游戏内核」— GameCommand 确定性与角色生命周期写入收敛  
**存档 Schema：** 21（不变）

## 1. 本轮审查结论与选择

本轮重新对照《动态世界游戏系统架构设计方案》《游戏内容完整优化表》、V20.8.0 源码包、V20.8.0 架构状态和升级基线。

P0 的完整依赖安装与运行验收仍然是首要门禁，但当前容器访问 `registry.npmjs.org` 返回 DNS `EAI_AGAIN`，npm 离线缓存也不含 `@google/genai`。因此没有把无法完成的 P0 描述成通过；按照既定顺序，在明确记录 P0 阻塞的同时，继续修补可独立验证的 P1 命令合同与角色写入生命周期问题。

## 2. GameCommand 合同加固

### 2.1 只接受确定性 JSON 参数

`validateGameCommand()` 现在拒绝不能可靠持久化/回放的参数：
- `NaN`、正负无穷；
- `undefined`、函数、Symbol、BigInt；
- Date、Map、Set 等非普通对象；
- 循环引用、超过深度上限的对象；
- 稀疏数组；
- getter/setter 访问器属性、异常 Proxy 输入（校验异常会被安全拒绝）。

这让命令日志、指纹、重放和存档合同所处理的数据具有一致的 JSON 语义。

### 2.2 规范化幂等指纹

`fingerprintGameCommand()` 对普通对象按键名递归排序后生成规范 JSON；数组顺序不变。语义相同但对象属性插入顺序不同的命令重试会得到相同指纹，不再出现误报 payload 冲突。不同参数仍会因相同 commandId 而被拒绝。

新增专项测试覆盖键序差异、深层嵌套、循环、稀疏数组、非有限数、访问器、Proxy、命令重放以及世界版本冲突。

## 3. 角色写入生命周期安全

### 3.1 角色删除/清空

- `_internal_removeCharacter()` 把临时立绘 URL 回收移动到角色实体与互动选择清理之后。
- `_internal_clearAllCharacters()` 不再在执行器校验版本之前回收所有角色图片。角色清理命令成功后才回收临时资源。
- 版本冲突或命令拒绝时，原角色实体仍可继续使用此前的图片 URL。

### 3.2 角色立绘更新进入 GameCommand

`_internal_setCharacterImage()` 不再绕过 GameCommand 直接改写 ECS：
- 先检查目标角色存在；
- 生成新的临时 URL；
- 建立 `character.update` 命令，并携带目标 CharacterId、预期世界版本及实体版本；
- 成功更新 ECS 后递增实体版本及世界版本；
- 命令失败则撤销新生成的 URL；
- 命令成功后才撤销旧 URL。

图片二进制仍由现有媒体存储服务管理；本次只统一角色实体中的图片引用更新路径，不宣称 IndexedDB 媒体文件与角色 Store 已成为同一个物理 ACID 事务。

## 4. 本轮没有改动的内容

- 未修改任何关系同步、好感度计算、双模式规则或成人域规则文件；
- 没有拆分人物关系数据；
- 未修改 V20.8 的 EP 规则包、十二阶兼容上限或 25/50/75/100 境界映射；
- 未修改战斗公式、技能、功法、职业收益或 NPC 调度；
- 没有把多 Store 宣称为单一物理数据库；
- 没有声称完整 P1 或总游戏架构已经完成。

与 V20.8.0 对比，14 个保护文件（13 个关系/双模式/成人域文件及 `types.ts`）均 SHA-256 字节级一致。

## 5. 测试结果

通过：
- `npm test`：八组测试全部通过（Turn Snapshot、Game Action、V20.3 Domain、V20.4 Contracts、V20.5 Economy、V20.7 Scheduler、V20.8 Numeric、V20.9 Command）。
- 从干净 `.test-build` 开始重新运行全部八组测试。
- `domain/gameCommand.ts` 独立严格 TypeScript 编译。
- 94 个非声明 TS/TSX 文件语法转译：0 诊断、0 转译失败。
- 最终 ZIP 完整性检查通过。
- 最终 ZIP 解压到全新目录后八组测试再次全部通过。

P0 未通过/未验证：
- `npm ping`：`registry.npmjs.org` DNS 返回 `EAI_AGAIN`。
- `npm install --offline`：`ENOTCACHED`，缓存缺少 `@google/genai`。
- 完整 `npm run typecheck`：缺少 `vite/client` 类型定义。
- `npm run build`：`vite: not found`。
- Windows 实机、浏览器完整 UI、AI Provider 端到端、长时间存档/世界压力测试：未验证。

因此本版为专项测试通过的 Windows 源码安装包，不是已认证完整运行的稳定发行版、预编译 EXE 或离线安装包。

## 6. 下一步优先级

1. P0：在可访问 npm registry 的构建环境生成 lockfile，`npm ci`，完整 typecheck/build，并完成 Windows/浏览器启动验收。
2. P1：继续清点所有 Store 的直接写入口；统一角色/背包/世界/经济/关系等领域写入，补齐跨 Store 原子提交、持久幂等与事件/快照恢复。当前仍属多 Store 渐进式迁移。
3. P2：先正式解决 12 阶 EP 上限原始文档歧义，再完成资质、悟性、寿命、衍生属性与手动编辑的完整规则。
4. P3：技能/功法/书籍研修/装备学习与消耗闭环。
5. P4：完整确定性回合战斗。
6. P5：购买、工资、企业经营、资产所有权与账本。
7. P6：NPC 目标、记忆、职业/势力/市场自主行动。
