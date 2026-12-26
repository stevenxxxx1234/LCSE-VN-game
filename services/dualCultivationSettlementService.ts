import type { DualCultivationScenePlan } from '../domain/dualCultivationSceneRules';
import {
  calculateDualCultivationSceneAdditionalEpGain,
  calculateDualCultivationSceneEpGain,
  addDualCultivationSceneEp,
} from '../domain/dualCultivationSceneRules';
import { resolveAuthoritativeEP } from '../domain/numericCalculationRules';
import { useCharacterStore } from '../stores/useCharacterStore';
import { updateCharacterByIdAuthoritatively } from './authoritativeCharacterService';

/**
 * PRE-04 authoritative settlement for an already committed scene snapshot.
 * The caller's world.advance command owns the cross-store transaction; each
 * Character write joins that transaction through the authoritative service.
 */
export async function settleCommittedDualCultivationScene(
    segmentId: string,
    plan: DualCultivationScenePlan,
): Promise<{ segmentId: string; rulesetId: string; durationHours: number; entries: Array<{
    characterId: string; targetSceneEpGain: number; passiveBaselineEp: number;
    additionalSceneEpGain: number; beforeEp: number; afterEp: number;
}> }> {
    if (!segmentId || plan.durationHours <= 0 || !Number.isInteger(plan.durationHours)) {
        throw new Error('DUAL_CULTIVATION_SETTLEMENT_REFERENCE_INVALID');
    }
    const contributions = [plan.protagonist, ...plan.participants];
    const ids = contributions.map(row => row.characterId);
    if (ids.some(id => !id) || new Set(ids).size !== ids.length) {
        throw new Error('DUAL_CULTIVATION_SETTLEMENT_CHARACTER_IDS_INVALID');
    }
    const entries: Array<{
        characterId: string;
        targetSceneEpGain: number;
        passiveBaselineEp: number;
        additionalSceneEpGain: number;
        beforeEp: number;
        afterEp: number;
    }> = [];
    for (const contribution of contributions) {
        const matches = useCharacterStore.getState().getAllCharacters()
            .filter(character => character.characterId === contribution.characterId);
        if (matches.length !== 1) throw new Error('DUAL_CULTIVATION_SETTLEMENT_TARGET_NOT_UNIQUE');
        const current = matches[0];
        if ((current as typeof current & { lifeStatus?: string }).lifeStatus === 'deceased') {
            throw new Error('DUAL_CULTIVATION_SETTLEMENT_TARGET_DECEASED');
        }
        const stats = current.combatStats;
        const beforeEp = resolveAuthoritativeEP(
            stats?.cultivationEP, stats?.cultivationLevel?.tier ?? 0, stats?.cultivationLevel?.subTier ?? 0,
        );
        const targetSceneEpGain = calculateDualCultivationSceneEpGain(contribution, plan.durationHours);
        const additionalSceneEpGain = calculateDualCultivationSceneAdditionalEpGain(contribution, plan.durationHours);
        const afterEp = addDualCultivationSceneEp(beforeEp, additionalSceneEpGain);
        const store = useCharacterStore.getState();
        const projected = store.sanitizeAndCalculateStats({
            ...current,
            combatStats: { ...stats, cultivationEP: afterEp },
        }, current);
        const expectedEntityVersion = (current as typeof current & { entityVersion?: number }).entityVersion;
        const childCommandId = `dual-cultivation:scene:${segmentId}:${contribution.characterId}`;
        await updateCharacterByIdAuthoritatively(
            contribution.characterId,
            { combatStats: projected.combatStats },
            'dual-cultivation:scene-settlement',
            expectedEntityVersion,
            childCommandId,
        );
        const readback = useCharacterStore.getState().getAllCharacters()
            .filter(character => character.characterId === contribution.characterId);
        if (readback.length !== 1) throw new Error('DUAL_CULTIVATION_SETTLEMENT_READBACK_NOT_UNIQUE');
        const readbackStats = readback[0].combatStats;
        const readbackEp = resolveAuthoritativeEP(
            readbackStats?.cultivationEP,
            readbackStats?.cultivationLevel?.tier ?? 0,
            readbackStats?.cultivationLevel?.subTier ?? 0,
        );
        const tolerance = Math.max(1e-9, Math.abs(afterEp) * 1e-10);
        if (!Number.isFinite(readbackEp) || Math.abs(readbackEp - afterEp) > tolerance) {
            throw new Error('DUAL_CULTIVATION_SETTLEMENT_EP_READBACK_MISMATCH');
        }
        entries.push({
            characterId: contribution.characterId,
            targetSceneEpGain,
            passiveBaselineEp: contribution.baselinePassiveCultivationEpPerHour * plan.durationHours,
            additionalSceneEpGain,
            beforeEp,
            afterEp: readbackEp,
        });
    }
    return {
        segmentId,
        rulesetId: plan.rulesetId,
        durationHours: plan.durationHours,
        entries,
    };
}
