import { RELATIONSHIP_AUTHORITY_AUDIT } from './relationshipAuthorityMatrix';
import {
  buildRelationshipJournalEvidenceAudit,
  type RelationshipJournalEvidenceKind,
  type RelationshipJournalEvidenceRecord,
} from './relationshipJournalEvidence';

export type RelationshipFieldAuthorityStatus =
  | 'CURRENT_EDGE_INDEX_NOT_STABLE_IDENTITY'
  | 'DUAL_PERSISTED_UNRESOLVED'
  | 'EDGE_FLAG_WITH_CHARACTER_COMPATIBILITY_SIGNAL'
  | 'EDGE_LABELS_NOT_CLOSED_TYPE_CATALOG'
  | 'EDGE_METADATA_NOT_EVENT_PROVENANCE'
  | 'DERIVED_COMPATIBILITY_RULE_NOT_SEPARATE_FIELD'
  | 'SHARED_SINGLE_AFFINITY_ACROSS_MODES'
  | 'SEPARATE_DOMAIN';

export type RelationshipFieldEvidenceRole =
  | 'writer'
  | 'reader'
  | 'normalizer'
  | 'projection'
  | 'persistence'
  | 'transaction'
  | 'event'
  | 'cleanup'
  | 'compatibility';

export interface RelationshipFieldSourceEvidence {
  path: string;
  symbol: string;
  role: RelationshipFieldEvidenceRole;
  detail: string;
}

export interface RelationshipFieldAuthorityRow {
  id: string;
  field: string;
  status: RelationshipFieldAuthorityStatus;
  currentRepresentations: readonly string[];
  sourceEvidence: readonly RelationshipFieldSourceEvidence[];
  currentWriteSemantics: readonly string[];
  readSemantics: readonly string[];
  eventEvidenceLimits: readonly string[];
  migrationRequirements: readonly string[];
}

export interface RelationshipMutationEventMatcher {
  commandTypes: readonly string[];
  origins: readonly string[];
}

export interface RelationshipMutationEventCrosswalkRow {
  mutationPathId: string;
  sourceCommandBoundary: string;
  matchers: readonly RelationshipMutationEventMatcher[];
  expectedEvidenceKinds: readonly RelationshipJournalEvidenceKind[];
  directStoreWritesWithoutDedicatedEdgeEvent: readonly string[];
  evidenceLimit: string;
}

export interface RelationshipMutationEventCrosswalkObservation {
  mutationPathId: string;
  suppliedMatchingEventCount: number;
  suppliedEvidenceKinds: readonly RelationshipJournalEvidenceKind[];
  observedOrigins: readonly string[];
  observation: 'OBSERVED_IN_SUPPLIED_SNAPSHOT' | 'NOT_OBSERVED_IN_SUPPLIED_SNAPSHOT' | 'NO_PRODUCTION_EVENT_PATH_KNOWN';
  directStoreWritesWithoutDedicatedEdgeEvent: readonly string[];
  limitation: string;
}

export interface RelationshipOpaqueCharacterPayloadEntrance {
  commandTypes: readonly string[];
  origin: string;
  sourcePath: string;
  symbol: string;
  payloadFact: string;
  eventSummaryFact: string;
  inferenceLimit: string;
}

export interface RelationshipFieldAuthorityReadinessReport {
  version: '20.61.4';
  kind: 'READ_ONLY_RELATIONSHIP_FIELD_AUTHORITY_AND_EVENT_COVERAGE';
  sourceAuthorityStatus: 'PARTIAL_DUAL_SOURCE_REMAINS';
  productionIntegration: 'NONE';
  suppliedJournalCompleteness: 'NOT_ESTABLISHED';
  fieldRows: readonly RelationshipFieldAuthorityRow[];
  mutationCrosswalk: readonly RelationshipMutationEventCrosswalkRow[];
  possibleUndisclosedCharacterPayloadEntrances: readonly RelationshipOpaqueCharacterPayloadEntrance[];
  observations: readonly RelationshipMutationEventCrosswalkObservation[];
  journalEvidence: ReturnType<typeof buildRelationshipJournalEvidenceAudit>['coverage'];
  guarantees: {
    readsNoStore: true;
    writesNoStore: true;
    persistsNothing: true;
    emitsNoEvents: true;
    mintsNoIds: true;
    authorizesNoMigration: true;
    absenceFromSuppliedJournalProvesNoEvent: false;
    directEdgeWritesHavePerEdgeDomainEvent: false;
    stableRelationIdEstablished: false;
    realSaveCompatibilityEstablished: false;
  };
}

function deepFreeze<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value as Record<string, unknown>)) deepFreeze(child);
  }
  return value;
}

const evidence = (
  path: string,
  symbol: string,
  role: RelationshipFieldEvidenceRole,
  detail: string,
): RelationshipFieldSourceEvidence => ({ path, symbol, role, detail });

