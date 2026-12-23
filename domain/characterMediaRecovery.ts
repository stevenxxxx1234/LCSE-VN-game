export interface CharacterMediaJournalIdentity {
    kind: 'rename' | 'delete' | 'replace';
    characterId: string;
    characterName: string;
    newName?: string;
    entityVersionBefore?: number;
    entityVersionAfter?: number;
}

export interface CharacterMediaIdentity {
    characterId?: string;
    name: string;
    entityVersion?: number;
}

export interface CharacterMediaOwnershipRecord {
    characterId?: string;
    displayName: string;
}

export type CharacterMediaRecoveryDecision = 'commit' | 'rollback' | 'discard' | 'preserve';
export type CharacterMediaOwnershipDecision = 'keep' | 'remove';

/** Resolve media journal ownership only from the stable CharacterId, never name alone. */
export function decideCharacterMediaRecovery(
    operation: CharacterMediaJournalIdentity,
    characters: CharacterMediaIdentity[],
): CharacterMediaRecoveryDecision {
    const identity = characters.find(character => character.characterId === operation.characterId);
    if (operation.kind === 'rename') {
        if (identity?.name === operation.newName) return 'commit';
        if (identity?.name === operation.characterName) return 'rollback';
        return identity ? 'preserve' : 'discard';
    }
    if (operation.kind === 'delete') {
        if (!identity) return 'commit';
        if (identity.name === operation.characterName) return 'rollback';
        return 'preserve';
    }
    if (!identity) return 'discard';
    const before = operation.entityVersionBefore;
    const after = operation.entityVersionAfter;
    const current = identity.entityVersion;
    if (!Number.isInteger(before) || !Number.isInteger(after) || !Number.isInteger(current)) return 'preserve';
    if (current! >= after!) return 'commit';
    if (current === before) return 'rollback';
    return 'preserve';
}

/**
 * Media created before CharacterId ownership was persisted cannot safely be
 * assigned by display name: a newly-created person may deliberately reuse a
 * deleted person's display name. Keep only exact identity + current-name rows.
 */
export function decideCharacterMediaOwnership(
    record: CharacterMediaOwnershipRecord,
    characters: CharacterMediaIdentity[],
): CharacterMediaOwnershipDecision {
    if (!record.characterId) return 'remove';
    const owner = characters.find(character => character.characterId === record.characterId);
    return owner?.name === record.displayName ? 'keep' : 'remove';
}

/** Reject malformed on-disk media journal entries before they can mutate any key. */
export function isValidCharacterMediaJournalEntry(value: unknown): value is CharacterMediaJournalIdentity & {
    id: string;
    imageTypes: Array<'portrait' | 'fullBody'>;
    beforeImages: Record<string, { id: string; characterId?: string; file?: unknown }>;
    createdAt: number;
} {
    if (!value || typeof value !== 'object') return false;
    const entry = value as Record<string, unknown>;
    if (typeof entry.id !== 'string' || !entry.id.trim()) return false;
    if (!['rename', 'delete', 'replace'].includes(String(entry.kind))) return false;
    if (typeof entry.characterId !== 'string' || !entry.characterId.trim()) return false;
    if (typeof entry.characterName !== 'string' || !entry.characterName.trim()) return false;
    if (!Number.isFinite(entry.createdAt)) return false;
    if (!Array.isArray(entry.imageTypes) || entry.imageTypes.length < 1 || entry.imageTypes.length > 2) return false;
    if (entry.imageTypes.some(type => type !== 'portrait' && type !== 'fullBody')) return false;
    if (new Set(entry.imageTypes).size !== entry.imageTypes.length) return false;
    if (!entry.beforeImages || typeof entry.beforeImages !== 'object' || Array.isArray(entry.beforeImages)) return false;

    const kind = entry.kind as 'rename' | 'delete' | 'replace';
    const characterId = entry.characterId as string;
    const characterName = entry.characterName as string;
    const imageTypes = entry.imageTypes as Array<'portrait' | 'fullBody'>;
    const beforeImages = entry.beforeImages as Record<string, unknown>;
    const beforeKeys = Object.keys(beforeImages);
    if (beforeKeys.some(key => !imageTypes.includes(key as 'portrait' | 'fullBody'))) return false;
    for (const key of beforeKeys) {
        const record = beforeImages[key];
        if (!record || typeof record !== 'object') return false;
        const stored = record as Record<string, unknown>;
        if (stored.id !== `${characterName}_${key}` || stored.characterId !== characterId || !stored.file) return false;
    }

    if (kind === 'rename') {
        if (typeof entry.newName !== 'string' || !entry.newName.trim() || entry.newName === characterName) return false;
        if (beforeKeys.length !== imageTypes.length) return false;
    } else if (kind === 'delete') {
        if (beforeKeys.length !== imageTypes.length) return false;
    } else {
        if (imageTypes.length !== 1 || beforeKeys.length > 1) return false;
        if (!Number.isInteger(entry.entityVersionBefore) || !Number.isInteger(entry.entityVersionAfter)) return false;
        if ((entry.entityVersionAfter as number) !== (entry.entityVersionBefore as number) + 1) return false;
    }
    return true;
}

