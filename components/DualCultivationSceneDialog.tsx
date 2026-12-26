import React, { useEffect, useRef, useState } from 'react';
import { composeShortcutInstruction } from '../domain/interactionInstruction';
import { isFemaleGenderLabel } from '../domain/genderRules';
import { normalizeAbilityList, type AbilityRecord } from '../domain/abilityCatalog';
import { dispatchGameAction } from '../services/actionHandler';
import { useCharacterStore } from '../stores/useCharacterStore';
import { useInteractionStore } from '../stores/useInteractionStore';
import { useEroticVideoPlaybackStore } from '../stores/useEroticVideoPlaybackStore';

interface DualCultivationSceneDialogProps {
    isOpen: boolean;
    onCancel: () => void;
}
interface FemaleTargetOption {
    characterId: string;
    name: string;
    abilities: AbilityRecord[];
    activeDualMainHeartId?: string;
}
const isEligibleDualAbility = (ability: AbilityRecord): boolean => {
    const marked = ability.dualCultivation === true
        || ability.subCategory === '双修'
        || ability.effectProfile?.techniqueEffectKind === 'dualCultivation';
    if (!marked || ability.femaleOnly !== true || ability.femaleNpcOnly !== true) return false;
    return (ability.category === 'technique'
        && (ability.subCategory === '主修心法' || ability.subCategory === '辅助功法'))
        || (ability.category === 'secret_art' && ability.subCategory === '双修');
};

