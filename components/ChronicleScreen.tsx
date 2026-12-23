import React, { useState } from 'react';
import { WorldEvent } from '../types';
import { useWorldStore } from '../stores/useWorldStore';
import { useGameStore } from '../stores/useGameStore';
import { GamePhase } from '../types';
import * as actionHandler from '../services/actionHandler';

interface ChronicleScreenProps {
    events: WorldEvent[];
    onClose: () => void;
}

const ChronicleScreen: React.FC<ChronicleScreenProps> = ({ events, onClose }) => {
    const removeWorldEvent = useWorldStore(s => s.removeWorldEvent);
    const confirmWorldEvent = useWorldStore(s => s.confirmWorldEvent);
    const confirmAllRumors = useWorldStore(s => s.confirmAllRumors);
    const addManualWorldEvent = useWorldStore(s => s.addManualWorldEvent);
    const storyLen = useGameStore(s => s.storyHistory.length);
    const [draft, setDraft] = useState('');
    const [busyId, setBusyId] = useState<string | null>(null);

    const list = (events || []).map((e, i) => ({
        ...e,
        id: e.id || `legacy-${i}-${e.turn}-${(e.description || '').slice(0, 12)}`,
        status: e.status || 'player',
    }));

    const eventsByTurn = list.reduce((acc, event) => {
        if (!acc[event.turn]) acc[event.turn] = [];
        acc[event.turn].push(event);
        return acc;
    }, {} as Record<number, typeof list>);

    const sortedTurns = Object.keys(eventsByTurn).map(Number).sort((a, b) => b - a);

    const handleConfirm = async (ev: typeof list[0]) => {
        setBusyId(ev.id);
        try {
            await confirmWorldEvent(ev.id);
            const phase = useGameStore.getState().gamePhase;
            const hist = useGameStore.getState().storyHistory;
            if (phase === GamePhase.PLAYING || (hist && hist.length > 0)) {
                // 不推进时间、不生成新场景：仅后台请求世界数据更新
                await actionHandler.applyChronicleSilent(ev.description);
            }
        } catch (e) {
            console.error(e);
            alert('确认事件时出错：' + (e instanceof Error ? e.message : String(e)));
        } finally {
            setBusyId(null);
        }
    };

    return (
        <div className="fixed inset-0 bg-black bg-opacity-70 z-40 flex items-center justify-center animate-fade-in" onClick={onClose}>
            <div className="bg-gray-800 rounded-lg shadow-2xl w-full max-w-2xl h-[90vh] flex flex-col overflow-hidden" onClick={(e) => e.stopPropagation()}>
                <div className="flex justify-between items-center p-4 border-b border-gray-700">
                    <h2 className="text-2xl font-bold text-indigo-300">大事记</h2>
                    <button onClick={onClose} className="text-gray-400 hover:text-white transition-colors">
                        <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                    </button>
                </div>

                <div className="p-4 border-b border-gray-700 space-y-2">
                    <p className="text-xs text-gray-400">玩家触发的记录仅作客观记载；系统传闻需点「确认发生」才会改世界。可删除不满意的传闻。</p>
                    <div className="flex gap-2">
                        <input
                            className="flex-1 bg-gray-900 border border-gray-600 rounded px-2 py-1.5 text-sm text-white"
                            placeholder="手动添加大事记（先以传闻形式，确认后生效）"
                            value={draft}
                            onChange={e => setDraft(e.target.value)}
                        />
                        <button
                            type="button"
                            className="px-3 py-1.5 bg-indigo-600 text-white text-sm rounded"
                            onClick={async () => {
                                if (!draft.trim()) return;
                                try { await addManualWorldEvent(Math.max(1, storyLen), draft.trim()); setDraft(''); }
                                catch (error) { alert('添加大事记失败：' + (error instanceof Error ? error.message : String(error))); }
                            }}
                        >添加</button>
                        <button
                            type="button"
                            className="px-3 py-1.5 bg-emerald-700 text-white text-sm rounded"
                            onClick={async () => {
                                const ids = await confirmAllRumors() || [];
                                const rumors = list.filter(e => e.status === 'rumor');
                                for (const ev of rumors) {
                                    try {
                                        await actionHandler.applyChronicleSilent(ev.description);
                                    } catch (err) {
                                        console.warn(err);
                                    }
                                }
                                alert(rumors.length ? `已确认 ${rumors.length} 条传闻并尝试更新世界` : '没有待确认传闻');
                            }}
                        >全部确认传闻</button>
                    </div>
                </div>
                
                <div className="flex-grow p-6 overflow-y-auto">
                    {sortedTurns.length > 0 ? (
                        <div className="space-y-6">
                            {sortedTurns.map(turn => (
                                <div key={turn}>
                                    <h3 className="text-lg font-semibold text-gray-400 mb-2 border-b border-gray-700 pb-1">第 {turn} 回合</h3>
                                    <ul className="space-y-3">
                                        {eventsByTurn[turn].map((event) => (
                                            <li key={event.id} className="text-gray-300 bg-gray-900/40 rounded p-3">
                                                <div className="flex flex-wrap items-start gap-2 justify-between">
                                                    <div className="flex-1 min-w-0">
                                                        <span className={`text-xs px-2 py-0.5 rounded mr-2 ${
                                                            event.status === 'rumor' ? 'bg-amber-800 text-amber-100' :
                                                            event.status === 'confirmed' ? 'bg-emerald-800 text-emerald-100' :
                                                            'bg-slate-700 text-slate-200'
                                                        }`}>
                                                            {event.status === 'rumor' ? '传闻' : event.status === 'confirmed' ? '已确认' : '记录'}
                                                        </span>
                                                        <span className="text-sm">{event.description}</span>
                                                    </div>
                                                    <div className="flex gap-2 flex-shrink-0">
                                                        {event.status === 'rumor' && (
                                                            <button
                                                                type="button"
                                                                disabled={busyId === event.id}
                                                                className="text-xs px-2 py-1 rounded bg-emerald-700 text-white"
                                                                onClick={() => handleConfirm(event)}
                                                            >{busyId === event.id ? '…' : '确认发生'}</button>
                                                        )}
                                                        <button
                                                            type="button"
                                                            className="text-xs px-2 py-1 rounded bg-red-800 text-white"
                                                            onClick={async () => { try { await removeWorldEvent(event.id); } catch (error) { alert('删除大事记失败：' + (error instanceof Error ? error.message : String(error))); } }}
                                                        >删除</button>
                                                    </div>
                                                </div>
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            ))}
                        </div>
                    ) : (
                        <div className="flex items-center justify-center h-full text-gray-500">
                            <p>历史的画卷尚未展开，暂无事件记录。可上方手动添加。</p>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

export default ChronicleScreen;
