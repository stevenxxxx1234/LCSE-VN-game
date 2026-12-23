import { CHARACTER_AUTHORITY_FIELDS } from '../domain/psCatalog';
import { useCharacterStore } from '../stores/useCharacterStore';
import { executeAuthoritativeMutation } from '../services/authoritativeMutation';

export type PatchSource = 'player' | 'template' | 'system' | 'ai';

export type CharacterPatch = {
  name: string;
  fields?: Record<string, unknown>;
  combatStats?: Record<string, unknown>;
};

/**
 * OPT-PLAN-V2.0: the shared character-patch entry point. AI-proposed patches
 * lose authoritative fields, and the accepted patch is committed through the
 * same cross-store snapshot boundary as other standalone character writes.
 */
export async function applyCharacterPatch(
  patch: CharacterPatch,
  source: PatchSource,
): Promise<{ applied: string[]; stripped: string[] }> {
  const initial = useCharacterStore.getState().getAllCharacters().find(character => character.name === patch.name);
  if (!initial) return { applied: [], stripped: ['character_not_found'] };

  const stripped: string[] = [];
  const fields = { ...(patch.fields || {}) };
  const combat = { ...(patch.combatStats || {}) };

  if (source === 'ai') {
    for (const key of CHARACTER_AUTHORITY_FIELDS) {
      if (key in fields) {
        delete fields[key];
        stripped.push(String(key));
      }
    }
    // Authoritative combat subkeys cannot be replaced by narrative AI patches.
    for (const key of Object.keys(combat)) {
      if (/Aptitude|cultivationLevel/.test(key)) {
        delete combat[key];
        stripped.push(`combat.${key}`);
      }
    }
  }

  const update: Record<string, unknown> = { ...fields };
  if (Object.keys(combat).length) update.combatStats = { ...initial.combatStats, ...combat };
  if (Object.keys(update).length === 0) return { applied: [], stripped };

  const characterId = initial.characterId || initial.name;
  const applied = [...Object.keys(fields), ...Object.keys(combat).map(key => `combat.${key}`)];
  await executeAuthoritativeMutation({
    mode: 'story', commandType: 'character.update',
    actorId: useCharacterStore.getState().getProtagonist()?.characterId || 'system',
    targetId: initial.characterId || null,
    origin: `character-patch:${source}`,
    parameters: { characterId, characterName: initial.name, fields: applied },
    mutate: () => {
      const current = useCharacterStore.getState();
      const latest = current.getAllCharacters().find(character => (character.characterId || character.name) === characterId);
      if (!latest || latest.name !== initial.name) {
        throw new Error(`角色 ${initial.name} 在补丁提交前已变化，已拒绝过期写入。`);
      }
      const sanitized = current.sanitizeAndCalculateStats({ ...latest, ...update }, latest);
      current._internal_updateCharacter(latest.characterId || latest.name, sanitized, {
        origin: `character-patch:${source}:store-projection`, parameters: { fields: applied },
      });
      return { characterId };
    },
  });

  return { applied, stripped };
}
