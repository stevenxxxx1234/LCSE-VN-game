# V20.43.0 架构实施状态

## 回合与媒体副作用边界

主游戏行动仍由 `processPlayerAction` 创建单一回合事务。文本段落及其权威游戏状态变化、关系同步和时间推进均在该事务中完成；`commitTurnTransaction` 返回后设置 `turnCommitted`。TTS 现在是提交后的展示媒体副作用：只用已提交故事段落的稳定 ID 更新 `storyHistory[].audioUrl`。因此 TTS 延迟或失败不会进入事务回滚路径。已提交状态的异常路径也显式禁止调用 `rollbackTurnTransaction`。

女性 NPC 情爱状态卡是故事派生投影：只在主回合提交且语音流程结束后调度，按稳定角色 ID 串行，并在 AI 前后检查回合空闲、最新场景和角色仍存在。状态卡刷新不作为故事提交的前置条件。

## 装备合法性边界

`CharacterScreen` 只向女性 NPC 显示 LINGERIE/STOCKINGS；`itemTransaction.planEquipItem` 在权威事务入口再校验目标性别和主角 ID，UI 隐藏不是唯一安全边界。背包过滤使用槽位对应的精确 ItemType。物品所有权、背包/装备原子迁移和装备属性重算保持既有实现。

## 立绘生命周期

角色面板入口直接打开现有 `PortraitLibraryModal`。男女素材库仍独立分类，每组包含上半身与全身素材；角色只保存 `portraitAssetId`。删除角色清除角色图片关联/角色实体及其派生记录，但不删除共享素材库资源。

## 本轮修改文件

- `services/actionHandler.ts`
- `domain/storyAudioProjection.ts`（新增）
- `components/CharacterScreen.tsx`
- `components/InventoryScreen.tsx`
- `domain/equipmentRules.ts`
- `domain/itemTransaction.ts`
- 相关回归测试、版本元数据与启动器显示版本。

双模式提示、视频匹配、角色删除、情爱状态卡 Store、男女立绘资源服务和两家 Provider 均未修改。
