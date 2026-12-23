/**
 * V20.58.9 — source-proven P_id readiness fragments.
 *
 * This is an audit catalog, not an IdentityContractRegistry and not a runtime
 * authorization rule. Each supported fragment is intentionally scoped to the
 * exact source behavior listed below. Unsupported continuity guarantees stay
 * DEFERRED until the game has durable source evidence for them.
 */

export type IdentityReadiness = 'PARTIAL' | 'DEFERRED';
export type IdentityFragmentStatus = 'SUPPORTED_FRAGMENT';
export type IdentitySourceRole =
  | 'writer'
  | 'reader'
  | 'migration'
  | 'validation'
  | 'persistence'
  | 'projection'
  | 'cleanup'
  | 'delete-guard'
  | 'normalizer'
  | 'planner';

export interface IdentitySourceEvidence {
  file: string;
  symbol: string;
  role: IdentitySourceRole;
  note: string;
}

export interface IdentityPredicateFragment {
  predicateId: string;
  fields: readonly string[];
  status: IdentityFragmentStatus;
  predicate: string;
  scope: string;
  evidence: readonly IdentitySourceEvidence[];
  limitations: readonly string[];
}

export interface IdentityContractReadinessRecord {
  objectKind: 'character' | 'item' | 'country' | 'city' | 'faction' | 'location' | 'relationship';
  rootField: string | null;
  readiness: IdentityReadiness;
  fragments: readonly IdentityPredicateFragment[];
  deferredGuarantees: readonly string[];
  protectedSemantics?: readonly string[];
}

function deepFreeze<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value as Record<string, unknown>)) deepFreeze(child);
  }
  return value;
}

const source = (
  file: string,
  symbol: string,
  role: IdentitySourceRole,
  note: string,
): IdentitySourceEvidence => ({ file, symbol, role, note });

const fragment = (
  predicateId: string,
  fields: readonly string[],
  predicate: string,
  scope: string,
  evidence: readonly IdentitySourceEvidence[],
  limitations: readonly string[],
): IdentityPredicateFragment => ({
  predicateId,
  fields,
  status: 'SUPPORTED_FRAGMENT',
  predicate,
  scope,
  evidence,
  limitations,
});

/**
 * Every entry is intentionally narrower than a full identity contract.
 * `SUPPORTED_FRAGMENT` means only the stated, point-in-time/current-source
 * predicate has evidence. It does not elevate the entire object to VALID.
 */
