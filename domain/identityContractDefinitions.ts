/**
 * V20.59.0 — bounded, evidence-linked P_id contract drafts.
 *
 * This is a read-only contract draft catalog. It is deliberately not an active
 * IdentityContractRegistry, validator, Store adapter, command guard, or Permit.
 * Each contract states only what the current source-backed readiness fragments
 * can support. Unsupported immutability, lifecycle, and lineage policies stay
 * DEFERRED instead of being inferred from names or target architecture fields.
 */

import {
  IDENTITY_CONTRACT_READINESS,
  IDENTITY_REFERENCE_READINESS,
  type IdentityContractReadinessRecord,
  type IdentityReferenceReadinessRecord,
} from './identityContractReadiness';

export const IDENTITY_P_ID_DRAFT_VERSION = '0.1.0-draft' as const;

export type IdentityContractObjectKind = keyof typeof IDENTITY_CONTRACT_READINESS;
export type ContractEvidenceStatus = 'SUPPORTED_FRAGMENT' | 'DEFERRED';
export type ContractFieldRole =
  | 'primary-identity-key'
  | 'runtime-key-consistency-reference'
  | 'derived-payload-key'
  | 'legacy-migration-input'
  | 'composite-compatibility-key';
export type ContractStabilityScope =
  | 'current-loaded-ecs-snapshot'
  | 'after-successful-normalized-world-write'
  | 'current-item-instance-and-transfer-path'
  | 'same-relationship-display-name-pair-only'
  | 'not-established';
export type ContractEnforcementStatus =
  | 'NOT_GLOBALLY_ENFORCED'
  | 'PATH_SPECIFIC_ONLY'
  | 'DEFERRED';

export interface IdentityContractFieldDraft {
  fieldPath: string;
  role: ContractFieldRole;
  status: ContractEvidenceStatus;
  stabilityScope: ContractStabilityScope;
  evidenceFragmentIds: readonly string[];
  note: string;
}

export interface IdentityContractPredicateDraft {
  predicateId: string;
  sourceReadinessFragmentId: string;
  statement: string;
  scope: string;
  limitations: readonly string[];
}

export interface IdentityContractPolicyDraft {
  status: 'DEFERRED';
  reason: string;
}

export interface IdentityContractDraft {
  contractId: string;
  contractVersion: typeof IDENTITY_P_ID_DRAFT_VERSION;
  objectKind: IdentityContractObjectKind;
  identityType: string;
  status: 'PARTIAL' | 'DEFERRED';
  identityFields: readonly IdentityContractFieldDraft[];
  predicates: readonly IdentityContractPredicateDraft[];
  /** Candidate identity fields whose global immutability is not necessarily enforced. */
  immutableFieldAssessment: {
    status: ContractEnforcementStatus;
    fields: readonly string[];
    reason: string;
  };
  policies: {
    lineageRules: IdentityContractPolicyDraft;
    allowedLifecycleTransitions: IdentityContractPolicyDraft;
    clonePolicy: IdentityContractPolicyDraft;
    mergePolicy: IdentityContractPolicyDraft;
    splitPolicy: IdentityContractPolicyDraft;
    revivalPolicy: IdentityContractPolicyDraft;
    deletionPolicy: IdentityContractPolicyDraft;
  };
  scopeAndLimits: readonly string[];
  protectedSemantics: readonly string[];
}

export interface IdentityReferenceContractDraft {
  contractId: string;
  sourceReadinessKey: string;
  referenceKind: string;
  status: 'PARTIAL' | 'DEFERRED';
  fields: readonly string[];
  observedLifecycle: string;
  unresolvedGuarantees: readonly string[];
  boundary: string;
}

function deepFreeze<T>(value: T): T {
  if (!value || typeof value !== 'object' || Object.isFrozen(value)) return value;
  Object.freeze(value);
  for (const child of Object.values(value as Record<string, unknown>)) deepFreeze(child);
  return value;
}

const deferred = (reason: string): IdentityContractPolicyDraft => ({ status: 'DEFERRED', reason });

function readiness(kind: IdentityContractObjectKind): IdentityContractReadinessRecord {
  return IDENTITY_CONTRACT_READINESS[kind];
}

