import type { PortraitAssetGender } from './portraitAssetTypes';

export interface PortraitAssetChoice {
    id: number;
    gender: PortraitAssetGender;
}

function stableHash(value: string): number {
    let hash = 2166136261;
    for (let i = 0; i < value.length; i += 1) {
        hash ^= value.charCodeAt(i);
        hash = Math.imul(hash, 16777619);
    }
    return hash >>> 0;
}

/** Select only a complete-pair candidate in the NPC's gender library, deterministically. */
export function selectPortraitForNpc<T extends PortraitAssetChoice>(
    characterId: string,
    gender: PortraitAssetGender,
    assets: T[],
): T | null {
    if (!characterId || (gender !== 'male' && gender !== 'female')) return null;
    const candidates = assets.filter(asset => asset.gender === gender && Number.isSafeInteger(asset.id) && asset.id > 0)
        .slice().sort((a, b) => a.id - b.id);
    if (!candidates.length) return null;
    return candidates[stableHash(characterId) % candidates.length];
}
