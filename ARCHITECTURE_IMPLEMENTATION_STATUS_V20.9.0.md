# VN Simulator V20.9.0 — 架构实施状态

## 本版定位

V20.9.0 以 V20.8.0 为唯一源码基线，按 P0 → P1 顺序推进。P0 的外部依赖门禁在当前环境仍被网络/DNS 阻塞；本轮继续完成可独立验证的 P1 GameCommand 确定性与角色写入生命周期修复。

## 实际实施

| 项目 | V20.9.0 状态 | 说明 |
|---|---|---|
| GameCommand 参数 | 本轮完成 | 只接受有限、无循环、普通 JSON 数据；拒绝稀疏数组、访问器、非普通对象及不安全 Proxy |
| 命令指纹 | 本轮完成 | 对象键递归规范化；属性插入顺序不改变语义指纹 |
| 命令幂等 | 部分已有 + 本轮加固 | 相同语义命令重试可命中幂等缓存；不同 payload 冲突拒绝 |
| 角色创建/更新/改名/删除 | 部分完成 | 现有命令路径保持；删除清理的媒体副作用改为命令成功后执行 |
| 角色立绘引用更新 | 本轮接入 | `character.update` GameCommand + world/entity 版本检查；新旧 URL 生命周期受控 |
| 统一权威状态 | 未完成 | 多个 Zustand Store 仍是数据容器；存在非命令 UI/配置/加载投影路径，尚未完成全部 Store 迁移 |
| 跨 Store ACID | 未完成 | Turn snapshot + DomainEventJournal 可恢复，但不是单个物理数据库事务 |
| P0 完整运行验收 | 阻塞 | npm registry DNS EAI_AGAIN；完整依赖、Vite 和 `vite/client` 不可用 |

## P0 门禁实际结果

- `npm ping` 失败：`registry.npmjs.org` DNS `EAI_AGAIN`。
- `npm install --offline --ignore-scripts --no-audit --no-fund` 失败：`ENOTCACHED`，缺少 `@google/genai` 包缓存。
- `npm run typecheck` 失败：TS2688，找不到 `vite/client` 类型。
- `npm run build` 失败：`vite: not found`。
- 因无完整依赖树，没有执行 Windows 真机或完整浏览器运行。

没有伪造 lockfile，也没有将未安装的依赖写成已通过。

## 继承的阶段状态

| 阶段 | 当前状态 | 不应误判为完成的部分 |
|---|---|---|
| P0 工程运行 | 阻塞 | 依赖安装、完整 typecheck、production build、Windows/browser E2E |
| P1 权威内核 | 部分完成 | 多 Store 写路径、原子事务、持久事件重放尚未完全统一 |
| P2 数值系统 | 部分完成 | EP 阶段基础在 V20.8；12 阶上限需确认，资质/悟性/寿命/成长联动未完成 |
| P3 技能功法装备 | 部分完成 | 基础物品装备存在，学习/研修/训练/激活/传授闭环未完成 |
| P4 战斗 | 部分完成 | 有基础攻击结算，不是完整回合战斗系统 |
| P5 经济 | 部分完成 | 被动收益与背包出售已实现，购买/工资/企业/股票/完整账本未完成 |
| P6 动态世界 | 部分完成 | NPC 排班、LOD、跨时间补算存在，自主目标/记忆/经济/势力行动未完成 |
| P7 稳定性 | 未完成 | 长时、多 NPC、多存档、回滚与压力认证 |
| P8 桌面/3D | 未完成 | 当前 React/Vite 浏览器应用；没有 Windows EXE 或 Unreal 客户端 |

## 双模式与关系保护

与 V20.8.0 对比，以下 14 个保护文件保持字节级一致：13 个关系、双模式、成人域规则/面板/Store 文件，以及 `types.ts`。没有新增两套关系数据，没有改写剧情或情爱模式底层规则。

## 下一版必须优先完成

先解除 P0：在可访问 npm registry 的环境生成 lockfile，安装依赖，完成 typecheck/build、Windows 启动、浏览器核心流程测试；只有这些真实通过后，才将 P0 改为完成。随后继续清点 P1 直接写入 Store 的路径、统一事务和可回放事件。
