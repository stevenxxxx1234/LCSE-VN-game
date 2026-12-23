/** Stable character identity helpers. Names remain display/legacy lookup values only. */
export type CharacterId = string;

function hashText(value: string, offsetBasis = 0x811c9dc5): string {
  // Two independently seeded FNV-1a hashes produce a 64-bit migration token.
  // This is a deterministic compatibility ID, not a security credential.
  let hash = offsetBasis >>> 0;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export function createCharacterId(): CharacterId {
  const cryptoApi = globalThis.crypto;
  if (cryptoApi && typeof cryptoApi.randomUUID === 'function') {
    return `char_${cryptoApi.randomUUID()}`;
  }
  return `char_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 14)}`;
}

/** Reproducible identity for V20.2 and earlier saves that had no characterId. */
export function createLegacyCharacterId(legacyEntityKey: string, characterName: string): CharacterId {
  const source = `${legacyEntityKey}\u0000${characterName}`;
  return `char_legacy_${hashText(source)}${hashText(source, 0x9e3779b9)}`;
}

export function isValidCharacterId(value: unknown): value is CharacterId {
  return typeof value === 'string' && /^char_[A-Za-z0-9_-]{8,80}$/.test(value);
}

export function ensureCharacterId(value: unknown, legacyEntityKey: string, characterName: string): CharacterId {
  return isValidCharacterId(value) ? value : createLegacyCharacterId(legacyEntityKey, characterName);
}