function predicate(
  kind: IdentityContractObjectKind,
  fragmentId: string,
  statementOverride?: string,
  scopeOverride?: string,
  limitationOverrides: readonly string[] = [],
): IdentityContractPredicateDraft {
  const fragment = readiness(kind).fragments.find(row => row.predicateId === fragmentId);
  if (!fragment) throw new Error(`Identity readiness fragment not found: ${kind}/${fragmentId}`);
  return {
    predicateId: `${kind}.${fragmentId}`,
    sourceReadinessFragmentId: fragmentId,
    statement: statementOverride || fragment.predicate,
    scope: scopeOverride || fragment.scope,
    limitations: [...fragment.limitations, ...limitationOverrides],
  };
}

function field(
  fieldPath: string,
  role: ContractFieldRole,
  evidenceFragmentIds: readonly string[],
  stabilityScope: ContractStabilityScope,
  note: string,
  status: ContractEvidenceStatus = 'SUPPORTED_FRAGMENT',
): IdentityContractFieldDraft {
  return { fieldPath, role, status, evidenceFragmentIds: [...evidenceFragmentIds], stabilityScope, note };
}

function contract(
  objectKind: IdentityContractObjectKind,
  identityType: string,
  identityFields: readonly IdentityContractFieldDraft[],
  predicates: readonly IdentityContractPredicateDraft[],
  immutableFieldAssessment: IdentityContractDraft['immutableFieldAssessment'],
  deferredPolicyReason: string,
  scopeAndLimits: readonly string[],
  protectedSemantics: readonly string[] = [],
): IdentityContractDraft {
  const policies = {
    lineageRules: deferred(deferredPolicyReason),
    allowedLifecycleTransitions: deferred(deferredPolicyReason),
    clonePolicy: deferred(deferredPolicyReason),
    mergePolicy: deferred(deferredPolicyReason),
    splitPolicy: deferred(deferredPolicyReason),
    revivalPolicy: deferred(deferredPolicyReason),
    deletionPolicy: deferred(deferredPolicyReason),
  };
  return {
    contractId: `vn.${objectKind}.p-id.fragment`,
    contractVersion: IDENTITY_P_ID_DRAFT_VERSION,
    objectKind,
    identityType,
    status: readiness(objectKind).readiness,
    identityFields: [...identityFields],
    predicates: [...predicates],
    immutableFieldAssessment,
    policies,
    scopeAndLimits: [...scopeAndLimits],
    protectedSemantics: [...protectedSemantics],
  };
}

const characterIdFragments = ['character-id-shape-and-equality', 'character-legacy-hydration'] as const;
const itemIdFragments = ['item-current-instance-and-owner-uniqueness', 'item-creation-id-provenance'] as const;
const countryIdFragments = ['country-normalized-write-id'] as const;
const cityIdFragments = ['city-normalized-write-id'] as const;
const factionIdFragments = ['faction-normalized-write-id'] as const;
const relationshipFragments = ['relationship-current-name-pair-key'] as const;

/**
 * Contract drafts intentionally formalize only the identity fragments already
 * supported by V20.58.9 source evidence. All lifecycle/lineage policies are
 * explicitly deferred, even where separate gameplay services have operations
 * such as purge, delete, or transfer; those are not full identity transition
 * contracts.
 */