const fieldRows: RelationshipFieldAuthorityRow[] = [
  {
    id: 'edge-endpoint-key-and-id',
    field: 'RelationEdge.a / b / id + useRelationStore.edges Map Key',
    status: 'CURRENT_EDGE_INDEX_NOT_STABLE_IDENTITY',
    currentRepresentations: [
      'RelationEdge.a / RelationEdge.b are sorted current display names.',
      'RelationEdge.id and Map Key are the sorted display-name pair joined by "::".',
      'Character.characterId is a separate stable runtime identity; it is not currently stored as a relation endpoint.',
    ],
    sourceEvidence: [
      evidence('stores/useRelationStore.ts', 'edgeId / upsertEdge', 'writer', 'Uses the current endpoint names sorted by JavaScript default string ordering and joins them with the reserved "::" separator.'),
      evidence('domain/relationshipProjection.ts', 'renameRelationEdgeEndpoints', 'writer', 'The authoritative rename path rekeys the endpoint names and swaps aToB/bToA when the new canonical order reverses.'),
      evidence('domain/relationshipEndpointIdentityAudit.ts', 'buildRelationshipEndpointIdentityAudit', 'compatibility', 'Builds exact-name-to-CharacterId candidates only from caller-supplied snapshots; it does not rewrite persisted keys.'),
    ],
    currentWriteSemantics: [
      'The pair key identifies a current edge index, not a durable relation entity root or a stable historical relation ID.',
      'A self-edge, reserved separator, or canonical key collision is rejected by current preflight/rename paths.',
    ],
    readSemantics: [
      'Readers address the edge using the same current display-name pair key or resolve it through current character names.',
      'The endpoint identity audit treats historical aliases as diagnostic clues only; current exact names must match for a candidate mapping.',
    ],
    eventEvidenceLimits: [
      'character.rename records the old/new names and CharacterId at command level, but direct per-edge rekey before/after values have no dedicated edge event.',
      'The UI eventBus character:renamed signal is not a DomainEvent and is not used as commit proof.',
    ],
    migrationRequirements: [
      'Any future CharacterId rekey must preserve endpoint direction for every endpoint ordering and reject ambiguous/reused names.',
      'No relationId generation policy, alias lifetime, or stable relation lineage is established by this row.',
    ],
  },
  {
    id: 'edge-a-to-b',
    field: 'RelationEdge.aToB',
    status: 'DUAL_PERSISTED_UNRESOLVED',
    currentRepresentations: ['RelationEdge.aToB', 'Character.affinities[].affinityValue for the same directed pair after endpoint orientation mapping'],
    sourceEvidence: [
      evidence('stores/useRelationStore.ts', 'setAffinity / upsertEdge', 'writer', 'Writes the directed value relative to the canonical edge endpoints; callers must preserve from/to orientation.'),
      evidence('domain/relationshipProjection.ts', 'buildRelationshipPairProjections', 'projection', 'Builds pair directions from Character affinity records using its own endpoint ordering, which differs from the Store key ordering in some Unicode/case scenarios.'),
      evidence('services/authoritativeRelationshipService.ts', 'synchronizeChangedAffinityEdgesFromCharacters', 'projection', 'Runtime Story/Interaction/Cruise/drift writes only changed directed rows through setAffinityProjection; an unchanged or absent direction does not overwrite Edge values.'),
      evidence('services/authoritativeRelationshipService.ts', 'synchronizeRelationEdgesFromCharacters', 'projection', 'Full Character->Edge projection is bootstrap-only after world.initialize resets RelationStore.'),
      evidence('services/itemTransactionService.ts', 'transferItem', 'writer', 'Quick-gift goodwill can write the sender-to-recipient or recipient-to-sender directed edge value as a side effect of item.transaction, depending on the recipient direction.'),
    ],
    currentWriteSemantics: [
      'Explicit setAffinity clamps to [-100,100], sets met=true, and updates only the requested direction; runtime affinity projection uses setAffinityProjection and preserves an existing met flag.',
      'The runtime delta service updates only changed directions on an existing Edge; a missing Edge is bootstrapped once from its current Character pair snapshot.',
      'A pre-existing edge can receive a directed value without a corresponding affinity source label being added to sources.',
    ],
    readSemantics: [
      'getDirectedAffinity maps the requested from/to pair onto aToB or bToA according to stored endpoints.',
      'Character and Social Graph screens prefer edge values on relevant display paths but retain Character affinity fallbacks.',
    ],
    eventEvidenceLimits: [
      'A direct setAffinity call does not emit a dedicated per-edge DomainEvent.',
      'A parent relationship.set, character.update, or item.transaction event may describe the operation, but does not prove the exact before/after aToB value.',
    ],
    migrationRequirements: [
      'Preserve raw aToB exactly unless a separately verified orientation transform is required; never infer a missing direction from its opposite.',
      'Dual-source conflicts remain manual review; no global winner is selected.',
    ],
  },
  {
    id: 'edge-b-to-a',
    field: 'RelationEdge.bToA',
    status: 'DUAL_PERSISTED_UNRESOLVED',
    currentRepresentations: ['RelationEdge.bToA', 'Character.affinities[].affinityValue for the reverse directed pair after endpoint orientation mapping'],
    sourceEvidence: [
      evidence('stores/useRelationStore.ts', 'setAffinity / upsertEdge', 'writer', 'Writes the reverse direction relative to canonical edge endpoints without implying symmetry.'),
      evidence('domain/relationshipProjection.ts', 'buildRelationshipPairProjections', 'projection', 'Constructs reverse direction independently from the reverse Character affinity record.'),
      evidence('services/authoritativeRelationshipService.ts', 'synchronizeChangedAffinityEdgesFromCharacters', 'projection', 'Leaves an unchanged reverse direction intact and only writes the reverse direction when its Character row changed.'),
      evidence('services/authoritativeRelationshipService.ts', 'synchronizeRelationEdgesFromCharacters', 'projection', 'Full Character->Edge projection is restricted to world.initialize after RelationStore reset.'),
      evidence('services/abilityService.ts', 'getDirectedAffinity call sites', 'reader', 'Reads directed affinity for teacher/learner and other role-specific checks.'),
    ],
    currentWriteSemantics: [
      'The two directions are independent values; the implementation does not assume aToB equals bToA.',
      'Runtime affinity deltas update only the changed direction; a missing Edge is bootstrapped from both available directions in the current pair snapshot.',
      'If a same-name endpoint changes CharacterId between the pre-engine snapshot and projection while an Edge already exists, the command rejects the batch because the current Edge has no stable endpoint identity.',
      'New-edge default values and later explicit updates are governed by existing Store code; this audit does not rewrite those defaults.',
    ],
    readSemantics: [
      'Reverse-direction gameplay queries read bToA when the caller requests edge endpoint b to a.',
      'Do not interchange this value with aToB during migration or stable-ID conversion.',
    ],
    eventEvidenceLimits: [
      'Generic command summaries may contain a candidate requested value, but no dedicated edge before/after event exists.',
      'Journal absence or a missing value in the bounded summary cannot establish that the reverse value was zero or absent.',
    ],
    migrationRequirements: [
      'Preserve reverse direction separately and test all permutations of endpoint ordering.',
      'An omitted reverse Character affinity is not authority to delete or reset bToA.',
      'A same-name endpoint identity change with an existing name-keyed Edge remains CONFLICT/DEFERRED; the runtime projection rejects rather than reattaching the old Edge to a new CharacterId.',
    ],
  },
  {
    id: 'edge-tags',
    field: 'RelationEdge.tags',
    status: 'DUAL_PERSISTED_UNRESOLVED',
    currentRepresentations: ['RelationEdge.tags: string[]', 'Character.relationships[].with / type'],
    sourceEvidence: [
      evidence('stores/useRelationStore.ts', 'setTags / upsertEdge', 'writer', 'Merges free-text tags; setTags also sets met=true and raises direction values to the type-specific initial bonus floor.'),
      evidence('services/authoritativeRelationshipService.ts', 'syncRelationshipPair / getRelationTypes / synchronizeRelationEdgesFromCharacters', 'writer', 'Formal pair sync writes both Character relationship arrays and edge tags; reads relation types from Character.relationships; full tag projection runs only during world.initialize after RelationStore reset.'),
      evidence('components/CharacterScreen.tsx', 'relationship editor add-row action', 'writer', 'An empty relationship editor row may be persisted in Character.relationships before it becomes a confirmed edge tag.'),
      evidence('domain/relationshipBonusRules.ts', 'getMarriageExclusivityError', 'reader', 'Marriage exclusivity derives from free-text relationship strings and checks both Character-side relationships and edge tags.'),
    ],
    currentWriteSemantics: [
      'Tags are free strings, deduplicated during Store writes; they are not a closed RelationType registry.',
      'The world.initialize bootstrap supplies a projected tag array (including an empty array) from initial Character rows after RelationStore reset; runtime affinity-only projection does not write tags, so it does not erase Edge-only labels. Formal pair sync remains the explicit active-tag replacement path.',
      'The UI blank-row behavior is an editing state and must not automatically become a confirmed social fact.',
    ],
    readSemantics: [
      'getRelationTypes reads Character.relationships rather than Edge.tags.',
      'Marriage/romance compatibility rules still inspect Character.relationships and/or Edge.tags depending on the rule path.',
    ],
    eventEvidenceLimits: [
      'Formal relationship commands may summarize requested tags, but direct Store tag changes have no separate edge event.',
      'An empty or omitted tags summary cannot distinguish an intentionally empty type set from an omitted/truncated summary.',
    ],
    migrationRequirements: [
      'Preserve the raw tag list, order policy, duplicates/normalization evidence and blank editor rows as separate compatibility information until adjudicated.',
      'Do not silently union, intersect, canonicalize or drop labels across the two persisted stores.',
    ],
  },
  {
    id: 'edge-met',
    field: 'RelationEdge.met',
    status: 'EDGE_FLAG_WITH_CHARACTER_COMPATIBILITY_SIGNAL',
    currentRepresentations: ['RelationEdge.met', 'Character.affinities record presence as a compatibility “met/social link exists” signal'],
    sourceEvidence: [
      evidence('stores/useRelationStore.ts', 'upsertEdge / setTags / setAffinity / setAffinityProjection', 'writer', 'New edge defaults and explicit setTags/setAffinity keep met=true semantics; setAffinityProjection preserves the current met flag on an existing Edge.'),
      evidence('services/authoritativeRelationshipService.ts', 'markCharactersAsMet', 'writer', 'Creates neutral Character affinity links and a met=true edge without adding a relationship type tag.'),
      evidence('components/CharacterScreen.tsx', 'isMeaningfulAffinity', 'reader', 'Treats a Character affinity record as a meaningful acquaintance/social link under the current compatibility semantics.'),
      evidence('services/itemTransactionService.ts', 'canQuickGiftBetween', 'reader', 'Quick gift requires met=true and mutual Character affinity links.'),
    ],
    currentWriteSemantics: [
      'met is a separate edge boolean and is not equivalent to any one affinity threshold or relation-type tag.',
      'Runtime affinity-only projection does not promote an existing met=false Edge. Full Character projection is bootstrap-only after world.initialize resets the Store; a persisted met=false/Character-row mismatch remains a manual-review evidence conflict, not a runtime auto-upgrade.' ,
    ],
    readSemantics: [
      'listFor and several graph/UI paths use met as an edge visibility/acquaintance gate.',
      'Quick gift separately checks mutual affinity row presence in addition to met.',
    ],
    eventEvidenceLimits: [
      'A characters-met command records an operation summary, not complete per-edge before/after met history.',
      'No independent met-changed event or met valid-time range exists.',
    ],
    migrationRequirements: [
      'Keep met and affinity row existence as distinct source facts during planning.',
      'Any conflict between met=false and a present Character affinity remains manual review; no silent promotion/demotion.',
    ],
  },
  {
    id: 'edge-sources',
    field: 'RelationEdge.sources',
    status: 'EDGE_METADATA_NOT_EVENT_PROVENANCE',
    currentRepresentations: ['RelationEdge.sources: string[] of short source labels'],
    sourceEvidence: [
      evidence('stores/useRelationStore.ts', 'upsertEdge / setTags', 'writer', 'Merges source labels such as manual, tags, meet and character-projection.'),
      evidence('services/authoritativeRelationshipService.ts', 'syncRelationshipPair / markCharactersAsMet / synchronizeRelationEdgesFromCharacters / synchronizeChangedAffinityEdgesFromCharacters', 'writer', 'Formal pair/meeting/bootstrap paths supply descriptive source labels; runtime affinity delta adds affinity-projection only when creating a missing Edge, not when updating an existing Edge.'),
      evidence('domain/domainEvent.ts', 'DomainEvent', 'event', 'DomainEvent has a separate eventId, commandId, transactionId, origin and status; these are not stored in sources by current source code.'),
    ],
    currentWriteSemantics: [
      'sources is descriptive metadata and is often merged; it is not a list of committed event IDs.',
      'Some direct directed-affinity updates to an existing edge do not add a new affinity source label.',
    ],
    readSemantics: [
      'No complete gameplay reader establishes sources as event provenance or authority.',
      'Migration diagnostics may preserve these labels, but must not reinterpret them as event references.',
    ],
    eventEvidenceLimits: [
      'There is no sourceEventId/causationId mapping for each edge source label.',
      'The relationship journal audit explicitly reports eventIdIsRelationEdgeSource=false.',
    ],
    migrationRequirements: [
      'Copy source labels verbatim as legacy metadata; store any future verified event provenance in a separate field/record after a separately designed schema change.',
      'Do not fabricate event IDs from label strings.',
    ],
  },
  {
    id: 'character-affinities',
    field: 'Character.affinities',
    status: 'DUAL_PERSISTED_UNRESOLVED',
    currentRepresentations: ['Character.affinities[]: targetName / affinityValue / state / compatibility metadata', 'RelationEdge.aToB / bToA projection'],
    sourceEvidence: [
      evidence('domain/affinityRules.ts', 'normalizeAffinityRecords', 'normalizer', 'Requires array input, trims target names, ignores blank targets, rejects non-finite numeric values, last-row-wins for duplicate targets and clamps to [-100,100].'),
      evidence('stores/useCharacterStore.ts', 'sanitizeAndCalculateStats / _internal_updateCharacter / _internal_addOrUpdateCharacter', 'writer', 'Affinity records are normalized and persisted with the Character component.'),
      evidence('services/interactionEngine.ts', 'updateAffinitiesFromStory / applyPassiveAffinityDrift', 'writer', 'Story/Erotic deltas and passive drift update this field; new narrative affinity can establish a neutral row, while passive drift only affects existing rows.'),
      evidence('components/CharacterScreen.tsx', 'AffinitySection / isMeaningfulAffinity', 'reader', 'Reads affinity values and row presence with UI fallback behavior.'),
    ],
    currentWriteSemantics: [
      'Character.affinities is persistent data, not an ephemeral UI cache.',
      'One shared numeric record is used across Story and Interaction/Erotic; mode-specific multipliers affect a proposed delta, not separate tracks.',
      'The normalizer’s last-row-wins policy is a compatibility behavior, not proof that it is the correct cross-store conflict winner.',
    ],
    readSemantics: [
      'When shared met edges exist, some UI reads prefer edge values but may fall back to Character.affinities.',
      'Quick gift checks mutual row presence; protagonist-exclusive and other policies also inspect relationship/affinity fields.',
    ],
    eventEvidenceLimits: [
      'character.update summaries can mention affinities but do not include exact before/after values.',
      'character.create/set-protagonist/upsert summaries record displayName only; the created payload may carry affinity rows without the summary identifying the field.',
    ],
    migrationRequirements: [
      'Preserve each row’s exact target and value before any normalization or stable-ID mapping; duplicate targets and last-row-wins effects require explicit review.',
      'Do not convert a missing row into zero, or infer deletion from a missing/truncated event summary.',
    ],
  },
  {
    id: 'character-relationships',
    field: 'Character.relationships',
    status: 'DUAL_PERSISTED_UNRESOLVED',
    currentRepresentations: ['Character.relationships[]: with / type free-text rows', 'RelationEdge.tags projection'],
    sourceEvidence: [
      evidence('stores/useCharacterStore.ts', '_internal_updateCharacter / _internal_addOrUpdateCharacter', 'writer', 'Character relationships are included in the persisted Character component and guarded against protagonist-exclusive violations.'),
      evidence('services/authoritativeRelationshipService.ts', 'syncRelationshipPair / getRelationTypes / synchronizeRelationEdgesFromCharacters', 'writer', 'Formal pair service writes both Character arrays; type reads come from Character.relationships; full tag bootstrap runs only after world.initialize resets RelationStore.'),
      evidence('components/CharacterScreen.tsx', 'relationship editor', 'writer', 'Relationship editing can create a blank row on one Character before any confirmed paired Edge tag exists.'),
      evidence('domain/relationshipBonusRules.ts', 'getMarriageExclusivityError / relationship string predicates', 'reader', 'Compatibility rules interpret free-text labels such as spouse, romance and kinship.'),
    ],
    currentWriteSemantics: [
      'This is an intentional persisted field with business consumers, not merely a derived read cache.',
      'Relationship row normalization is not the same as normalizeAffinityRecords; do not assume identical trimming, duplicate or blank-row semantics.',
    ],
    readSemantics: [
      'getRelationTypes and the Character relationship editor read this field directly.',
      'Marriage and protagonist-exclusive policy code inspect Character relationships as part of current compatibility checks.',
    ],
    eventEvidenceLimits: [
      'character.update events can report the field name but not the full relationship rows.',
      'New Character create/upsert commands report only displayName and may hide an initial relationships payload.',
    ],
    migrationRequirements: [
      'Preserve both directional Character arrays independently, including blanks/duplicates until current rule semantics are evaluated.',
      'Do not replace this field with edge tags until all rule readers and empty-row UI behavior have a compatibility projection contract.',
    ],
  },
  {
    id: 'marriage-romance-compatibility',
    field: 'Marriage / romance / kinship compatibility state',
    status: 'DERIVED_COMPATIBILITY_RULE_NOT_SEPARATE_FIELD',
    currentRepresentations: [
      'Free-text Character.relationships[].type / RelationEdge.tags string patterns.',
      'Domain rule predicates and gender/protagonist constraints; there is no standalone persisted MarriageStatus/RomanceStatus entity.',
    ],
    sourceEvidence: [
      evidence('domain/relationshipBonusRules.ts', 'getMarriageExclusivityError / relation type predicates', 'reader', 'Derives marriage/romance/kinship semantics from free-text relationship labels and enforces current gender-specific exclusivity policy.'),
      evidence('services/authoritativeRelationshipService.ts', 'syncRelationshipPair', 'writer', 'Writes requested free-text labels into both Character relationship arrays and edge tags.'),
      evidence('services/characterPolicyService.ts', 'setCharacterProtagonistExclusive', 'writer', 'Protagonist-exclusive policy clears disallowed links under its own transaction and does not establish a general relationship type.'),
    ],
    currentWriteSemantics: [
      'Marriage and romance are currently derived compatibility rules over persisted free-text relationship rows/tags, not independent typed lifecycle objects.',
      'Current male-multiple-wives / female-single-husband logic is an intentional rule and is not altered by this audit.',
    ],
    readSemantics: [
      'Marriage exclusivity checks both Character-side and Edge-side compatibility strings.',
      'Some ability eligibility paths use spouse/partner labels plus directed affinity; they must not be simplified into one boolean.',
    ],
    eventEvidenceLimits: [
      'The journal can observe requested labels/command origins only when those parameters survive bounded summary serialization.',
      'It does not preserve independent marriage start/end history or per-edge relationship status transitions.',
    ],
    migrationRequirements: [
      'Do not synthesize a formal marriage entity/status field as part of this migration-preparation round.',
      'Preserve existing labels and rule-derived compatibility; any later typed status must be an explicit separate schema/domain decision.',
    ],
  },
  {
    id: 'story-interaction-shared-affinity',
    field: 'Story / Interaction / Cruise affinity semantics',
    status: 'SHARED_SINGLE_AFFINITY_ACROSS_MODES',
    currentRepresentations: ['One Character.affinities row per target after current normalization', 'One RelationEdge directed pair'],
    sourceEvidence: [
      evidence('domain/affinityRules.ts', 'normalizeAffinityRecords / calculateModeAffinityDelta', 'normalizer', 'Current source stores one affinity value; Story/Erotic mode affects the selected delta, not separate relationship tracks.'),
      evidence('services/interactionEngine.ts', 'updateAffinitiesFromStory / applyPassiveAffinityDrift', 'writer', 'The current shared affinity rules are applied by the interaction and world-time pathways.'),
      evidence('tests/v236-single-relationship.test.mjs', 'single relationship regression', 'compatibility', 'Regression protects shared relationship values across modes.'),
    ],
    currentWriteSemantics: [
      'Story Cruise uses aggregate Story delta; Interaction/Erotic uses existing mode rules; both update the same underlying affinity record.',
      'The mode split must not be turned into separate persisted relation tracks.',
    ],
    readSemantics: ['All modes ultimately read the shared affinity state through existing Character/Edge readers.'],
    eventEvidenceLimits: ['Journal events report command intent/field names, not a complete mode-specific affinity history.'],
    migrationRequirements: ['Preserve a single shared value; do not reintroduce removed normal/erotic track fields.'],
  },
];

