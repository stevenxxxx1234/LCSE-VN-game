import '../domain/mediaModelExtensions';
import { canonicalizeGender } from './genderUtils';
import { selectPortraitForNpc } from '../domain/portraitAssignmentRules';
import { getAllPortraitAssets, getPortraitAsset, withPortraitAssetMutationLock } from './portraitAssetService';
import { useCharacterStore } from '../stores/useCharacterStore';
import { useSettingsStore } from '../stores/useSettingsStore';
import { updateCharacterAuthoritatively } from './authoritativeCharacterService';
import { hasActiveTurnTransaction } from './turnTransaction';

async function waitForParentTransaction(): Promise<void> {
    const startedAt = Date.now();
    while (hasActiveTurnTransaction()) {
        if (Date.now() - startedAt > 15000) throw new Error('等待角色创建事务提交超时，已跳过自动立绘分配');
        await new Promise(resolve => setTimeout(resolve, 40));
    }
}

/** Auto-select a complete gender-matched pair for a newly created NPC only. */
export async function autoAssignPortraitForNewNpc(characterId: string): Promise<void> {
    await withPortraitAssetMutationLock(async () => {
        await waitForParentTransaction();
        const state = useCharacterStore.getState();
        const character = state.getAllCharacters().find(item => item.characterId === characterId);
        if (!character || character.portraitAssetId !== undefined) return;
        if (state.getProtagonist()?.characterId === characterId) return;

        const gender = canonicalizeGender(character.gender) === '女性' ? 'female' : 'male';
        const settings = useSettingsStore.getState();
        const enabled = gender === 'female' ? settings.autoAssignFemalePortraits : settings.autoAssignMalePortraits;
        if (!enabled) return;

        const candidates = (await getAllPortraitAssets()).filter(asset => asset.gender === gender).sort((a, b) => a.id - b.id);
        if (!candidates.length) return;

        const latest = useCharacterStore.getState().getAllCharacters().find(item => item.characterId === characterId);
        if (!latest || latest.portraitAssetId !== undefined) return;
        const latestSettings = useSettingsStore.getState();
        if (!(gender === 'female' ? latestSettings.autoAssignFemalePortraits : latestSettings.autoAssignMalePortraits)) return;

        const selected = selectPortraitForNpc(characterId, gender, candidates);
        if (!selected) return;
        // Re-read immediately before committing the reference. Deletion is serialized
        // by the same in-process lock and the service layer also checks live references.
        const stillAvailable = await getPortraitAsset(selected.id);
        if (!stillAvailable || stillAvailable.gender !== gender) return;
        await updateCharacterAuthoritatively(latest.characterId || latest.name, { portraitAssetId: selected.id }, 'portrait-library:auto-assign', latest.entityVersion || 0);
        await useCharacterStore.getState()._loadCharacterPortraits();
    });
}
