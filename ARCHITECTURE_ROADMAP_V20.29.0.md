# V20.29.0 架构实施路线

1. 继续模块化单体，不引入不必要的微服务；Game Domain 保持唯一权威状态。
2. 所有导入、回退、旧存档转换在持久化提交之前完成结构及语义 preflight。
3. 对 relation / journal / world event 这类跨 Store 投影采用纯函数规范化器；UI 和 AI 不拥有最终事实裁决权。
4. 旧数据迁移必须确定性、幂等、可审计；遇到身份/数值/引用歧义即失败关闭，不静默覆盖。
5. 继续 P1-A：为所有 IndexedDB key 建立“存储键—Store—导出策略—迁移—恢复”矩阵，完成所有纳入包的 Store 深层校验及浏览器 round-trip。
6. 再继续 P1-B 的角色地点稳定 ID 与位置命令；其后才进入 P1-C 的跨 Store item/economy 事务。