const mutationCrosswalk: RelationshipMutationEventCrosswalkRow[] = [
  {
    mutationPathId: 'formal-pair-set',
    sourceCommandBoundary: 'relationship.set origin relationship:sync-pair; nested character.update origins relationship:pair-a / relationship:pair-b.',
    matchers: [
      { commandTypes: ['relationship.set'], origins: ['relationship:sync-pair'] },
      { commandTypes: ['character.update'], origins: ['relationship:pair-a', 'relationship:pair-b'] },
    ],
    expectedEvidenceKinds: ['FORMAL_RELATION_SET', 'CHARACTER_RELATION_FIELD_UPDATE'],
    directStoreWritesWithoutDedicatedEdgeEvent: ['useRelationStore.setTags', 'useRelationStore.setAffinity'],
    evidenceLimit: 'The parent and nested command events do not include complete per-edge before/after edge values; direct setTags/setAffinity are not separate GameCommands.',
  },
  {
    mutationPathId: 'formal-pair-remove',
    sourceCommandBoundary: 'relationship.remove origin relationship:remove-pair; nested character.update origins relationship:remove-a / relationship:remove-b.',
    matchers: [
      { commandTypes: ['relationship.remove'], origins: ['relationship:remove-pair'] },
      { commandTypes: ['character.update'], origins: ['relationship:remove-a', 'relationship:remove-b'] },
    ],
    expectedEvidenceKinds: ['RELATIONSHIP_REMOVE', 'CHARACTER_RELATION_FIELD_UPDATE'],
    directStoreWritesWithoutDedicatedEdgeEvent: ['useRelationStore.removeEdge'],
    evidenceLimit: 'The command records removal intent/transaction state, not a per-edge deleted payload or tombstone.',
  },
  {
    mutationPathId: 'meeting-mark',
    sourceCommandBoundary: 'relationship.set origin relationship:characters-met; nested character.update origin relationship:mark-met.',
    matchers: [
      { commandTypes: ['relationship.set'], origins: ['relationship:characters-met'] },
      { commandTypes: ['character.update'], origins: ['relationship:mark-met'] },
    ],
    expectedEvidenceKinds: ['FORMAL_RELATION_SET', 'CHARACTER_RELATION_FIELD_UPDATE'],
    directStoreWritesWithoutDedicatedEdgeEvent: ['useRelationStore.upsertEdge'],
    evidenceLimit: 'The event describes meeting intent/pair count; it does not add a relation type tag or prove an edge before/after state.',
  },
  {
    mutationPathId: 'story-erotic-interaction',
    sourceCommandBoundary: 'Post-scene character.update affinity projection followed by relationship.set origin relationship:project-changed-affinity-directions.',
    matchers: [
      { commandTypes: ['character.update'], origins: ['character-store:update'] },
      { commandTypes: ['relationship.set'], origins: ['relationship:project-changed-affinity-directions'] },
    ],
    expectedEvidenceKinds: ['CHARACTER_RELATION_FIELD_UPDATE', 'RELATIONSHIP_AFFINITY_PROJECTION'],
    directStoreWritesWithoutDedicatedEdgeEvent: ['useRelationStore.upsertEdge'],
    evidenceLimit: 'The projection occurs after scene commit in a separate hidden transaction; its failure does not undo the already committed scene.',
  },
  {
    mutationPathId: 'passive-affinity-drift',
    sourceCommandBoundary: 'character.update origin world:passive-affinity-drift followed by relationship.set origin relationship:project-changed-affinity-directions.',
    matchers: [
      { commandTypes: ['character.update'], origins: ['world:passive-affinity-drift'] },
      { commandTypes: ['relationship.set'], origins: ['relationship:project-changed-affinity-directions'] },
    ],
    expectedEvidenceKinds: ['CHARACTER_RELATION_FIELD_UPDATE', 'RELATIONSHIP_AFFINITY_PROJECTION'],
    directStoreWritesWithoutDedicatedEdgeEvent: ['useRelationStore.upsertEdge'],
    evidenceLimit: 'The audit does not infer a changed value from the event; passive drift only applies to existing eligible affinity rows.',
  },
  {
    mutationPathId: 'story-cruise-aggregate',
    sourceCommandBoundary: 'Story Cruise aggregate character.update followed by relationship.set origin relationship:project-changed-affinity-directions inside the Cruise turn transaction.',
    matchers: [
      { commandTypes: ['character.update'], origins: ['character-store:update'] },
      { commandTypes: ['relationship.set'], origins: ['relationship:project-changed-affinity-directions'] },
    ],
    expectedEvidenceKinds: ['CHARACTER_RELATION_FIELD_UPDATE', 'RELATIONSHIP_AFFINITY_PROJECTION'],
    directStoreWritesWithoutDedicatedEdgeEvent: ['useRelationStore.upsertEdge'],
    evidenceLimit: 'Generic character-store:update is shared by many flows; only the outer caller/transaction context can distinguish Cruise from other affinity updates.',
  },
  {
    mutationPathId: 'quick-gift-goodwill',
    sourceCommandBoundary: 'item.transaction origin item-transaction:transfer; nested character.update origin item-gift:recipient-goodwill.',
    matchers: [
      { commandTypes: ['item.transaction'], origins: ['item-transaction:transfer'] },
      { commandTypes: ['character.update'], origins: ['item-gift:recipient-goodwill'] },
    ],
    expectedEvidenceKinds: ['POSSIBLE_ITEM_TRANSACTION_RELATION_SIDE_EFFECT', 'CHARACTER_RELATION_FIELD_UPDATE'],
    directStoreWritesWithoutDedicatedEdgeEvent: ['useRelationStore.setAffinity'],
    evidenceLimit: 'Gift eligibility/goodwill remains an item transaction side effect; no independent relationship.set event proves the precise goodwill value.',
  },
  {
    mutationPathId: 'protagonist-exclusive-cleanup',
    sourceCommandBoundary: 'character.update origin character-policy:protagonist-exclusive; nested field updates identify cleared Character projections.',
    matchers: [
      { commandTypes: ['character.update'], origins: ['character-policy:protagonist-exclusive', 'character-policy:exclusive-clear-female-link', 'character-policy:exclusive-clear-male-link'] },
    ],
    expectedEvidenceKinds: ['CHARACTER_RELATION_FIELD_UPDATE'],
    directStoreWritesWithoutDedicatedEdgeEvent: ['useRelationStore.removeEdge'],
    evidenceLimit: 'The direct edge deletion is a side effect of the existing protagonist-exclusive policy transaction, not a dedicated relationship.remove event.',
  },
  {
    mutationPathId: 'character-rename',
    sourceCommandBoundary: 'character.rename origin character:rename-authoritative; rekeys RelationEdge and rewrites Character references without global relationship reconciliation.',
    matchers: [
      { commandTypes: ['character.rename'], origins: ['character:rename-authoritative', 'character-store:rename'] },
      { commandTypes: ['character.update'], origins: ['character:rename:relationship-projection', 'character-store:update'] },
    ],
    expectedEvidenceKinds: ['CHARACTER_OR_WORLD_LIFECYCLE_SIGNAL', 'CHARACTER_RELATION_FIELD_UPDATE'],
    directStoreWritesWithoutDedicatedEdgeEvent: ['renameRelationEdgeEndpoints'],
    evidenceLimit: 'The rename event is a positive old/new identity clue; it does not include each rekeyed edge payload or prove a complete rename history.',
  },
  {
    mutationPathId: 'character-purge',
    sourceCommandBoundary: 'character.purge origin character-lifecycle:purge-completely; nested relationship.remove and survivor character updates.',
    matchers: [
      { commandTypes: ['character.purge'], origins: ['character-lifecycle:purge-completely'] },
      { commandTypes: ['relationship.remove'], origins: ['relationship:remove-pair'] },
      { commandTypes: ['character.update'], origins: ['character-lifecycle:purge-all-survivor-references', 'character-store:update'] },
    ],
    expectedEvidenceKinds: ['CHARACTER_OR_WORLD_LIFECYCLE_SIGNAL', 'RELATIONSHIP_REMOVE', 'CHARACTER_RELATION_FIELD_UPDATE'],
    directStoreWritesWithoutDedicatedEdgeEvent: ['useRelationStore.removeEdge via relationship cleanup/reconciliation'],
    evidenceLimit: 'The purge command records a lifecycle signal, not an independent tombstone for every removed relationship edge.',
  },
  {
    mutationPathId: 'world-initialize-reset',
    sourceCommandBoundary: 'world.initialize / world.reset / character.clear domain commands.',
    matchers: [
      { commandTypes: ['world.initialize', 'world.reset', 'character.clear'], origins: [] },
    ],
    expectedEvidenceKinds: ['CHARACTER_OR_WORLD_LIFECYCLE_SIGNAL'],
    directStoreWritesWithoutDedicatedEdgeEvent: ['useRelationStore reset/clear'],
    evidenceLimit: 'A reset event scopes a world-level lifecycle boundary; it does not produce per-edge deletion history and must not be confused with protagonist new-round behavior.',
  },
  {
    mutationPathId: 'legacy-orphan-api',
    sourceCommandBoundary: 'No production caller currently reaches relationshipSync.ts or migrateFromCharacters.',
    matchers: [],
    expectedEvidenceKinds: [],
    directStoreWritesWithoutDedicatedEdgeEvent: ['legacy relationshipSync direct Store helpers', 'useRelationStore.migrateFromCharacters'],
    evidenceLimit: 'No live production event path is established; retaining the dormant compatibility code is not evidence that it is currently used.',
  },
];