export const IDENTITY_P_ID_CONTRACT_DRAFTS: Readonly<Record<IdentityContractObjectKind, IdentityContractDraft>> = deepFreeze({
  character: contract(
    'character',
    'character-instance',
    [
      field('Character.characterId', 'primary-identity-key', characterIdFragments, 'current-loaded-ecs-snapshot',
        'The component ID is the existing Character identity anchor. Format validation is applied by ECS fromJSON and the read-only identity audit, but addEntity does not validate a caller-supplied non-empty value.', 'SUPPORTED_FRAGMENT'),
      field('ECS Entity.id / ECS map key', 'runtime-key-consistency-reference', ['character-id-shape-and-equality'], 'current-loaded-ecs-snapshot',
        'The runtime key is compared with Character.characterId; it is a consistency mirror, not a second identity root.'),
      field('legacy serialized ECS key + Character.name', 'legacy-migration-input', ['character-legacy-hydration'], 'current-loaded-ecs-snapshot',
        'Used only as deterministic compatibility inputs when a legacy record lacks CharacterId; these values do not replace the resulting CharacterId.'),
    ],
    [
      predicate('character', 'character-id-shape-and-equality',
        'In a successfully inspected loaded ECS snapshot, Character.characterId has the accepted char_* shape, is unique in that snapshot, and equals the runtime ECS key.',
        'Point-in-time read-only identity inspection only; this is not a universal write-time guard.', [
          'ECSManager.addEntity accepts a truthy caller-supplied CharacterId without invoking isValidCharacterId.',
          'ECSManager.updateComponent merges generic updates and does not explicitly prohibit changing Character.characterId; a changed component ID can diverge from the ECS map key.',
        ]),
      predicate('character', 'character-legacy-hydration',
        'ECSManager.fromJSON preserves a valid existing CharacterId; when absent, it derives a deterministic compatibility ID from the serialized legacy key and name, then validates duplicates and normalized name collisions before replacing live maps.',
        'Only the existing ECS serialized-data hydration boundary.', [
          'No separate migration provenance row or genesis event is written for the deterministic fallback.',
          'This is not cross-world, cross-round, or never-reuse proof.',
        ]),
    ],
    {
      status: 'NOT_GLOBALLY_ENFORCED',
      fields: ['Character.characterId'],
      reason: 'The current ECS update/add APIs do not uniformly enforce immutability or the same ID-format predicate. V20.59.0 records this as an enforcement gap and does not change those write paths.',
    },
    'The current source does not establish a durable identity root, world namespace, genesis event, or complete lifecycle/lineage event history.',
    [
      'CharacterId is the component identity anchor; name and sex are not substitutes for it.',
      'Current inspection can prove only the loaded snapshot invariants, not historical non-reuse or cross-round continuity.',
    ],
    [
      'NPC permanent death/purge remains distinct from the protagonist new-round opening flow.',
      'The protagonist new-round display-name/sex lock does not establish CharacterId continuity between rounds.',
    ],
  ),

  item: contract(
    'item',
    'item-instance',
    [
      field('Item.id', 'primary-identity-key', itemIdFragments, 'current-item-instance-and-transfer-path',
        'Identifies the current item instance in the audited ownership graph. Owner/container is a mutable relation, not an identity field.'),
    ],
    [
      predicate('item', 'item-current-instance-and-owner-uniqueness',
        'Within a complete captured ownership graph, one current Item.id may be claimed by only one player/NPC/system inventory or equipment slot; the existing validateUniqueItemOwnership remains the sole cross-container owner rule.',
        'Current full ownership graph and the audited transfer path only.', [
          'Current graph uniqueness is not a historical never-reuse guarantee.',
          'The current item identity field is not separately branded or globally namespaced.',
        ]),
      predicate('item', 'item-creation-id-provenance',
        'The audited creation paths use distinct policies: UUID-backed forge/scene creation, purchase-derived faction-library books, and caller-supplied crafting output IDs checked against current ownership.',
        'Known creation paths listed by the readiness catalog only; no universal item factory is established.'),
    ],
    {
      status: 'PATH_SPECIFIC_ONLY',
      fields: ['Item.id'],
      reason: 'The transfer planner moves the matched item object with the same ID, but this does not prove a global immutable-ID guard across every creation, mutation, cleanup, and persistence path.',
    },
    'No complete item lineage contract exists for clone, split, stack/unstick, material consumption, crafting output ancestry, or historical ID non-reuse.',
    [
      'Item identity is Item.id; owner/container/equipment location is a separate mutable relation.',
      'validateUniqueItemOwnership is reused as the existing ownership invariant and is not duplicated as a new owner rule.',
    ],
    [
      'Transfer preserves the existing instance; crafting material consumption is not reinterpreted as identity merge into the output item.',
    ],
  ),

  country: contract(
    'country', 'country-instance',
    [field('Country.id', 'primary-identity-key', countryIdFragments, 'after-successful-normalized-world-write',
      'A normalized Country row has an ID; explicit IDs are retained after trimming, otherwise the existing legacy path derives one. No explicit/generated provenance marker is persisted.')],
    [predicate('country', 'country-normalized-write-id',
      'After normalizeWorldGraphIds runs through the existing world write path, Country.id is non-empty and unique among Country IDs.',
      'Normalized _internal_setCountries commit output only.', [
        'Same-name occurrence order can affect legacy IDs before the first successful normalized save.',
        'No dedicated Country/City/Faction hydrate migration exists; read/snapshot does not normalize.',
        'Explicit-vs-generated provenance is not persisted.',
      ])],
    { status: 'DEFERRED', fields: ['Country.id'], reason: 'The normalizer ensures an ID on this write path, but general post-write immutability, provenance, and graph identity lineage are not enforced.' },
    'No identity root, schema contract, source provenance, graph move/merge/split lineage, or historical deletion policy is established.',
    ['This fragment applies only after the existing normalized write path; it does not apply to raw legacy data read before normalization.']),

  city: contract(
    'city', 'city-instance',
    [field('City.id', 'primary-identity-key', cityIdFragments, 'after-successful-normalized-world-write',
      'A normalized City row has an ID; legacy ID derivation includes its parent Country path and same-name occurrence index. No source marker records the ID origin.')],
    [predicate('city', 'city-normalized-write-id',
      'After normalizeWorldGraphIds runs through the existing world write path, City.id is non-empty and unique among City IDs.',
      'Normalized _internal_setCountries commit output only.', [
        'Legacy ID derivation depends on the parent Country path and same-name occurrence index.',
        'No dedicated graph hydrate migration or explicit/generated provenance marker exists.',
      ])],
    { status: 'DEFERRED', fields: ['City.id'], reason: 'The normalizer ensures an ID on this write path, but general post-write immutability, provenance, and graph move/merge/split lineage are not established.' },
    'No identity root, schema version, source provenance, graph move/merge/split lineage, or historical deletion policy is established.',
    ['This fragment is conditional on normalized write output and cannot be used to infer identity from city display name alone.']),

  faction: contract(
    'faction', 'faction-instance',
    [field('Faction.id', 'primary-identity-key', factionIdFragments, 'after-successful-normalized-world-write',
      'The world normalizer ensures a per-kind Faction ID, while the audited Faction creation UI also provides an explicit random ID. These paths do not establish one global provenance contract.')],
    [predicate('faction', 'faction-normalized-write-id',
      'After normalizeWorldGraphIds runs through the existing world write path, Faction.id is non-empty and unique among Faction IDs; the audited UI creation path supplies an explicit random ID and validates a selected headquarters reference.',
      'Normalized world write and the audited FactionScreen creation path only.', [
        'No identity root/schema/genesis field or explicit-vs-generated provenance marker is persisted.',
        'All field-specific reference writers and lifecycle transitions are not fully covered.',
      ])],
    { status: 'DEFERRED', fields: ['Faction.id'], reason: 'The ID is assigned/normalized on known paths, but a general immutable-field guard and complete create/move/merge/split/archive policy are not established.' },
    'No complete Faction lineage, merge/split, lifecycle, or deletion/archive identity policy is established.',
    ['Faction is an organization/political entity in the current Country → City → Faction graph; this is not a spatial Location identity.']),

  location: contract(
    'location', 'location-identity-not-established',
    [], [],
    { status: 'DEFERRED', fields: [], reason: 'No independently persisted LocationId or authoritative Location entity write/read contract was found in the audited paths.' },
    'No Location identity root, lineage, lifecycle, clone/merge/split, revival, or deletion policy can be declared.',
    ['Character.location remains a countryName/cityName reference. Candidate Country/City IDs are resolution hints only, not Location identity.']),

  relationship: contract(
    'relationship', 'legacy-directed-name-pair-edge',
    [field('RelationEdge Store key = sorted(a, b).join("::")', 'composite-compatibility-key', relationshipFragments, 'same-relationship-display-name-pair-only',
      'This is the existing persisted compatibility key for a relationship edge, not a CharacterId-based stable identity root.'),
     field('RelationEdge.id', 'derived-payload-key', relationshipFragments, 'same-relationship-display-name-pair-only',
      'Payload ID is retained separately from Store Map Key and is normally derived from the same current name pair; it is not treated as a cross-rename identity root.')],
    [predicate('relationship', 'relationship-current-name-pair-key',
      'For the current names a/b, edgeId derives the sorted display-name pair key; the edge payload retains a/b and directional aToB/bToA values relative to those sorted endpoints.',
      'Same current display-name pair only; no rename continuity.', [
        'A character rename can change the derived key and current endpoint text.',
        'No CharacterId endpoint migration, alias history, valid-time model, or source-event lineage is established.',
      ])],
    { status: 'DEFERRED', fields: ['RelationEdge Store key', 'RelationEdge.id'], reason: 'The compatibility key is derived from mutable display names; global immutability or rename continuity is not established.' },
    'No stable CharacterId pair identity, relationship lineage, valid-time transitions, merge/split policy, or historical deletion policy is established.',
    ['This contract describes the current compatibility key only; it does not call that key a permanent Relationship identity.'],
    ['Keep name-pair keys and aToB/bToA direction semantics unchanged; any future re-key requires a separate migration with real legacy fixtures.']),
});