const DualCultivationSceneDialog: React.FC<DualCultivationSceneDialogProps> = ({ isOpen, onCancel }) => {
    const interactionTargets = useInteractionStore(state => state.interactionTargets);
    const eroticVideos = useInteractionStore(state => state.eroticVideos);
    const triggerEroticVideoFromUi = useEroticVideoPlaybackStore(state => state.triggerEroticVideoFromUi);
    const [selectedCharacterIds, setSelectedCharacterIds] = useState<string[]>([]);
    const [selectedAbilityIds, setSelectedAbilityIds] = useState<Record<string, string[]>>({});
    const [durationValue, setDurationValue] = useState('1');
    const [durationUnit, setDurationUnit] = useState<'hours' | 'days' | 'months' | 'years'>('days');
    const [supplementalInstruction, setSupplementalInstruction] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const submittingRef = useRef(false);
    const [errorMessage, setErrorMessage] = useState('');

    // Read from the existing Character authority and current erotic-mode target list.
    // Selected targets are passed request-locally; neither mode selector is changed.
    const store = useCharacterStore.getState();
    const protagonist = store.getProtagonist();
    const characters = store.getAllCharacters();
    const targetOptions: FemaleTargetOption[] = [];
    const seenCharacterIds = new Set<string>();
    for (const name of interactionTargets) {
        const matches = characters.filter(character => character.name === name);
        if (matches.length !== 1) continue;
        const character = matches[0];
        if (!character.characterId || character.characterId === protagonist?.characterId
            || !isFemaleGenderLabel(character.gender)
            || (character as typeof character & { lifeStatus?: string }).lifeStatus === 'deceased'
            || seenCharacterIds.has(character.characterId)) continue;
        const abilities = normalizeAbilityList(character.skills || []).filter(isEligibleDualAbility);
        if (!abilities.length) continue;
        const activeId = (character as typeof character & { activeCultivationMethodId?: string }).activeCultivationMethodId;
        const activeDualMainHeartId = abilities.find(row => row.id === activeId
            && row.category === 'technique' && row.subCategory === '主修心法')?.id;
        targetOptions.push({ characterId: character.characterId, name, abilities, activeDualMainHeartId });
        seenCharacterIds.add(character.characterId);
    }
    const targetSignature = targetOptions.map(row =>
        `${row.characterId}:${row.abilities.map(ability => ability.id).join(',')}:${row.activeDualMainHeartId || ''}`,
    ).join('|');

    useEffect(() => {
        if (!isOpen) return;
        setSelectedCharacterIds(targetOptions.map(row => row.characterId));
        setSelectedAbilityIds(Object.fromEntries(targetOptions.map(row => [
            row.characterId,
            row.activeDualMainHeartId ? [row.activeDualMainHeartId] : [],
        ])));
        setDurationValue('1');
        setDurationUnit('days');
        setSupplementalInstruction('');
        setSubmitting(false);
        submittingRef.current = false;
        setErrorMessage('');
    }, [isOpen, targetSignature]);

    useEffect(() => {
        if (!isOpen) return;
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape' && !submitting) onCancel();
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [isOpen, submitting, onCancel]);

    const multiplier = durationUnit === 'hours' ? 1
        : durationUnit === 'days' ? 24
            : durationUnit === 'months' ? 24 * 30 : 24 * 365;
    const parsedDuration = Number(durationValue);
    const durationHours = parsedDuration * multiplier;
    const durationValid = Number.isInteger(parsedDuration) && parsedDuration > 0
        && Number.isSafeInteger(durationHours) && durationHours <= 24 * 365 * 10;

    if (!isOpen) return null;

    const toggleParticipant = (characterId: string, checked: boolean) => {
        setSelectedCharacterIds(current => checked
            ? [...new Set([...current, characterId])]
            : current.filter(id => id !== characterId));
        setErrorMessage('');
    };
    const toggleAbility = (characterId: string, abilityId: string, checked: boolean) => {
        setSelectedAbilityIds(current => {
            const currentIds = current[characterId] || [];
            return {
                ...current,
                [characterId]: checked
                    ? [...new Set([...currentIds, abilityId])]
                    : currentIds.filter(id => id !== abilityId),
            };
        });
        setErrorMessage('');
    };

    const handleSubmit = async (event: React.FormEvent) => {
        event.preventDefault();
        if (submittingRef.current) return;
        if (!durationValid) {
            setErrorMessage('持续时间必须是正整数，且不能超过十年。月份按 30 天、年份按 365 天换算。');
            return;
        }
        const selectedTargets = targetOptions.filter(row => selectedCharacterIds.includes(row.characterId));
        if (!selectedTargets.length) {
            setErrorMessage('请至少选择一位女性 NPC。');
            return;
        }
        const participants = selectedTargets.map(target => ({
            characterId: target.characterId,
            abilityIds: (selectedAbilityIds[target.characterId] || [])
                .filter(id => target.abilities.some(row => row.id === id)),
        }));
        if (participants.some(row => row.abilityIds.length === 0)) {
            setErrorMessage('每位参与双修的女性 NPC 必须至少选择一项自己持有的女性专属双修功法。');
            return;
        }

        const targetNames = selectedTargets.map(row => row.name);
        const abilityText = selectedTargets.map(target => {
            const selectedIds = participants.find(row => row.characterId === target.characterId)?.abilityIds || [];
            const names = target.abilities.filter(row => selectedIds.includes(row.id)).map(row => row.name);
            return `- ${target.name}：${names.join('、')}`;
        }).join('\n');
        const durationLabel = durationUnit === 'hours' ? '小时'
            : durationUnit === 'days' ? '天'
                : durationUnit === 'months' ? '个月（按 30 天）' : '年（按 365 天）';
        const basePrompt = [
            '在现有情爱交互模式中，与下列已选女性 NPC 进行双修场景叙事。',
            '严格保持当前角色身份、已持有功法、既有关联关系和场景参与者；不得将双修功法用于战斗、普通单人修炼或其他场景。',
            '双修参与者与各自选用的功法：',
            abilityText,
            `本次双修持续时间：${parsedDuration} ${durationLabel}（${durationHours} 小时）。`,
            '根据持续时间呈现连续且合理的场景叙事，不要伪造未选择的参与者或功法。',
        ].join('\n');
        let prompt: string;
        try {
            prompt = composeShortcutInstruction(basePrompt, supplementalInstruction);
        } catch (error) {
            setErrorMessage(error instanceof Error ? error.message : '补充指令无效。');
            return;
        }

        submittingRef.current = true;
        setSubmitting(true);
        setErrorMessage('');
        try {
            try {
                triggerEroticVideoFromUi(prompt, targetNames, eroticVideos);
            } catch (videoError) {
                console.error('本地快捷情爱视频启动失败；双修场景仍独立继续', videoError);
            }
            const accepted = await dispatchGameAction({
                mode: 'erotic',
                source: 'erotic-panel-action',
                prompt,
                generateText: true,
                hoursToAdvance: durationHours,
                targetNames,
                dualCultivationScene: { durationHours, participants },
            });
            if (!accepted) {
                setErrorMessage('双修场景未被系统接受。请确认参与者仍然存在、持有对应功法且满足当前场景条件。');
                return;
            }
            onCancel();
        } catch (error) {
            setErrorMessage(error instanceof Error ? error.message : '双修场景提交失败，请检查后重试。');
        } finally {
            submittingRef.current = false;
            setSubmitting(false);
        }
    };

    return (
        <div
            className="fixed inset-0 z-[90] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
            role="presentation"
            onMouseDown={event => { if (event.target === event.currentTarget && !submitting) onCancel(); }}
        >
            <form
                role="dialog"
                aria-modal="true"
                aria-labelledby="dual-cultivation-dialog-title"
                className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-xl border border-pink-500/70 bg-gray-900 text-gray-100 shadow-2xl p-5 flex flex-col gap-4"
                onSubmit={handleSubmit}
                onMouseDown={event => event.stopPropagation()}
            >
                <div className="flex items-start justify-between gap-3">
                    <div>
                        <p className="text-xs text-gray-400">情爱交互模式 · 专用双修场景</p>
                        <h3 id="dual-cultivation-dialog-title" className="text-lg font-bold mt-1">双修参与者、功法与持续时间</h3>
                    </div>
                    <button type="button" onClick={onCancel} disabled={submitting}
                        className="text-gray-400 hover:text-white text-2xl leading-none disabled:opacity-40" aria-label="关闭">×</button>
                </div>

                {targetOptions.length === 0 ? (
                    <div className="rounded-lg border border-amber-700/70 bg-amber-950/30 p-3 text-sm text-amber-200">
                        当前情爱互动目标中没有可参与双修的女性 NPC。请先在原情爱互动目标列表中选择女性 NPC，并确认其持有女性专属双修功法。
                    </div>
                ) : (
                    <div className="flex flex-col gap-3">
                        <p className="text-xs text-gray-400">只列出当前情爱模式已选目标中、身份唯一且持有合规双修功法的女性 NPC。不会更改原目标列表。</p>
                        {targetOptions.map(target => {
                            const participantSelected = selectedCharacterIds.includes(target.characterId);
                            return (
                                <section key={target.characterId} className="rounded-lg border border-gray-700 bg-gray-800/70 p-3 flex flex-col gap-2">
                                    <label className="flex items-center gap-2 font-semibold">
                                        <input type="checkbox" checked={participantSelected}
                                            onChange={event => toggleParticipant(target.characterId, event.target.checked)}
                                            disabled={submitting} />
                                        <span>{target.name}</span>
                                    </label>
                                    <div className="pl-6 flex flex-col gap-2">
                                        {target.abilities.map(ability => {
                                            const checked = (selectedAbilityIds[target.characterId] || []).includes(ability.id);
                                            return (
                                                <label key={ability.id} className="flex items-start gap-2 text-sm">
                                                    <input type="checkbox" checked={checked}
                                                        onChange={event => toggleAbility(target.characterId, ability.id, event.target.checked)}
                                                        disabled={submitting || !participantSelected} />
                                                    <span>
                                                        <span className="font-medium">{ability.name}</span>
                                                        <span className="block text-xs text-gray-400">{ability.category} · {ability.subCategory} · 当前熟练度 {ability.proficiency}</span>
                                                        {ability.id === target.activeDualMainHeartId && (
                                                            <span className="block text-xs text-pink-300">当前主修双修心法 · 默认选中</span>
                                                        )}
                                                    </span>
                                                </label>
                                            );
                                        })}
                                    </div>
                                </section>
                            );
                        })}
                    </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <label className="flex flex-col gap-1 sm:col-span-1">
                        <span className="text-sm font-medium">持续时间</span>
                        <input type="number" min="1" step="1" value={durationValue}
                            onChange={event => { setDurationValue(event.target.value); setErrorMessage(''); }}
                            disabled={submitting}
                            className="rounded-lg bg-gray-800 border border-gray-600 p-2 text-sm text-white" />
                    </label>
                    <label className="flex flex-col gap-1 sm:col-span-2">
                        <span className="text-sm font-medium">时间单位</span>
                        <select value={durationUnit} onChange={event => {
                            setDurationUnit(event.target.value as typeof durationUnit);
                            setErrorMessage('');
                        }} disabled={submitting}
                            className="rounded-lg bg-gray-800 border border-gray-600 p-2 text-sm text-white">
                            <option value="hours">小时</option>
                            <option value="days">天</option>
                            <option value="months">个月（30 天）</option>
                            <option value="years">年（365 天）</option>
                        </select>
                    </label>
                </div>
                <p className="text-xs text-gray-400">
                    换算结果：{durationValid ? `${durationHours.toLocaleString()} 小时` : '无效时间'}。最长十年；本轮世界时间只推进一次。
                </p>
                <label className="flex flex-col gap-2">
                    <span className="text-sm font-medium">补充场景要求（可选）</span>
                    <textarea rows={3} maxLength={2000} value={supplementalInstruction}
                        onChange={event => { setSupplementalInstruction(event.target.value); setErrorMessage(''); }}
                        disabled={submitting}
                        className="w-full resize-y min-h-24 rounded-lg bg-gray-800 border border-gray-600 p-3 text-sm text-white outline-none focus:ring-2 focus:ring-pink-500"
                        placeholder="补充场景环境、叙事节奏或其他要求，不会改变角色持有的权威功法与修为计算。" />
                    <span className="text-xs text-gray-500 text-right">{supplementalInstruction.length}/2000</span>
                </label>
                <p className="text-xs text-gray-400">
                    确认后使用现有情爱交互模式生成场景；修为变化由游戏系统根据当前角色数据结算。取消不会生成文本、推进时间或修改角色。
                </p>
                {errorMessage && <p role="alert" className="text-sm text-red-300">{errorMessage}</p>}
                <div className="flex justify-end gap-2 pt-1">
                    <button type="button" onClick={onCancel} disabled={submitting}
                        className="px-4 py-2 rounded-lg bg-gray-700 hover:bg-gray-600 text-sm disabled:opacity-50">取消</button>
                    <button type="submit" disabled={submitting || !targetOptions.length}
                        className="px-4 py-2 rounded-lg text-white text-sm font-semibold bg-pink-600 hover:bg-pink-500 focus:outline-none focus:ring-2 focus:ring-pink-400 disabled:opacity-50">
                        {submitting ? '提交中…' : '确认并开始双修'}
                    </button>
                </div>
            </form>
        </div>
    );
};

export default DualCultivationSceneDialog;