const possibleUndisclosedCharacterPayloadEntrances: RelationshipOpaqueCharacterPayloadEntrance[] = [
  {
    commandTypes: ['character.create', 'character.update'],
    origin: 'character-store:upsert',
    sourcePath: 'stores/useCharacterStore.ts',
    symbol: '_internal_addOrUpdateCharacter',
    payloadFact: 'The persisted Character component is constructed from finalChar, which may contain affinities and relationships supplied by the caller.',
    eventSummaryFact: 'The GameCommand parameters contain displayName only; the event summary does not disclose whether either relation field was present.',
    inferenceLimit: 'Treat a matching event only as a possible opaque relation-bearing Character payload. It is not proof that the caller actually supplied affinities or relationships.',
  },
  {
    commandTypes: ['character.create'],
    origin: 'character-store:set-protagonist',
    sourcePath: 'stores/useCharacterStore.ts',
    symbol: '_internal_setProtagonist',
    payloadFact: 'The full finalChar is persisted; an input Character object can carry relationship fields even though the command summary omits them.',
    eventSummaryFact: 'The GameCommand parameters contain displayName only; no relation field names or values are summarized.',
    inferenceLimit: 'Treat a matching event only as a possible opaque payload. Do not infer the protagonist was initialized with any specific relationship.',
  },
];