export const IDENTITY_CONTRACT_READINESS: Readonly<Record<IdentityContractReadinessRecord['objectKind'], IdentityContractReadinessRecord>> = deepFreeze({
  character: {
    objectKind: 'character',
    rootField: 'Character.characterId',
    readiness: 'PARTIAL',
    fragments: [
      fragment(
        'character-id-shape-and-equality',
        ['Character.characterId', 'ECS Entity.id'],
        'The read-only identity inspection checks the char_* shape, duplicate IDs, and runtime-key equality in the supplied snapshot; ECSManager.fromJSON separately validates IDs while hydrating serialized data. This does not mean every write path enforces the same predicate.',
        'Only the current caller-supplied ECS snapshot and the fromJSON hydration path; addEntity/updateComponent are not universal identity-format/immutability guards.',
        [
          source('domain/characterIdentity.ts', 'isValidCharacterId', 'validation', 'Defines the current char_* ID shape.'),
          source('services/ecsManager.ts', 'ECSManager.addEntity', 'writer', 'Uses a truthy existing component ID or creates a runtime ID, then keys the entity Map by it; a caller-supplied non-empty ID is not format-validated here.'),
          source('services/ecsManager.ts', 'ECSManager.fromJSON', 'migration', 'Preserves component CharacterId, validates its shape, rejects duplicate IDs, then keys the rebuilt Map by it.'),
          source('services/structureContractSnapshotService.ts', 'read-only ECS identity capture adapter', 'reader', 'Captures ECS runtime entity key and Character.characterId independently.'),
          source('domain/identityContracts.ts', 'inspectIdentitySnapshot', 'validation', 'Checks ID shape, duplicate IDs, and runtime-key mismatch in the caller-supplied snapshot.'),
        ],
        [
          'No typed worldId or identityRootId is established by the current Character schema.',
          'The check is a current-snapshot invariant, not a proof that an ID was never reused in deleted or archived history.',
          'ECSManager.addEntity does not validate a truthy caller-supplied ID, and ECSManager.updateComponent can merge a changed characterId without rekeying the ECS Map; the read-only audit detects divergence but does not prevent it.',
        ],
      ),
      fragment(
        'character-legacy-hydration',
        ['ECS serialized component Character.characterId', 'legacy ECS serialized entity key', 'Character.name'],
        'When a legacy serialized Character has no CharacterId, ECSManager.fromJSON derives a deterministic compatibility ID from the legacy entity key and name; a valid existing CharacterId is preserved.',
        'Legacy ECS fromJSON hydration; stable after the resulting ID is persisted in the Character component.',
        [
          source('domain/characterIdentity.ts', 'createLegacyCharacterId', 'migration', 'Deterministically hashes the legacy entity key and name; explicitly not a security credential.'),
          source('services/ecsManager.ts', 'ECSManager.fromJSON', 'migration', 'Selects existing ID or deterministic legacy fallback and builds replacement indexes before swapping live maps.'),
          source('services/ecsManager.ts', 'ECSManager.toJSON', 'persistence', 'Serializes the Character payload, including its CharacterId, while retaining legacy display-name record keys.'),
        ],
        [
          'No separate migration provenance record is written for the deterministic fallback.',
          'This is legacy-key compatibility, not a genesis event or a complete identity lineage record.',
        ],
      ),
    ],
    deferredGuarantees: [
      'Cross-time identity root, genesis event, world-scoped identity namespace, and lineage are not established.',
      'Protagonist new-round continuity must not be inferred from the same locked display name/sex; NPC permanent death must not be reinterpreted as protagonist revival.',
      'Complete create/rename/death/purge/new-round event coverage is not established by the bounded DomainEventJournal projection.',
    ],
    protectedSemantics: [
      'NPC death/purge and protagonist new-round opening are distinct existing game semantics; this catalog does not merge or rewrite them.',
      'Name is a display/legacy lookup key, not the stable CharacterId.',
    ],
  },

  item: {
    objectKind: 'item',
    rootField: 'Item.id',
    readiness: 'PARTIAL',
    fragments: [
      fragment(
        'item-current-instance-and-owner-uniqueness',
        ['Item.id', 'player inventory', 'NPC character inventory', 'system inventory', 'Character.equipment[slot]'],
        'Within one complete captured world item graph, each Item.id identifies one currently owned instance and validateUniqueItemOwnership remains the sole cross-container ownership rule.',
        'Current complete ownership graph only; container/owner is mutable relation evidence and is not a second owner field.',
        [
          source('domain/itemOwnership.ts', 'validateUniqueItemOwnership', 'validation', 'Validates uniqueness across player inventory, character inventories, system pool, and all equipment slots.'),
          source('domain/structureContractSnapshot.ts', 'captureStructureContractSnapshot', 'reader', 'Collects the four ownership domains and preserves the exact source path.'),
          source('domain/itemTransaction.ts', 'planTransferItem', 'planner', 'Moves the same matched item object between containers without minting a replacement ID.'),
          source('services/itemTransactionService.ts', 'transferItem', 'writer', 'Re-plans and commits the transfer using the same itemId.'),
        ],
        [
          'No separate ItemId branded type or world-persistent identity root exists.',
          'Uniqueness in the current graph does not prove no historical ID reuse after permanent cleanup.',
        ],
      ),
      fragment(
        'item-creation-id-provenance',
        ['Item.id'],
        'Current creation paths use more than one policy: generated scene/forged items use random UUIDs, faction-library book IDs are purchase-derived, and crafting accepts a caller-supplied outputItemId after checking current ownership collisions.',
        'Known current creation paths only; this does not define a global item factory contract.',
        [
          source('services/actionHandler.ts', 'forgeItem', 'writer', 'Creates a fresh UUID-backed item instance.'),
          source('services/actionHandler.ts', 'story itemsInScene mapping', 'writer', 'Assigns a fresh UUID to each scene item instance.'),
          source('domain/factionLibraryRules.ts', 'buildFactionLibraryBook', 'writer', 'Uses the deterministic faction-book purchase identity policy.'),
          source('services/itemTransactionService.ts', 'craftItem', 'writer', 'Accepts outputItemId from its caller and rejects IDs already owned by the current graph.'),
          source('domain/craftingRules.ts', 'planCrafting', 'planner', 'Constructs the output Item with the supplied outputItemId and records consumed material IDs separately.'),
        ],
        [
          'No complete central creation registry or creation provenance field exists.',
          'Crafting does not record an output-to-consumed-material lineage relation in Item itself.',
        ],
      ),
    ],
    deferredGuarantees: [
      'Clone/split/stack lineage rules are unsupported; no dedicated generic item clone/split producer was established in the audited domain/service paths.',
      'Consumed-material to crafted-output lineage and global never-reuse guarantees are not established.',
      'A complete audit archive for item creation and permanent deletion is not established.',
    ],
    protectedSemantics: [
      'Transfer, equip/unequip, recycle, and system grant move existing instances; do not mint replacement identities for those operations.',
      'Material consumption is deletion from the active inventory graph, not a proven identity merge into the crafted output.',
    ],
  },

  country: {
    objectKind: 'country',
    rootField: 'Country.id',
    readiness: 'PARTIAL',
    fragments: [
      fragment(
        'country-normalized-write-id',
        ['Country.id'],
        'A non-empty supplied ID is preserved; otherwise normalizeWorldGraphIds derives a deterministic legacy ID from the country name path plus same-name occurrence index, rejecting duplicate Country IDs in the normalized graph.',
        'After a successful _internal_setCountries normalized write; pre-save legacy ordering remains relevant.',
        [
          source('domain/worldGraphRules.ts', 'normalizeWorldGraphIds', 'normalizer', 'Preserves explicit IDs, derives missing IDs, and enforces per-kind uniqueness.'),
          source('stores/useWorldStore.ts', 'useWorldStore._internal_setCountries', 'writer', 'Normalizes the sanitized graph before committing world.countries.'),
          source('stores/useWorldStore.ts', 'useWorldStore persist configuration', 'persistence', 'Persists the world Store through the game save key and IndexedDB.'),
          source('services/structureContractSnapshotService.ts', 'read-only world graph capture', 'reader', 'Reads the current countries graph without triggering ID normalization.'),
        ],
        [
          'No provenance marker distinguishes explicit IDs from generated legacy IDs.',
          'Reordering duplicate-name legacy rows before their first successful save can change occurrence-index-derived IDs.',
          'The persist configuration has no dedicated Country/City/Faction hydrate migration.',
        ],
      ),
    ],
    deferredGuarantees: ['Identity root, schema version, creation provenance, and cross-world/global no-reuse guarantees are not established.'],
  },

  city: {
    objectKind: 'city',
    rootField: 'City.id',
    readiness: 'PARTIAL',
    fragments: [
      fragment(
        'city-normalized-write-id',
        ['City.id', 'parent Country path'],
        'A non-empty supplied City ID is preserved; otherwise normalizeWorldGraphIds derives a legacy ID from the parent country path, city name, and same-name occurrence index, rejecting duplicate City IDs in the normalized graph.',
        'After a successful _internal_setCountries normalized write.',
        [
          source('domain/worldGraphRules.ts', 'normalizeWorldGraphIds city mapping', 'normalizer', 'Uses a global same-kind City ID set and parent-path based legacy derivation.'),
          source('stores/useWorldStore.ts', 'useWorldStore._internal_setCountries', 'writer', 'Commits the normalized Country/City/Faction graph.'),
          source('stores/useWorldStore.ts', 'useWorldStore persist configuration', 'persistence', 'Persists the resulting graph; no dedicated graph hydrate migration is declared.'),
          source('services/structureContractSnapshotService.ts', 'read-only nested city capture', 'reader', 'Reads City.id and exact nested path.'),
        ],
        [
          'No explicit/legacy ID provenance marker exists.',
          'Same-name occurrence ordering matters until IDs have been successfully persisted.',
        ],
      ),
    ],
    deferredGuarantees: ['Identity root, schema version, creation provenance, and cross-world/global no-reuse guarantees are not established.'],
  },

  faction: {
    objectKind: 'faction',
    rootField: 'Faction.id',
    readiness: 'PARTIAL',
    fragments: [
      fragment(
        'faction-normalized-write-id',
        ['Faction.id'],
        'A non-empty supplied Faction ID is preserved; otherwise normalizeWorldGraphIds derives a parent-city/name/occurrence legacy ID, rejecting duplicate Faction IDs in the normalized graph.',
        'After a successful normalized world graph write; does not prove the Faction was historically the same entity before persistence.',
        [
          source('domain/worldGraphRules.ts', 'normalizeWorldGraphIds faction mapping', 'normalizer', 'Uses a same-kind Faction ID set and hierarchical path-based legacy derivation.'),
          source('stores/useWorldStore.ts', 'useWorldStore._internal_setCountries', 'writer', 'Normalizes and commits the graph containing Faction rows.'),
          source('components/FactionScreen.tsx', 'addFaction', 'writer', 'Creates an explicit random Faction ID and optionally links a validated headquarters Faction ID.'),
          source('services/structureContractSnapshotService.ts', 'read-only nested faction capture', 'reader', 'Reads nested Faction identity and reference fields.'),
        ],
        [
          'No identityRootId, schemaVersion, or Faction creation provenance is established.',
          'No Country/City/Faction hydration migration runs automatically on read.',
        ],
      ),
    ],
    deferredGuarantees: [
      'Identity continuity through graph move, split/merge, archive, or world migration is not established.',
      'Field-specific authoritative write paths for all diplomacy target updates are not established.',
    ],
    protectedSemantics: [
      'Faction owner, controller, leader compatibility projection, member IDs, and role assignments are separate reference meanings.',
      'Faction deletion is guarded by active roster/hierarchy references and zero-balance checks; do not silently cascade these references.',
    ],
  },

  location: {
    objectKind: 'location',
    rootField: null,
    readiness: 'DEFERRED',
    fragments: [],
    deferredGuarantees: [
      'Character.location currently contains only countryName/cityName; no persisted LocationId or independent Location entity writer/reader is established.',
      'Country.id/City.id may be exposed as name-resolved candidates, but they are not LocationId and cannot be used to mint one.',
    ],
  },

  relationship: {
    objectKind: 'relationship',
    rootField: 'sorted endpoint display-name pair (a::b)',
    readiness: 'PARTIAL',
    fragments: [
      fragment(
        'relationship-current-name-pair-key',
        ['useRelationStore.edges[storeKey]', 'RelationEdge.id', 'RelationEdge.a', 'RelationEdge.b'],
        'The current RelationEdge storage key and payload ID are produced from the sorted display-name endpoint pair; directed aToB/bToA values are interpreted relative to the stored sorted a/b endpoints.',
        'Current name-keyed relation Store only; this is not a stable CharacterId relation identity.',
        [
          source('stores/useRelationStore.ts', 'edgeId', 'writer', 'Builds the sorted display-name pair key.'),
          source('stores/useRelationStore.ts', 'upsertEdge / setAffinity / getEdge', 'writer', 'Stores the edge under the sorted pair and maps directed values against the sorted endpoints.'),
          source('services/authoritativeRelationshipService.ts', 'syncRelationshipPair', 'writer', 'Writes character projections and RelationEdge within an authoritative mutation.'),
          source('stores/useRelationStore.ts', 'migrateRelationState', 'migration', 'Retains persisted keys while removing legacy per-direction tracking metadata.'),
          source('domain/structureContractView.ts', 'buildStructureContractView relationship projection', 'reader', 'Captures Store Key, payload ID, raw endpoints, and direction values separately.'),
        ],
        [
          'CharacterId endpoints and temporal relationship identity are not present in the current edge contract.',
          'A display-name rename can alter the pair key; cross-rename continuity and alias provenance are not established.',
        ],
      ),
    ],
    deferredGuarantees: [
      'Stable CharacterId-based relationship endpoints, valid-time history, and source-event lineage are not established.',
      'Any future re-key requires a separately designed migration with real legacy save fixtures and direction-preservation tests.',
    ],
    protectedSemantics: [
      'Keep current sorted display-name keys and preserve raw aToB/bToA orientation; do not silently re-key or swap directions.',
    ],
  },
});

