import React from 'react';
import { useJournalStore } from '../stores/useJournalStore';

interface JournalScreenProps {
    onClose: () => void;
}

const JournalScreen: React.FC<JournalScreenProps> = ({ onClose }) => {
    const { goals, rumors, trackedGoalId, trackGoal } = useJournalStore();
    const [activeTab, setActiveTab] = React.useState<'goals' | 'rumors'>('goals');

    return (
        <div className="fixed inset-0 bg-black bg-opacity-70 z-40 flex items-center justify-center animate-fade-in" onClick={onClose}>
            <div className="bg-gray-800 rounded-lg shadow-2xl w-full max-w-2xl h-[90vh] flex flex-col overflow-hidden" onClick={(e) => e.stopPropagation()}>
                <div className="flex justify-between items-center p-4 border-b border-gray-700">
                     <div className="flex items-center gap-2">
                        <button onClick={() => setActiveTab('goals')} className={`px-4 py-2 text-lg rounded-md transition-colors ${activeTab === 'goals' ? 'bg-indigo-600 text-white' : 'text-gray-400 hover:bg-gray-700'}`}>
                            目标 ({goals.length})
                        </button>
                         <button onClick={() => setActiveTab('rumors')} className={`px-4 py-2 text-lg rounded-md transition-colors ${activeTab === 'rumors' ? 'bg-indigo-600 text-white' : 'text-gray-400 hover:bg-gray-700'}`}>
                            传闻 ({rumors.length})
                        </button>
                    </div>
                    <button onClick={onClose} className="text-gray-400 hover:text-white transition-colors">
                        <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                    </button>
                </div>

                <div className="flex-grow p-6 overflow-y-auto">
                    {activeTab === 'goals' && (
                        <div>
                             {goals.length > 0 ? (
                                <ul className="space-y-4">
                                    {goals.map(goal => (
                                        <li key={goal.id} className="flex items-center gap-4 p-3 bg-gray-900/50 rounded-md">
                                            <p className="flex-grow text-gray-300">{goal.description}</p>
                                            <button 
                                                onClick={() => trackGoal(goal.id)}
                                                className={`px-4 py-2 text-sm rounded-md transition-colors whitespace-nowrap ${trackedGoalId === goal.id ? 'bg-green-600 text-white' : 'bg-gray-700 text-gray-300 hover:bg-indigo-600'}`}
                                            >
                                                {trackedGoalId === goal.id ? '正在追踪' : '追踪'}
                                            </button>
                                        </li>
                                    ))}
                                </ul>
                            ) : (
                                <div className="flex items-center justify-center h-full text-gray-500">
                                    <p>当前没有明确的目标。</p>
                                </div>
                            )}
                        </div>
                    )}
                    {activeTab === 'rumors' && (
                         <div>
                            {rumors.length > 0 ? (
                                <ul className="space-y-3 list-disc list-inside">
                                    {rumors.map(rumor => (
                                        <li key={rumor.id} className="text-gray-400 italic">
                                            {rumor.description}
                                        </li>
                                    ))}
                                </ul>
                            ) : (
                                <div className="flex items-center justify-center h-full text-gray-500">
                                    <p>坊间一片寂静，暂无传闻。</p>
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

export default JournalScreen;