export const RELATIONSHIP_FIELD_AUTHORITY_READINESS = deepFreeze({
  version: '20.61.4' as const,
  kind: 'READ_ONLY_RELATIONSHIP_FIELD_AUTHORITY_READINESS' as const,
  sourceAuthorityStatus: 'PARTIAL_DUAL_SOURCE_REMAINS' as const,
  productionIntegration: 'NONE' as const,
  fieldRows,
  mutationCrosswalk,
  possibleUndisclosedCharacterPayloadEntrances,
  guarantees: {
    readsNoStore: true as const,
    writesNoStore: true as const,
    persistsNothing: true as const,
    emitsNoEvents: true as const,
    mintsNoIds: true as const,
    authorizesNoMigration: true as const,
    absenceFromSuppliedJournalProvesNoEvent: false as const,
    directEdgeWritesHavePerEdgeDomainEvent: false as const,
    stableRelationIdEstablished: false as const,
    realSaveCompatibilityEstablished: false as const,
  },
});

function matches(record: RelationshipJournalEvidenceRecord, matcher: RelationshipMutationEventMatcher): boolean {
  return matcher.commandTypes.includes(record.commandType)
    && (matcher.origins.length === 0 || matcher.origins.includes(record.origin));
}

/**
 * Cross-check a caller-supplied, bounded DomainEvent snapshot against the existing
 * V274 mutation-path inventory. NOT_OBSERVED only means not present in this input;
 * it never means an event or historical write did not happen.
 */
