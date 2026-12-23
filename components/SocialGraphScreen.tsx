import React, { useState, useMemo } from 'react';
import { useCharacterStore } from '../stores/useCharacterStore';
import { useRelationStore, getDirectedAffinity } from '../stores/useRelationStore';
import { Character, AutonomousAffinityRecord, RelationshipState } from '../types';
import { mapAffinityValueToState } from '../services/systemCalculator';

type SortKey = 'affinity' | 'charm' | 'cultivation';
type SortOrder = 'asc' | 'desc';
type GenderFilter = 'all' | 'female' | 'male';
type ActiveTab = 'outgoing' | 'incoming';
type RelationshipRow = Character & { affinity: AutonomousAffinityRecord | null };

interface SocialGraphScreenProps {
    onClose: () => void;
    subjectCharacterId?: string | null;
    subjectName?: string | null;
    onSelectCharacter: (characterId: string | null, characterName: string) => void;
}

const STATE_STYLES: { [key: string]: string } = {
    [RelationshipState.HATRED]: 'text-red-400', [RelationshipState.DISGUST]: 'text-red-500', [RelationshipState.ANTAGONISM]: 'text-orange-400',
    [RelationshipState.INDIFFERENCE]: 'text-gray-400', [RelationshipState.NEUTRAL]: 'text-gray-300', [RelationshipState.NORMAL]: 'text-gray-200',
    [RelationshipState.FRIENDLY]: 'text-green-400', [RelationshipState.GOODWILL]: 'text-green-300', [RelationshipState.FAMILIAR]: 'text-cyan-300', [RelationshipState.DEVOTION]: 'text-cyan-200 font-bold',
};

const isSameCharacter = (a: Character, b: Character) =>
    (a.characterId && b.characterId && a.characterId === b.characterId) || a.name === b.name;

