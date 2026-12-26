/** V20.71 additive technique-runtime and immutable initial-faction snapshot contracts. */
import type { Character, Faction } from '../types';
import type { TechniqueLoadoutV1 } from './techniqueRules';
import type { TechniqueDefinitionRecord } from './techniqueLibraryRules';

export interface InitialFactionSnapshotV1 {
  schemaVersion: 1;
  snapshotId: string;
  sourceFactionId: string;
  capturedAtHours: number;
  capturedWorldVersion: number;
  snapshotHash: string;
  faction: Omit<Faction, 'initialSnapshot'>;
  memberCharacterSnapshots: Character[];
  /** Referenced immutable technique-definition history needed to restore captured member skills in a fresh world. */
  techniqueDefinitions?: TechniqueDefinitionRecord[];
}

declare module '../types' {
  interface Character {
    activeCultivationMethodId?: string;
    activeSpiritMethodId?: string;
    activeDefenseTechniqueId?: string;
    activeMovementTechniqueId?: string;
    /** Independently equipped technique/secret-art sets; preserves old scalar slots during migration. */
    activeTechniqueLoadout?: TechniqueLoadoutV1;
  }
  interface Faction {
    /** Immutable capture of this faction at the exact time the user locked it for initial-world generation. */
    initialSnapshot?: InitialFactionSnapshotV1;
  }
}