export function buildRelationshipFieldAuthorityReadinessReport(input: unknown): RelationshipFieldAuthorityReadinessReport {
  const journalAudit = buildRelationshipJournalEvidenceAudit(input);
  const journalEvidence = journalAudit.coverage;
  const records = journalAudit.records;
  const observations: RelationshipMutationEventCrosswalkObservation[] = mutationCrosswalk.map(path => {
    if (path.matchers.length === 0) {
      return {
        mutationPathId: path.mutationPathId,
        suppliedMatchingEventCount: 0,
        suppliedEvidenceKinds: [],
        observedOrigins: [],
        observation: 'NO_PRODUCTION_EVENT_PATH_KNOWN' as const,
        directStoreWritesWithoutDedicatedEdgeEvent: path.directStoreWritesWithoutDedicatedEdgeEvent,
        limitation: path.evidenceLimit,
      };
    }
    const matched = records.filter(record => path.matchers.some(matcher => matches(record, matcher)));
    return {
      mutationPathId: path.mutationPathId,
      suppliedMatchingEventCount: matched.length,
      suppliedEvidenceKinds: [...new Set(matched.map(record => record.evidenceKind))].sort(),
      observedOrigins: [...new Set(matched.map(record => record.origin))].sort(),
      observation: matched.length ? 'OBSERVED_IN_SUPPLIED_SNAPSHOT' as const : 'NOT_OBSERVED_IN_SUPPLIED_SNAPSHOT' as const,
      directStoreWritesWithoutDedicatedEdgeEvent: path.directStoreWritesWithoutDedicatedEdgeEvent,
      limitation: path.evidenceLimit,
    };
  });
  return deepFreeze({
    version: '20.61.4',
    kind: 'READ_ONLY_RELATIONSHIP_FIELD_AUTHORITY_AND_EVENT_COVERAGE',
    sourceAuthorityStatus: 'PARTIAL_DUAL_SOURCE_REMAINS',
    productionIntegration: 'NONE',
    suppliedJournalCompleteness: 'NOT_ESTABLISHED',
    fieldRows: RELATIONSHIP_FIELD_AUTHORITY_READINESS.fieldRows,
    mutationCrosswalk: RELATIONSHIP_FIELD_AUTHORITY_READINESS.mutationCrosswalk,
    possibleUndisclosedCharacterPayloadEntrances: RELATIONSHIP_FIELD_AUTHORITY_READINESS.possibleUndisclosedCharacterPayloadEntrances,
    observations,
    journalEvidence,
    guarantees: RELATIONSHIP_FIELD_AUTHORITY_READINESS.guarantees,
  });
}

export function summarizeRelationshipFieldAuthorityReadiness(): {
  fieldRowCount: number;
  mutationPathCount: number;
  unresolvedDualPersistenceCount: number;
  hasRealSaveFixture: false;
  productionIntegrated: false;
} {
  return {
    fieldRowCount: RELATIONSHIP_FIELD_AUTHORITY_READINESS.fieldRows.length,
    mutationPathCount: RELATIONSHIP_AUTHORITY_AUDIT.mutationPaths.length,
    unresolvedDualPersistenceCount: RELATIONSHIP_FIELD_AUTHORITY_READINESS.fieldRows.filter(row => row.status === 'DUAL_PERSISTED_UNRESOLVED').length,
    hasRealSaveFixture: false,
    productionIntegrated: false,
  };
}
