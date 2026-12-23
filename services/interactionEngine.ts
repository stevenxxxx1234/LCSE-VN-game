import { areOppositeSex, isFemaleSex } from './genderUtils';
// services/interactionEngine.ts
import { Character, StorySegment, RelationshipState } from '../types';
import { useCharacterStore } from '../stores/useCharacterStore';
import { mapAffinityValueToState } from './systemCalculator';
import { planPassiveAffinityDrift } from '../domain/affinityDriftRules';
import { normalizeAffinityRecords, applyAffinityDelta, calculateModeAffinityDelta, isEroticAffinityPair, type AffinityInteractionMode } from '../domain/affinityRules';
import { isRelationshipBlockedByProtagonistExclusive } from '../domain/characterPolicyRules';
import { buildCharacterBehaviorProfile } from '../domain/characterProfileRules';
import '../domain/v216ModelExtensions';

/**
 * 分析AI返回的结构化好感度数据，并更新角色之间的好感度。
 * 这是新版“天道敕令”互动裁决核心。
 * @param storySegment 最新的故事片段，其中包含 `affinityChanges` 数组
 * @param allCharacters 游戏中所有角色的完整数据列表，用于查找和更新
 */
export function updateAffinitiesFromStory(storySegment: StorySegment, allCharacters: Character[], mode: AffinityInteractionMode = 'story'): void {
    const { _internal_updateCharacter, protagonistId } = useCharacterStore.getState();
    const affinityChanges = storySegment.affinityChanges;

    if (!affinityChanges || affinityChanges.length === 0) {
        return; // 没有好感度变化，直接返回
    }

    const charMap = new Map(allCharacters.map(c => [c.name, c]));
    const updatesToBatch = new Map<string, Partial<Character>>();

    // 辅助函数，用于暂存角色更新，避免在循环中直接修改状态
    const stageUpdate = (charName: string, update: Partial<Character>) => {
        const existingUpdate = updatesToBatch.get(charName) || {};
        updatesToBatch.set(charName, { ...existingUpdate, ...update });
    };

    for (const change of affinityChanges) {
        const { source, target, change: value, reason } = change;

        const sourceChar = charMap.get(source);
        const targetChar = charMap.get(target);

        if (!sourceChar || !targetChar) {
            console.warn(`Affinity change skipped: Cannot find source "${source}" or target "${target}". Reason: ${reason}`);
            continue;
        }

        const canonicalSourceAffinities = normalizeAffinityRecords(sourceChar.affinities);
        let sourceToTargetAffinity = canonicalSourceAffinities.find(aff => aff.targetName === target);

        // **因果缔结法则 (The First Encounter Law)**
        // 如果好感度记录不存在，则视为首次有效互动，创建初始记录。
        if (!sourceToTargetAffinity) {
            const newAffinityRecord = { 
                targetName: target, 
                affinityValue: 0, // 初始值为0
                state: RelationshipState.NEUTRAL 
            };
            
            const newSourceAffinities = [...canonicalSourceAffinities, newAffinityRecord];
            stageUpdate(source, { affinities: newSourceAffinities });
            
            // 更新本地副本以便继续处理
            const updatedSourceChar = { ...sourceChar, affinities: newSourceAffinities };
            charMap.set(source, updatedSourceChar);
            sourceToTargetAffinity = newAffinityRecord;
        }

        // 应用本次互动的好感度变化
        const deltaMode = isEroticAffinityPair(mode, sourceChar.characterId, targetChar.characterId, protagonistId, sourceChar.gender, targetChar.gender) ? 'erotic' : 'story';
        const modeDelta = calculateModeAffinityDelta(value, deltaMode);
        const finalValue = applyAffinityDelta(sourceToTargetAffinity.affinityValue, modeDelta);
        
        const updatedSourceAffinities = charMap.get(source)!.affinities.map(aff => 
            aff.targetName === target
                ? { ...aff, affinityValue: finalValue, state: mapAffinityValueToState(finalValue) }
                : aff
        );
        
        stageUpdate(source, { affinities: updatedSourceAffinities });
        charMap.set(source, { ...charMap.get(source)!, affinities: updatedSourceAffinities });
    }

    // 一次性应用所有批处理的更新
    for (const [charName, updates] of updatesToBatch.entries()) {
        _internal_updateCharacter(charName, updates);
    }
}


/**
 * 根据非互动下的“异性吸引力绝对公式”，计算并应用好感度的被动漂移。
 * @param characters 游戏中所有角色的列表
 * @param daysPassed 流逝的天数
 */
export function applyPassiveAffinityDrift(characters: Character[], daysPassed: number): void {
    if (!Number.isFinite(daysPassed) || daysPassed <= 0 || characters.length < 2) return;
    const characterStore = useCharacterStore.getState();
    const protagonistId = characterStore.protagonistId;
    const candidates: Array<{
        femaleCharacterId: string;
        targetName: string;
        maleCharm: number;
        femalePrefersStrength: boolean;
        affinities: Character['affinities'];
    }> = [];
    const originalAffinitiesByFemale = new Map<string, Character['affinities']>();

    for (let i = 0; i < characters.length; i++) {
        for (let j = i + 1; j < characters.length; j++) {
            const charA = characters[i];
            const charB = characters[j];
            if (!areOppositeSex(charA.gender, charB.gender)) continue;
            const [female, male] = isFemaleSex(charA.gender) ? [charA, charB] : [charB, charA];
            if (!female.characterId || !male.characterId) continue;
            // A protagonist-exclusive woman cannot acquire passive attraction from
            // any other male NPC; the protagonist remains the only allowed exception.
            if (isRelationshipBlockedByProtagonistExclusive(female, male, protagonistId)) continue;
            const hasExistingLink = (female.affinities || []).some(row => row.targetName === male.name);
            if (!hasExistingLink) continue;
            const canonicalAffinities = normalizeAffinityRecords(female.affinities || []);
            originalAffinitiesByFemale.set(female.characterId, canonicalAffinities);
            candidates.push({
                femaleCharacterId: female.characterId,
                targetName: male.name,
                maleCharm: male.charm,
                femalePrefersStrength: buildCharacterBehaviorProfile(female).preferences.text.includes('强大'),
                affinities: canonicalAffinities,
            });
        }
    }

    const planned = planPassiveAffinityDrift(candidates, daysPassed);
    for (const [femaleCharacterId, affinities] of planned) {
        const originalAffinities = originalAffinitiesByFemale.get(femaleCharacterId) || [];
        const nextAffinities = affinities.map((record, index) => {
            // Only recompute the state of records whose shared numeric value changed.
            if (record === originalAffinities[index]) return record;
            return { ...record, state: mapAffinityValueToState(record.affinityValue) };
        });
        characterStore._internal_updateCharacter(femaleCharacterId, { affinities: nextAffinities }, {
            origin: 'world:passive-affinity-drift',
            parameters: { daysPassed, updatedTargetCount: candidates.filter(row => row.femaleCharacterId === femaleCharacterId).length },
        });
    }
}