export interface IdentityReferenceReadinessRecord {
  referenceKind: string;
  status: 'PARTIAL' | 'DEFERRED';
  fields: readonly string[];
  evidence: readonly IdentitySourceEvidence[];
  observedLifecycle: string;
  unresolvedGuarantees: readonly string[];
}

/** Cross-object reference lifecycle evidence; deliberately separate from P_id. */
export const IDENTITY_REFERENCE_READINESS: Readonly<Record<string, IdentityReferenceReadinessRecord>> = deepFreeze({
  factionMembershipAndRoles: {
    referenceKind: 'Faction membership / leadership / ownership / role assignments',
    status: 'PARTIAL',
    fields: ['memberCharacterIds[]', 'leaderCharacterId', 'ownerCharacterId', 'controllerCharacterId', 'roleAssignments[].characterId'],
    evidence: [
      source('services/factionIdentityService.ts', 'assignExistingCharacterRole / removeFactionRoleAssignment', 'writer', 'Adds/removes role assignments and conditionally prunes member links only when no other role, active job, or enrollment remains.'),
      source('services/professionalService.ts', 'hireCharacterToFaction', 'writer', 'Writes memberCharacterIds and enrollment as part of hiring.'),
      source('services/characterLifecycle.ts', 'scrubFactionMembers', 'cleanup', 'Purge cleanup removes member, role, leader, owner, controller, ledger, and legacy owned-faction mirror references.'),
      source('services/factionIdentityService.ts', 'deleteFactionOrganization', 'delete-guard', 'Blocks deletion while derived roster references remain.'),
    ],
    observedLifecycle: 'Explicit role assignment/removal and character purge cleanup exist; deletion is guarded rather than cascading.',
    unresolvedGuarantees: ['No complete event lineage for every role assignment or cleanup is established by this audit.'],
  },
  employment: {
    referenceKind: 'Profession employment contract → employer faction',
    status: 'PARTIAL',
    fields: ['Character.professions[].employerFactionId', 'Character.professions[].contractStatus'],
    evidence: [
      source('services/professionalService.ts', 'hireCharacterToFaction', 'writer', 'Creates an active profession contract with employerFactionId.'),
      source('services/professionalService.ts', 'terminateProfessionContract', 'writer', 'Settles due payroll then changes contractStatus to terminated while retaining employerFactionId.'),
      source('domain/factionIdentityRules.ts', 'deriveFactionRoster', 'reader', 'Only active employment contracts contribute to the faction roster deletion guard.'),
      source('domain/factionIdentityRules.ts', 'deriveCharacterFactionAffiliations', 'projection', 'Retains terminated employer links as former-employment display affiliations while the faction exists.'),
      source('services/factionIdentityService.ts', 'deleteFactionOrganization', 'delete-guard', 'Blocks active roster references, but terminated historical contracts do not keep the roster active.'),
      source('domain/identityContracts.ts', 'inspectIdentitySnapshot', 'validation', 'Reports an unresolved employerFactionId without rewriting the historical contract.'),
    ],
    observedLifecycle: 'Termination preserves employerFactionId for historical context. A faction can later be deleted when no active roster/hierarchy reference or funds remain, leaving a terminated contract as an unresolved historical reference.',
    unresolvedGuarantees: ['No faction tombstone/archive or historical ID resolver is established for terminated contracts after faction deletion.'],
  },
  headquartersReference: {
    referenceKind: 'Faction headquarters hierarchy',
    status: 'PARTIAL',
    fields: ['Faction.headquartersFactionId'],
    evidence: [
      source('components/FactionScreen.tsx', 'addFaction', 'writer', 'New faction creation validates a selected headquarters with validateFactionHierarchy before persisting the ID.'),
      source('domain/factionAcademyRules.ts', 'validateFactionHierarchy', 'validation', 'Checks association type, existence, non-self-reference, hierarchy depth, and administrative level.'),
      source('services/factionIdentityService.ts', 'deleteFactionOrganization', 'delete-guard', 'Blocks deleting a faction referenced as another faction headquarters.'),
    ],
    observedLifecycle: 'New-creation path is field-aware; the audited source does not establish a complete general headquarters reassignment workflow.',
    unresolvedGuarantees: ['Historical hierarchy change events and graph-wide cycle checks beyond the two-level rule are not established.'],
  },
  diplomacyReference: {
    referenceKind: 'Faction diplomacy target reference',
    status: 'DEFERRED',
    fields: ['Faction.diplomacy[].targetFactionId'],
    evidence: [
      source('types.ts', 'FactionDiplomacy', 'reader', 'Declares the target Faction ID field.'),
      source('domain/identityContracts.ts', 'inspectIdentitySnapshot', 'validation', 'Checks whether the current target Faction ID resolves.'),
      source('services/factionIdentityService.ts', 'deleteFactionOrganization', 'delete-guard', 'Blocks deleting a faction referenced by another faction diplomacy row.'),
    ],
    observedLifecycle: 'Read and delete-guard paths exist; no dedicated field-specific diplomacy mutation service or UI writer was found in the audited source.',
    unresolvedGuarantees: ['Authoritative diplomacy create/update/remove operation and its event/transaction lifecycle are not established.'],
  },
});

export function getIdentityContractReadinessSummary(): {
  objectCount: number;
  supportedFragmentCount: number;
  deferredObjectKinds: string[];
  partialObjectKinds: string[];
} {
  const records = Object.values(IDENTITY_CONTRACT_READINESS);
  return {
    objectCount: records.length,
    supportedFragmentCount: records.reduce((sum, row) => sum + row.fragments.length, 0),
    deferredObjectKinds: records.filter(row => row.readiness === 'DEFERRED').map(row => row.objectKind),
    partialObjectKinds: records.filter(row => row.readiness === 'PARTIAL').map(row => row.objectKind),
  };
}
