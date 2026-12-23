import React, { useEffect, useState } from 'react';
import { useGameStore } from '../stores/useGameStore';
import * as actionHandler from '../services/actionHandler';
import { useJournalStore } from '../stores/useJournalStore';
import { useInteractionStore } from '../stores/useInteractionStore';
import { useCharacterStore } from '../stores/useCharacterStore';
import EditableNameButton from './EditableNameButton';
import InteractionInstructionDialog from './InteractionInstructionDialog';

interface StoryInteractionPanelProps {
    isVisible: boolean;
    isEroticMode?: boolean;
}

const StoryInteractionPanel: React.FC<StoryInteractionPanelProps> = ({ isVisible, isEroticMode = false }) => {
    const { storyInteractionTargets, toggleStoryInteractionTarget } = useInteractionStore();
    const { getAllCharacters } = useCharacterStore();
    const isLoading = useGameStore(state => state.isLoading);
    const [selectedAction, setSelectedAction] = useState<{ label: string; prompt: string } | null>(null);
    const characterMap = new Map(getAllCharacters().map(c => [c.name, c]));

    const targetCharacters = storyInteractionTargets
        .map(name => characterMap.get(name))
        .filter((c): c is import('../types').Character => !!c);

    useEffect(() => {
        if (isEroticMode) setSelectedAction(null);
    }, [isEroticMode]);

    if (!isVisible) return null;

    // Keep the original shortcut prompt semantics exactly; this is only a prompt builder.
    // Missing display entities do not silently rewrite the user's selected target names.
    const targetText = storyInteractionTargets.join('、');
    const storyActions = [
        { label: '聊天', prompt: `与 ${targetText} 进行交谈` },
        { label: '赠礼', prompt: `向 ${targetText} 赠送礼物` },
        { label: '战斗', prompt: `与 ${targetText} 发生战斗` },
        { label: '切磋', prompt: `与 ${targetText} 进行切磋` },
    ];

    const confirmAction = async (prompt: string): Promise<boolean> => {
        const trackedGoal = useJournalStore.getState().getTrackedGoal();
        // The UI label is 剧情互动模式. The existing protocol contract calls this
        // entry point `story`; it is not a separate story-world or character model.
        return actionHandler.dispatchGameAction({
            mode: 'story', source: 'story-panel-action', prompt,
            generateText: true, hoursToAdvance: 1, trackedGoal,
        });
    };

    return (
        <>
            <div className={`fixed bottom-16 right-4 z-30 bg-gray-800 bg-opacity-80 backdrop-blur-sm p-3 rounded-lg shadow-lg w-60 max-h-[30vh] overflow-y-auto hide-scrollbar animate-fade-in-up flex flex-col gap-2 ${isEroticMode ? 'opacity-50 pointer-events-none select-none' : ''}`}>
                {isEroticMode && <div aria-hidden="true" className="absolute inset-0 z-20 rounded-lg bg-white/25 pointer-events-auto" />}
                <h3 className="text-base font-bold text-indigo-300 mb-1 text-center">剧情互动目标</h3>

                {targetCharacters.length > 0 ? (
                    <div className="space-y-2 max-h-48 overflow-y-auto pr-2">
                        {targetCharacters.map(char => (
                            <div key={char.characterId || char.name} className="flex items-center justify-between gap-2 p-1 bg-gray-900/50 rounded">
                                <div className="flex-grow">
                                    <EditableNameButton
                                        initialName={char.name}
                                        gender={char.gender}
                                        onSave={(newName) => actionHandler.renameCharacter(char.name, newName)}
                                    />
                                </div>
                                <button
                                    type="button"
                                    onClick={() => toggleStoryInteractionTarget(char.name)}
                                    className="w-6 h-6 bg-red-600 text-white rounded-full flex items-center justify-center text-xs font-bold hover:bg-red-500 flex-shrink-0"
                                    title={`从目标中移除 ${char.name}`}
                                >
                                    &times;
                                </button>
                            </div>
                        ))}
                    </div>
                ) : (
                    <p className="text-xs text-gray-400 text-center py-4">从右侧“在场角色”面板中<br/>点击“剧情互动”按钮添加目标。</p>
                )}

                {targetCharacters.length > 0 && (
                    <div className="pt-2 border-t border-gray-700">
                        <div className="grid grid-cols-2 gap-2">
                            {storyActions.map(action => (
                                <button
                                    key={action.label}
                                    type="button"
                                    onClick={() => setSelectedAction(action)}
                                    disabled={isLoading}
                                    className="py-2 px-3 bg-gray-700 text-white rounded-md hover:bg-indigo-600 text-sm transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                                >
                                    {action.label}
                                </button>
                            ))}
                        </div>
                    </div>
                )}
            </div>

            <InteractionInstructionDialog
                isOpen={!isEroticMode && !!selectedAction}
                modeLabel="剧情互动模式"
                actionLabel={selectedAction?.label || ''}
                basePrompt={selectedAction?.prompt || ''}
                accent="indigo"
                onCancel={() => setSelectedAction(null)}
                onConfirm={confirmAction}
            />
        </>
    );
};

export default StoryInteractionPanel;
