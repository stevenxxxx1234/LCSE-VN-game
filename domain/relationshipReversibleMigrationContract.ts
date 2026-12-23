/**
 * V20.61.4 data-only draft. This is deliberately not an executable migration,
 * Store adapter, command registration, save-schema change, or authorization gate.
 */
export type RelationshipMigrationGateStatus = 'REQUIRED' | 'DEFERRED' | 'NOT_IMPLEMENTED';

export interface RelationshipMigrationContractGate {
  id: string;
  status: RelationshipMigrationGateStatus;
  requirement: string;
  failureDisposition: string;
}

export interface RelationshipMigrationPreservedField {
  field: string;
  sourcePaths: readonly string[];
  preservationRule: string;
  unresolvedPolicy: string;
}

export interface RelationshipMigrationPhase {
  phase: number;
  name: string;
  requiredInputs: readonly string[];
  output: string;
  commitAllowed: false;
}

function deepFreeze<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value as Record<string, unknown>)) deepFreeze(child);
  }
  return value;
}

const gates: RelationshipMigrationContractGate[] = [
  {
    id: 'real-source-save-fixture',
    status: 'REQUIRED',
    requirement: 'A genuine redacted user save export with provenance, acquisition note and raw SHA-256 must be frozen before deriving fixtures.',
    failureDisposition: 'Without a real save, maintain synthetic-only status and do not claim legacy compatibility.',
  },
  {
    id: 'complete-character-and-edge-snapshots',
    status: 'REQUIRED',
    requirement: 'Caller must provide and separately attest complete Character entities (including deceased retained entities) and complete relation edge collection; completeness cannot be inferred from array/object shape.',
    failureDisposition: 'Mark snapshot incomplete/unknown; do not infer missing endpoint, orphan edge, or candidate deletion.',
  },
  {
    id: 'exact-injective-character-mapping',
    status: 'REQUIRED',
    requirement: 'Every current relation endpoint must map to exactly one valid CharacterId via exact current display name; duplicate names, ID collisions, alias-only matches, reused names and purge signals are blocking/manual review.',
    failureDisposition: 'Do not choose a candidate identity, merge characters, revive a purged identity, or rewrite endpoints.',
  },
  {
    id: 'per-field-conflict-policy',
    status: 'REQUIRED',
    requirement: 'Resolve conflicts independently for aToB, bToA, tags, met, sources, Character.affinities and Character.relationships; preserve original raw payload and evidence.',
    failureDisposition: 'Keep both source values and mark CONFLICT/MANUAL_REVIEW; no last-write-wins across stores.',
  },
  {
    id: 'relation-id-assignment-policy',
    status: 'DEFERRED',
    requirement: 'Choose a durable relationId generation/lineage policy that survives repeated snapshots, rename, import and idempotent retry.',
    failureDisposition: 'Do not mint synthetic relation IDs or pretend the current display-name key is a stable entity identity.',
  },
  {
    id: 'transactional-commit-adapter',
    status: 'DEFERRED',
    requirement: 'Prove one transaction boundary covering all affected stores, event commit, version checks, idempotency and crash recovery before registering a migration command.',
    failureDisposition: 'Remain read-only; do not partially migrate or fall back to direct Store writes.',
  },
  {
    id: 'real-save-rollback-and-replay',
    status: 'REQUIRED',
    requirement: 'Exercise backup restore, rollback, replay and idempotent retry against immutable real-save fixtures and compare pre/post state hashes.',
    failureDisposition: 'Abort migration; if outcome is unknown, retain backup and require authoritative Readback before any retry.',
  },
  {
    id: 'readback-and-postconditions',
    status: 'REQUIRED',
    requirement: 'After a future commit, read the authoritative state and verify endpoint identity, directed values, tags, met, source labels and compatibility projections field by field.',
    failureDisposition: 'Do not report VERIFIED_COMMITTED; keep outcome unknown or roll back through a proven compensating path.',
  },
];

const preservedFields: RelationshipMigrationPreservedField[] = [
  {
    field: 'edge identity/key/endpoints',
    sourcePaths: ['RelationEdge.id', 'RelationEdge.a', 'RelationEdge.b', 'useRelationStore.edges Map Key'],
    preservationRule: 'Capture the exact original Map Key, id, a and b independently before generating any candidate; retain the original endpoint order as evidence.',
    unresolvedPolicy: 'Current sorted display-name key is not relationId. Stable identity generation and alias lineage remain DEFERRED.',
  },
  {
    field: 'aToB / bToA',
    sourcePaths: ['RelationEdge.aToB', 'RelationEdge.bToA', 'Character.affinities'],
    preservationRule: 'Capture each direction separately; when endpoints are deliberately reoriented, swap only through a tested reversible permutation transform and preserve the original payload.',
    unresolvedPolicy: 'A missing direction is not zero and cannot be filled from its opposite; dual-source conflict requires manual review.',
  },
  {
    field: 'tags / Character.relationships',
    sourcePaths: ['RelationEdge.tags', 'Character.relationships[].with / type'],
    preservationRule: 'Preserve both arrays separately, including free-text spelling, blanks, duplicates and ordering evidence before any projection.',
    unresolvedPolicy: 'No silent union/intersection, blank-row promotion, or label deletion; marriage/romance compatibility rules remain in their existing form.',
  },
  {
    field: 'met',
    sourcePaths: ['RelationEdge.met', 'Character.affinities row presence'],
    preservationRule: 'Preserve the edge boolean and each Character row-presence fact as distinct evidence fields.',
    unresolvedPolicy: 'met=false with Character row presence is CONFLICT/MANUAL_REVIEW, not automatic true/false.',
  },
  {
    field: 'sources',
    sourcePaths: ['RelationEdge.sources'],
    preservationRule: 'Copy descriptive source labels verbatim without recasting them as event identifiers.',
    unresolvedPolicy: 'Event provenance must be introduced only through a separately designed versioned field/record; never derive eventId from label text.',
  },
  {
    field: 'lifecycle / historical evidence',
    sourcePaths: ['DomainEventJournal', 'Character lifecycle command events', 'current Character snapshot'],
    preservationRule: 'Keep event records, sequence gaps, transaction statuses, rename and purge clues, world-reset boundaries and snapshot source hashes separately attached to the migration evidence bundle.',
    unresolvedPolicy: 'Journal is bounded and incomplete; absence cannot prove no event. Deceased retention, permanent purge, protagonist new-round and world reset remain distinct.',
  },
];