const SocialGraphScreen: React.FC<SocialGraphScreenProps> = ({ onClose, subjectCharacterId, subjectName, onSelectCharacter }) => {
    const rosterVersion = useCharacterStore(state => state.version);
    const relationEdges = useRelationStore(state => state.edges);
    const { getProtagonist, getAllCharacters } = useCharacterStore.getState();

    const [activeTab, setActiveTab] = useState<ActiveTab>('outgoing');
    const [genderFilter, setGenderFilter] = useState<GenderFilter>('all');
    const [sortConfig, setSortConfig] = useState<{ key: SortKey, order: SortOrder }>({ key: 'affinity', order: 'desc' });

    const protagonist = getProtagonist();
    const allCharacters = getAllCharacters();
    const subject = allCharacters.find(character => subjectCharacterId
        ? character.characterId === subjectCharacterId
        : subjectName ? character.name === subjectName : false) || protagonist;

    const processedData = useMemo(() => {
        if (!subject) return [] as RelationshipRow[];

        const data: RelationshipRow[] = [];
        const subjectEdges = Object.values(relationEdges).filter(edge => edge.met && (edge.a === subject.name || edge.b === subject.name));

        if (activeTab === 'outgoing') {
            if (subjectEdges.length > 0) {
                for (const edge of subjectEdges) {
                    const otherName = edge.a === subject.name ? edge.b : edge.a;
                    const target = allCharacters.find(character => character.name === otherName);
                    if (!target || isSameCharacter(target, subject)) continue;
                    const value = getDirectedAffinity(subject.name, otherName);
                    data.push({ ...target, affinity: { targetName: otherName, affinityValue: value, state: mapAffinityValueToState(value) } as AutonomousAffinityRecord });
                }
            } else {
                for (const affinity of subject.affinities || []) {
                    if (!affinity?.targetName || affinity.targetName === subject.name) continue;
                    const target = allCharacters.find(character => character.name === affinity.targetName);
                    if (target && !isSameCharacter(target, subject)) data.push({ ...target, affinity });
                }
            }
        } else {
            for (const character of allCharacters) {
                if (isSameCharacter(character, subject)) continue;
                const edge = subjectEdges.find(row => row.a === character.name || row.b === character.name);
                const affinity = (character.affinities || []).find(row => row.targetName === subject.name);
                if (!edge && !affinity) continue;
                const value = edge ? getDirectedAffinity(character.name, subject.name) : affinity!.affinityValue;
                data.push({
                    ...character,
                    affinity: affinity
                        ? { ...affinity, affinityValue: value }
                        : { targetName: subject.name, affinityValue: value, state: mapAffinityValueToState(value) } as AutonomousAffinityRecord,
                });
            }
        }

        let filteredData = genderFilter === 'all' ? data : data.filter(character =>
            genderFilter === 'female' ? character.gender.includes('女') : character.gender.includes('男'));

        filteredData = [...filteredData].sort((a, b) => {
            let valueA = 0;
            let valueB = 0;
            switch (sortConfig.key) {
                case 'affinity':
                    valueA = a.affinity?.affinityValue ?? -101;
                    valueB = b.affinity?.affinityValue ?? -101;
                    break;
                case 'charm':
                    valueA = a.charm;
                    valueB = b.charm;
                    break;
                case 'cultivation':
                    valueA = a.combatStats.cultivationEP;
                    valueB = b.combatStats.cultivationEP;
                    break;
            }
            if (valueA < valueB) return sortConfig.order === 'asc' ? -1 : 1;
            if (valueA > valueB) return sortConfig.order === 'asc' ? 1 : -1;
            return a.name.localeCompare(b.name, 'zh-CN');
        });
        return filteredData;
    }, [rosterVersion, subject, allCharacters, relationEdges, activeTab, genderFilter, sortConfig]);

    if (!protagonist || !subject) return null;

    return (
        <div className="fixed inset-0 bg-black bg-opacity-70 z-40 flex items-center justify-center animate-fade-in" onClick={onClose}>
            <div className="bg-gray-800 rounded-lg shadow-2xl w-full max-w-4xl h-[90vh] flex flex-col overflow-hidden" onClick={(event) => event.stopPropagation()}>
                <div className="flex justify-between items-center p-4 border-b border-gray-700 flex-shrink-0">
                    <div className="flex items-center gap-2">
                        <button onClick={() => setActiveTab('outgoing')} className={`px-4 py-2 text-lg rounded-md transition-colors ${activeTab === 'outgoing' ? 'bg-indigo-600 text-white' : 'text-gray-400 hover:bg-gray-700'}`}>{subject.name} 的关系</button>
                        <button onClick={() => setActiveTab('incoming')} className={`px-4 py-2 text-lg rounded-md transition-colors ${activeTab === 'incoming' ? 'bg-indigo-600 text-white' : 'text-gray-400 hover:bg-gray-700'}`}>他人对 {subject.name} 的关系</button>
                    </div>
                    <button onClick={onClose} className="text-gray-400 hover:text-white transition-colors" aria-label="关闭人际关系详单">
                        <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                    </button>
                </div>

                <div className="flex items-center justify-between p-4 border-b border-gray-700 flex-shrink-0 bg-gray-900/30">
                    <div className="flex gap-2">
                        <span className="text-sm text-gray-300 my-auto">筛选:</span>
                        <button onClick={() => setGenderFilter('all')} className={`px-3 py-1 text-xs rounded ${genderFilter === 'all' ? 'bg-indigo-500 text-white' : 'bg-gray-600'}`}>全部</button>
                        <button onClick={() => setGenderFilter('female')} className={`px-3 py-1 text-xs rounded ${genderFilter === 'female' ? 'bg-pink-500 text-white' : 'bg-gray-600'}`}>女</button>
                        <button onClick={() => setGenderFilter('male')} className={`px-3 py-1 text-xs rounded ${genderFilter === 'male' ? 'bg-sky-500 text-white' : 'bg-gray-600'}`}>男</button>
                    </div>
                    <div className="flex gap-2 items-center">
                        <span className="text-sm text-gray-300">排序:</span>
                        <select value={sortConfig.key} onChange={event => setSortConfig(current => ({ ...current, key: event.target.value as SortKey }))} className="bg-gray-700 text-white text-sm rounded px-2 py-1">
                            <option value="affinity">好感度</option>
                            <option value="charm">魅力值</option>
                            <option value="cultivation">修为</option>
                        </select>
                        <button onClick={() => setSortConfig(current => ({ ...current, order: current.order === 'asc' ? 'desc' : 'asc' }))} className="px-2 py-1 text-xs rounded bg-gray-600">{sortConfig.order === 'asc' ? '↑' : '↓'}</button>
                    </div>
                </div>

                <div className="flex-grow p-4 overflow-y-auto">
                    {processedData.length > 0 ? (
                        <ul className="space-y-3">
                            {processedData.map(character => (
                                <li key={character.characterId || character.name} className="flex items-center gap-4 p-3 bg-gray-900/50 rounded-md">
                                    <div className="flex-shrink-0 w-12 h-12 bg-gray-700 rounded-full overflow-hidden">
                                        {character.portraitUrl && <img src={character.portraitUrl} alt={character.name} className="w-full h-full object-cover" />}
                                    </div>
                                    <div className="flex-grow min-w-0">
                                        <button type="button" onClick={() => onSelectCharacter(character.characterId || null, character.name)} className="font-bold text-white hover:text-cyan-300 hover:underline text-left">{character.name}</button>
                                        <p className="text-xs text-gray-400">{character.combatStats.cultivationLevel.name} / {character.charm}魅力</p>
                                    </div>
                                    <div className="text-right flex-shrink-0 w-24">
                                        <p className={`font-semibold text-lg ${STATE_STYLES[character.affinity?.state ?? RelationshipState.NEUTRAL]}`}>{character.affinity?.state ?? '未知'}</p>
                                        <p className="font-mono text-sm text-gray-400">{character.affinity?.affinityValue ?? '--'}</p>
                                    </div>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <div className="flex items-center justify-center h-full text-gray-500">
                            <p>暂无符合条件的人际关系。</p>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};


export default SocialGraphScreen;
