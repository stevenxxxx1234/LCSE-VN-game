/** Structural cleanup rules for a permanently erased character identity. */
export interface CharacterPurgeIdentity {
  characterId: string;
  displayName: string;
}

export interface CharacterPurgeScrubResult<T extends Record<string, any>> {
  changed: boolean;
  patch: Partial<T>;
  removedGoalIds: string[];
}

function textMentionsIdentity(value: unknown, displayName: string): boolean {
  if (typeof value !== 'string' || !displayName) return false;
  return value.normalize('NFKC').toLowerCase().includes(displayName.normalize('NFKC').toLowerCase());
}

function containsExactIdentityReference(value: unknown, characterId: string, seen = new Set<object>()): boolean {
  if (value === characterId) return true;
  if (!value || typeof value !== 'object') return false;
  if (seen.has(value as object)) return false;
  seen.add(value as object);
  if (Array.isArray(value)) return value.some(item => containsExactIdentityReference(item, characterId, seen));
  return Object.values(value as Record<string, unknown>).some(item => containsExactIdentityReference(item, characterId, seen));
}

/**
 * Remove residual references held by surviving characters. This intentionally
 * removes records that describe or target the erased identity rather than
 * leaving anonymized fragments that could be re-associated by another index.
 */
export function scrubCharacterPurgeReferences<T extends Record<string, any>>(
  character: T,
  target: CharacterPurgeIdentity,
): CharacterPurgeScrubResult<T> {
  const patch: Record<string, unknown> = {};
  const removedGoalIds: string[] = [];

  if (character.characterId === target.characterId) return { changed: false, patch: {}, removedGoalIds };

  if (character.npcAgent) {
    const goals = Array.isArray(character.npcAgent.goals) ? character.npcAgent.goals : [];
    const nextGoals = goals.filter((goal: any) => {
      const remove = goal?.targetId === target.characterId || textMentionsIdentity(goal?.description, target.displayName);
      if (remove && typeof goal?.id === 'string') removedGoalIds.push(goal.id);
      return !remove;
    });

    const memories = Array.isArray(character.npcAgent.memories) ? character.npcAgent.memories : [];
    const nextMemories = memories.filter((memory: any) =>
      !(Array.isArray(memory?.relatedCharacterIds) && memory.relatedCharacterIds.includes(target.characterId))
      && !textMentionsIdentity(memory?.description, target.displayName));

    const intent = character.npcAgent.currentIntent;
    const clearIntent = !!intent && (
      removedGoalIds.includes(intent.goalId)
      || textMentionsIdentity(intent.action, target.displayName)
      || containsExactIdentityReference(intent, target.characterId)
    );

    if (nextGoals.length !== goals.length || nextMemories.length !== memories.length || clearIntent) {
      patch.npcAgent = {
        ...character.npcAgent,
        goals: nextGoals,
        memories: nextMemories,
        ...(clearIntent ? { currentIntent: undefined } : {}),
      };
    }
  }

  if (Array.isArray(character.serviceHistory)) {
    const next = character.serviceHistory.filter((receipt: any) =>
      receipt?.providerCharacterId !== target.characterId
      && receipt?.clientCharacterId !== target.characterId
      && !textMentionsIdentity(receipt?.description, target.displayName)
      && !textMentionsIdentity(receipt?.title, target.displayName));
    if (next.length !== character.serviceHistory.length) patch.serviceHistory = next;
  }

  if (Array.isArray(character.assets?.ledger)) {
    const next = character.assets.ledger.filter((entry: any) =>
      entry?.counterpartyCharacterId !== target.characterId
      && !textMentionsIdentity(entry?.description, target.displayName));
    if (next.length !== character.assets.ledger.length) patch.assets = { ...character.assets, ledger: next };
  }

  if (character.designatedHeirCharacterId === target.characterId) patch.designatedHeirCharacterId = null;

  if (character.inheritanceEstate) {
    if (character.inheritanceEstate.ownerCharacterId === target.characterId) {
      patch.inheritanceEstate = undefined;
    } else if (character.inheritanceEstate.beneficiaryCharacterId === target.characterId) {
      patch.inheritanceEstate = { ...character.inheritanceEstate, beneficiaryCharacterId: null };
    }
  }

  if (Array.isArray(character.combatEffects)) {
    const next = character.combatEffects.filter((effect: any) => effect?.sourceCharacterId !== target.characterId);
    if (next.length !== character.combatEffects.length) patch.combatEffects = next;
  }

  if (character.combatSession && containsExactIdentityReference(character.combatSession, target.characterId)) {
    patch.combatSession = undefined;
  }

  if (textMentionsIdentity(character.currentActivity, target.displayName)) patch.currentActivity = '';

  if (Array.isArray(character.lifeSupportHistory)) {
    const next = character.lifeSupportHistory.filter((event: any) => !textMentionsIdentity(event?.description, target.displayName));
    if (next.length !== character.lifeSupportHistory.length) patch.lifeSupportHistory = next;
  }

  return { changed: Object.keys(patch).length > 0, patch: patch as Partial<T>, removedGoalIds };
}