function readinessFragment(kind: IdentityContractObjectKind, fragmentId: string) {
  return readiness(kind).fragments.find(row => row.predicateId === fragmentId);
}

function validateContractCatalog(): void {
  for (const [kind, row] of Object.entries(IDENTITY_P_ID_CONTRACT_DRAFTS) as [IdentityContractObjectKind, IdentityContractDraft][]) {
    if (row.objectKind !== kind) throw new Error(`P_id contract kind mismatch: ${kind}`);
    for (const predicateDraft of row.predicates) {
      if (!readinessFragment(kind, predicateDraft.sourceReadinessFragmentId)) {
        throw new Error(`P_id contract references missing readiness fragment: ${kind}/${predicateDraft.sourceReadinessFragmentId}`);
      }
    }
  }
}
validateContractCatalog();

/** Cross-object references are kept separate from the object's own P_id. */
export const IDENTITY_REFERENCE_CONTRACT_DRAFTS: Readonly<Record<string, IdentityReferenceContractDraft>> = deepFreeze(
  Object.fromEntries(Object.entries(IDENTITY_REFERENCE_READINESS).map(([key, row]: [string, IdentityReferenceReadinessRecord]) => [key, {
    contractId: `vn.reference.${key}.draft`,
    sourceReadinessKey: key,
    referenceKind: row.referenceKind,
    status: row.status,
    fields: [...row.fields],
    observedLifecycle: row.observedLifecycle,
    unresolvedGuarantees: [...row.unresolvedGuarantees],
    boundary: 'Reference existence/lifecycle is not the same as endpoint identity; preserve historical references unless a dedicated migration/archival rule is proven.',
  }])));