const phases: RelationshipMigrationPhase[] = [
  {
    phase: 1,
    name: 'Freeze source evidence',
    requiredInputs: ['raw save bytes', 'raw SHA-256', 'source/provenance note', 'game build/schema metadata', 'redaction record'],
    output: 'Immutable source artifact and fixture manifest; no normalization or writes.',
    commitAllowed: false,
  },
  {
    phase: 2,
    name: 'Capture and hash complete snapshots',
    requiredInputs: ['caller-attested complete Character entity snapshot', 'caller-attested complete RelationEdge snapshot', 'bounded DomainEvent snapshot and its known retention metadata'],
    output: 'Canonical snapshot hashes, explicit coverage claims and event-history limitations.',
    commitAllowed: false,
  },
  {
    phase: 3,
    name: 'Resolve endpoint identity candidates',
    requiredInputs: ['exact current display-name map', 'valid CharacterId map', 'rename/purge/reset positive clues', 'collision diagnostics'],
    output: 'Injective mapping candidate or blocking/manual-review result; aliases remain diagnostic only.',
    commitAllowed: false,
  },
  {
    phase: 4,
    name: 'Plan field-preserving edge conversion',
    requiredInputs: ['raw edge payloads', 'both directional affinity projections', 'tags/relationships rows', 'met and sources values', 'per-field conflict policy'],
    output: 'Reversible candidate plan plus before-image and conflict ledger; no relationId minting until its policy is approved.',
    commitAllowed: false,
  },
  {
    phase: 5,
    name: 'Pre-commit validation and authorization',
    requiredInputs: ['real fixture regression', 'P_id identity evidence', 'P_exec and P_task checks appropriate to migration', 'rollback rehearsal', 'idempotency key and source hash binding'],
    output: 'Future migration command proposal; this round does not register or execute it.',
    commitAllowed: false,
  },
  {
    phase: 6,
    name: 'Commit, Readback and rollback rehearsal',
    requiredInputs: ['approved transaction adapter', 'backup', 'expected postconditions', 'event/transaction receipt', 'authoritative Readback'],
    output: 'VERIFIED_COMMITTED only after postconditions; otherwise OUTCOME_UNKNOWN / rolled back under a verified compensation plan.',
    commitAllowed: false,
  },
];

export const RELATIONSHIP_REVERSIBLE_MIGRATION_CONTRACT_DRAFT = deepFreeze({
  version: '20.61.4' as const,
  kind: 'DATA_ONLY_REVERSIBLE_MIGRATION_CONTRACT_DRAFT' as const,
  status: 'DRAFT_NOT_EXECUTABLE' as const,
  productionIntegration: 'NONE' as const,
  saveSchemaChanged: false as const,
  storeWrites: false as const,
  commandRegistered: false as const,
  idsMinted: false as const,
  migrationExecuted: false as const,
  authoritySwitchApproved: false as const,
  gates,
  preservedFields,
  phases,
  idempotencyDraft: {
    keyInputs: ['source save SHA-256', 'source schema/build version', 'frozen Character snapshot hash', 'frozen RelationEdge snapshot hash', 'migration contract version'],
    retryRule: 'The same source hashes and contract version must return the same candidate plan. A changed source hash creates a distinct plan and requires a new preflight.',
    unresolved: 'No production migration command, transaction adapter or idempotency-key registry is implemented.',
  },
  rollbackDraft: {
    beforeImage: 'Retain the exact raw source save and exact pre-migration snapshots for all affected stores.',
    commitRule: 'A future implementation must commit all authoritative data/projections within one proven transaction or a fully specified saga with durable compensations.',
    unknownOutcome: 'Timeout or missing Readback is OUTCOME_UNKNOWN; query the same idempotency key and authoritative state before retrying.',
    unresolved: 'No live rollback rehearsal on a real legacy save has been completed.',
  },
  prohibitions: [
    'Do not alter Story / Interaction / Cruise affinity formulas or mode dispatch.',
    'Do not alter acquaintance requirements, marriage/multi-spouse rules, protagonist-exclusive restrictions, or quick-gift eligibility/goodwill.',
    'Do not merge Character death, permanent NPC purge, protagonist new-round and world reset semantics.',
    'Do not merge Faction membership/control/influence with interpersonal relations.',
    'Do not rewrite RelationEdge keys, aToB/bToA, tags, met, sources or persisted save data in this draft.',
    'Do not interpret DomainEvent absence, a short sources label, a blank UI row or an omitted field summary as proof of no relation.',
  ],
});
