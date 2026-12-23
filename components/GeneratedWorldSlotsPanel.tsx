import React, { useCallback, useEffect, useState } from 'react';
import {
  deleteGeneratedWorldSave,
  listGeneratedWorldSaves,
  loadGeneratedWorldSave,
  hasPreviousGeneratedWorldLoadBackup,
  restorePreviousGeneratedWorldLoadBackup,
  renameGeneratedWorldSave,
  saveGeneratedWorld,
  type GeneratedWorldSaveSlot,
} from '../services/generatedWorldSaveService';
import { GamePhase } from '../types';
import { useGameStore } from '../stores/useGameStore';

const GeneratedWorldSlotsPanel: React.FC<{ allowSave?: boolean; compact?: boolean }> = ({ allowSave = false, compact = false }) => {
  const gamePhase = useGameStore(state => state.gamePhase);
  const isLoading = useGameStore(state => state.isLoading);
  const isStoryCruising = useGameStore(state => state.isStoryCruising);
  const storyHistoryCount = useGameStore(state => state.storyHistory.length);
  const [slots, setSlots] = useState<GeneratedWorldSaveSlot[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [hasLoadBackup, setHasLoadBackup] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const [rows, backupAvailable] = await Promise.all([listGeneratedWorldSaves(), hasPreviousGeneratedWorldLoadBackup()]);
      setSlots(rows); setHasLoadBackup(backupAvailable);
    } catch (error) { setMessage(error instanceof Error ? error.message : String(error)); }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);

  const handleSave = async () => {
    const defaultName = `生成世界_${new Date().toLocaleString()}`;
    const name = window.prompt('为当前生成世界存档命名：', defaultName);
    if (name === null) return;
    setBusy(true); setMessage('正在锁定完整世界状态与场景记录…');
    try {
      const slot = await saveGeneratedWorld(name);
      setMessage(`已锁定「${slot.name}」；保存于${slot.sceneCount} 段场景记录，世界时间 ${slot.gameTimeInHours.toFixed(1)} 小时。当前游戏继续运行。`);
      await refresh();
    } catch (error) { setMessage(error instanceof Error ? error.message : String(error)); }
    finally { setBusy(false); }
  };

  const handleLoad = async (slot: GeneratedWorldSaveSlot) => {
    if (!window.confirm(`将载入「${slot.name}」并替换当前游戏世界，恢复到保存时的完整世界状态、场景记录与世界时间。当前世界会先自动备份。继续吗？`)) return;
    setBusy(true); setMessage(`正在验证并恢复「${slot.name}」…`);
    try {
      await loadGeneratedWorldSave(slot.id);
      setMessage('恢复完成，正在重新载入游戏…');
      window.location.reload();
    } catch (error) { setMessage(error instanceof Error ? error.message : String(error)); setBusy(false); }
  };

  const handleRestorePreviousWorld = async () => {
    if (!window.confirm('将恢复最近一次载入生成世界之前的完整游戏世界。当前世界状态将被替换；初始模板草稿和本地 AI 设置会保留。继续吗？')) return;
    setBusy(true); setMessage('正在验证并恢复载入前的完整世界备份…');
    try { await restorePreviousGeneratedWorldLoadBackup(); window.location.reload(); }
    catch (error) { setMessage(error instanceof Error ? error.message : String(error)); setBusy(false); await refresh(); }
  };

  const handleRename = async (slot: GeneratedWorldSaveSlot) => {
    const name = window.prompt('修改存档名称：', slot.name);
    if (name === null) return;
    setBusy(true);
    try { await renameGeneratedWorldSave(slot.id, name); setMessage('存档名称已更新。'); await refresh(); }
    catch (error) { setMessage(error instanceof Error ? error.message : String(error)); }
    finally { setBusy(false); }
  };

  const handleDelete = async (slot: GeneratedWorldSaveSlot) => {
    if (!window.confirm(`确定永久删除已生成世界存档「${slot.name}」？这不会删除当前游戏或初始世界模板。`)) return;
    setBusy(true);
    try { await deleteGeneratedWorldSave(slot.id); setMessage(`已删除「${slot.name}」。`); await refresh(); }
    catch (error) { setMessage(error instanceof Error ? error.message : String(error)); }
    finally { setBusy(false); }
  };

  const canSave = gamePhase === GamePhase.PLAYING && storyHistoryCount > 0 && !isLoading && !isStoryCruising;
  return (
    <section className={`rounded-lg border border-cyan-900/80 bg-gray-950/70 ${compact ? 'p-3 space-y-2' : 'p-4 space-y-3'}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-semibold text-cyan-200">已生成世界存档</h3>
          <p className="text-xs text-gray-500">独立于初始世界模板和“返回上一步”回退记录；载入后直接进入保存时的完整游戏世界和场景记录。</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {allowSave && <button type="button" disabled={busy || !canSave} onClick={() => void handleSave()} className="rounded bg-cyan-700 px-3 py-2 text-xs font-medium text-white hover:bg-cyan-600 disabled:opacity-40">另存为生成世界</button>}
          {hasLoadBackup && <button type="button" disabled={busy} onClick={() => void handleRestorePreviousWorld()} className="rounded bg-amber-800 px-3 py-2 text-xs font-medium text-amber-100 disabled:opacity-40">恢复载入前世界</button>}
        </div>
      </div>
      {allowSave && !canSave && <p className="text-xs text-amber-300">请先完成开局并进入游戏；生成或巡航进行中不能锁定，必须等本轮完整提交。</p>}
      {slots.length === 0 ? <p className="text-xs text-gray-500">暂无已锁定的生成世界。进入游戏后可在设置中另存为生成世界。</p> : <div className="space-y-2">{slots.map(slot => (
        <div key={slot.id} className="rounded border border-gray-800 bg-gray-900/80 p-3 space-y-2">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0"><div className="font-medium text-gray-100">{slot.name}</div><div className="text-xs text-gray-500">{slot.worldTitle} · 主角 {slot.protagonistName}</div><div className="text-xs text-gray-500">保存于 {new Date(slot.createdAt).toLocaleString()} · {slot.sceneCount} 段历史场景记录 · 世界时间 {slot.gameTimeInHours.toFixed(1)} 小时（状态版本 {slot.worldVersion} · 起始年份 {slot.startYear}）</div></div>
            <div className="flex flex-wrap gap-1"><button type="button" disabled={busy} onClick={() => void handleLoad(slot)} className="rounded bg-indigo-700 px-3 py-1.5 text-xs text-white disabled:opacity-40">载入并开始</button><button type="button" disabled={busy} onClick={() => void handleRename(slot)} className="rounded bg-gray-700 px-2 py-1.5 text-xs text-gray-200 disabled:opacity-40">重命名</button><button type="button" disabled={busy} onClick={() => void handleDelete(slot)} className="rounded bg-red-950 px-2 py-1.5 text-xs text-red-200 disabled:opacity-40">删除</button></div>
          </div>
        </div>
      ))}</div>}
      {message && <p role="status" className="text-xs text-cyan-200">{message}</p>}
    </section>
  );
};

export default GeneratedWorldSlotsPanel;