export function getIdentityPIdContractDraftSummary(): {
  contractCount: number;
  partialCount: number;
  deferredCount: number;
  predicateCount: number;
  referenceContractCount: number;
  deferredPolicyCount: number;
} {
  const rows = Object.values(IDENTITY_P_ID_CONTRACT_DRAFTS);
  const policyKeys: Array<keyof IdentityContractDraft['policies']> = [
    'lineageRules', 'allowedLifecycleTransitions', 'clonePolicy', 'mergePolicy', 'splitPolicy', 'revivalPolicy', 'deletionPolicy',
  ];
  return {
    contractCount: rows.length,
    partialCount: rows.filter(row => row.status === 'PARTIAL').length,
    deferredCount: rows.filter(row => row.status === 'DEFERRED').length,
    predicateCount: rows.reduce((sum, row) => sum + row.predicates.length, 0),
    referenceContractCount: Object.keys(IDENTITY_REFERENCE_CONTRACT_DRAFTS).length,
    deferredPolicyCount: rows.reduce((sum, row) => sum + policyKeys.filter(key => row.policies[key].status === 'DEFERRED').length, 0),
  };
}

export function getIdentityPIdContractDraft(kind: IdentityContractObjectKind): IdentityContractDraft {
  return IDENTITY_P_ID_CONTRACT_DRAFTS[kind];
}
