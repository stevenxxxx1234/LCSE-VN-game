import type { DriftCharacter, DriftCountry, DriftRelationshipEdge } from '../domain/identityDriftAudit';
import { collectIdentityDriftSnapshot } from '../domain/identityDriftSnapshot';
import { useCharacterStore } from '../stores/useCharacterStore';
import { useGameStore } from '../stores/useGameStore';
import { useRelationStore } from '../stores/useRelationStore';
import { useWorldStore } from '../stores/useWorldStore';
import { isTurnTransactionActive } from './turnTransaction';

/** Read-only live Store adapter. No Store action is invoked and no state is normalized. */
export function auditLiveIdentityDrift() {
  return collectIdentityDriftSnapshot({
    isTransactionBusy: isTurnTransactionActive,
    getWorldVersion: () => useGameStore.getState().worldVersion || 0,
    readCharacters: () => useCharacterStore.getState().getAllCharacters() as unknown as readonly DriftCharacter[],
    readCountries: () => useWorldStore.getState().countries as unknown as readonly DriftCountry[],
    readRelationshipEdges: () => useRelationStore.getState().edges as unknown as Readonly<Record<string, DriftRelationshipEdge>>,
  });
}
