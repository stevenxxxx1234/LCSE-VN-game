/**
 * V20.61.8 read-only evidence catalog for the current game-world namespace,
 * relationship mutation/read paths, and legacy pair-label semantics.
 *
 * This module is deliberately isolated from production Stores/Services. It does
 * not mint WorldId/ResetEpoch/RelationId, mutate gameplay state, normalize saves,
 * execute migrations, or change the authority of Character/RelationEdge fields.
 */

function deepFreeze<T>(value: T): T {
  if (value && typeof value === 'object') {
    if (!Object.isFrozen(value)) Object.freeze(value);
    for (const child of Object.values(value as Record<string, unknown>)) deepFreeze(child);
  }
  return value;
}

export type WorldIdentityEvidenceStatus =
  | 'NOT_ESTABLISHED'
  | 'ESTABLISHED_FOR_CHARACTER_ONLY'
  | 'PERSISTED_VERSION_NOT_NAMESPACE'
  | 'ENTITY_ID_NOT_WORLD_ID'
  | 'RESET_TRANSACTION_WITHOUT_EPOCH'
  | 'NOT_LOCATED_IN_RUNTIME';

export interface WorldIdentityEvidenceRow {
  key: string;
  status: WorldIdentityEvidenceStatus;
  conclusion: string;
  sourcePaths: readonly string[];
  cannotInfer: readonly string[];
}

/**
 * These are code-backed findings, not schema proposals. In particular,
 * `WORLD_ID_MISSING` in identityContracts.ts is emitted for Country/City/Faction
 * row IDs; it is not proof that a game-world identity field already exists.
 */
export const GAME_WORLD_IDENTITY_EVIDENCE: readonly WorldIdentityEvidenceRow[] = deepFreeze([
  {
    key: 'game-world-id',
    status: 'NOT_ESTABLISHED',
    conclusion: '当前 Game Save / SaveManifest / GameState 未建立独立且稳定的 WorldId 字段合同。',
    sourcePaths: [
      'domain/saveManifest.ts:createSaveManifest',
      'domain/saveBundleContract.ts:CURRENT_GAME_SAVE_KEYS / normalizePersistedStore',
      'stores/useGameStore.ts:GameState / partialize',
    ],
    cannotInfer: [
      '不能从 visualNovelWorldState_v2 存档键名称推导全局 WorldId。',
      '不能把存档 checksum、bundle createdAt 或 story segment id 当作 WorldId。',
    ],
  },
  {
    key: 'world-version',
    status: 'PERSISTED_VERSION_NOT_NAMESPACE',
    conclusion: 'GameState.worldVersion 是持久化的权威写入版本/并发保护计数；命令提交会递增，回合快照恢复会恢复快照中的旧值。它不是 WorldId，也不是 ResetEpoch。',
    sourcePaths: [
      'stores/useGameStore.ts:worldVersion / _incrementWorldVersion / partialize',
      'domain/gameCommand.ts:gameCommandExecutor.execute',
      'services/turnTransaction.ts:applySnapshot',
    ],
    cannotInfer: [
      '不能用 worldVersion 作为关系 ID 命名空间。',
      '不能把 worldVersion 增加、回退或恢复解释成世界身份变更。',
    ],
  },
  {
    key: 'reset-epoch',
    status: 'NOT_ESTABLISHED',
    conclusion: '未发现可持久化、可恢复、随 world.reset/world.initialize 明确更新的 ResetEpoch 或等价 generation 字段。',
    sourcePaths: [
      'stores/useGameStore.ts:GameState',
      'stores/useWorldStore.ts:initialState / reset',
      'services/actionHandler.ts:startGame / restartGame',
      'domain/saveBundleContract.ts:CURRENT_GAME_SAVE_KEYS',
    ],
    cannotInfer: [
      '不能把 gameTimeInHours 重置为 0 当作 epoch 证据。',
      '不能把 countries 被清空/重新生成当作世界身份唯一边界。',
    ],
  },
  {
    key: 'character-id',
    status: 'ESTABLISHED_FOR_CHARACTER_ONLY',
    conclusion: 'CharacterId 已用于角色自身稳定身份；新角色使用随机 UUID（缺少 randomUUID 时回退到时间/随机值），旧档可按旧 ECS key + 姓名生成确定性兼容 ID；重命名保留 CharacterId。',
    sourcePaths: [
      'domain/characterIdentity.ts:createCharacterId / createLegacyCharacterId / ensureCharacterId',
      'stores/useCharacterStore.ts:_internal_renameCharacter / _internal_addOrUpdateCharacter',
    ],
    cannotInfer: [
      'CharacterId 本身没有 WorldId/ResetEpoch 组成部分。',
      '旧档 legacy CharacterId 的确定性不等于跨世界全局命名空间已建立。',
    ],
  },
  {
    key: 'country-city-faction-ids',
    status: 'ENTITY_ID_NOT_WORLD_ID',
    conclusion: 'Country.id、City.id、Faction.id 是世界图内实体 ID。identityContracts.ts 的 WORLD_ID_MISSING/WORLD_ID_DUPLICATE 诊断针对这些实体行的 id，不是 GameWorld 根 ID。',
    sourcePaths: [
      'domain/identityContracts.ts:inspectIdRows / IdentityWorldCountryRow / IdentityWorldCityRow / IdentityWorldFactionRow',
      'stores/useWorldStore.ts:countries',
    ],
    cannotInfer: [
      '不能把任一 Country/City/Faction id 提升为 WorldId。',
      '不能把同类实体 ID 唯一性验证当作世界 epoch 验证。',
    ],
  },
  {
    key: 'world-reset',
    status: 'RESET_TRANSACTION_WITHOUT_EPOCH',
    conclusion: 'restartGame 通过 world.reset 权威事务清空角色、Relation Store、世界和相关状态并重置时钟；没有分配/保存新的 WorldId 或 ResetEpoch。',
    sourcePaths: [
      'services/actionHandler.ts:restartGame',
      'stores/useCharacterStore.ts:_internal_clearAllCharacters',
      'stores/useRelationStore.ts:reset',
      'stores/useWorldStore.ts:reset',
    ],
    cannotInfer: [
      '不能把 world.reset 解释为已证明的全新世界身份。',
      '不能从清空关系 Store 推导旧关系的逐边 ended/tombstone 历史。',
    ],
  },
  {
    key: 'world-initialize',
    status: 'RESET_TRANSACTION_WITHOUT_EPOCH',
    conclusion: 'startGame 的 world.initialize 事务在建立新开局内容前清理多项世界 Store（包含 Relation Store），随后生成角色并同步关系投影；该流程未声明独立 WorldId/ResetEpoch。',
    sourcePaths: [
      'services/actionHandler.ts:startGame',
      'services/templateApplier.ts:applyConfirmedTemplate',
      'services/authoritativeRelationshipService.ts:synchronizeRelationEdgesFromCharacters',
    ],
    cannotInfer: [
      '不能把每次 world.initialize 自动映射为可迁移的 epoch id。',
      '不能将开局模板的角色关系标签解释成具有历史起止时间的独立 Relation 实例。',
    ],
  },
  {
    key: 'protagonist-new-round',
    status: 'NOT_LOCATED_IN_RUNTIME',
    conclusion: '在当前审计范围内未定位到独立的“主角死亡后开启新一轮”运行时入口；restartGame 已证实为 world.reset，不能替代该语义。',
    sourcePaths: [
      'services/actionHandler.ts:restartGame',
      'services/characterLifecycle.ts:purgeCharacterCompletely / death and inheritance paths',
      'components/GameScreen.tsx:重新开始入口',
    ],
    cannotInfer: [
      '不能把死亡、继承、永久 NPC purge、restartGame 和 protagonist new-round 合并成同一种生命周期操作。',
      '不能推导主角新一轮是否保留世界、人物、历史或关系。',
    ],
  },
] as const);

export type RelationshipMutationEvidenceClass = 'PRODUCTION_PATH' | 'LOW_LEVEL_STORE_API' | 'NO_PRODUCTION_CALLER_FOUND';

export interface RelationshipMutationEvidenceRow {
  id: string;
  evidenceClass: RelationshipMutationEvidenceClass;
  sourcePath: string;
  symbol: string;
  commandType: string | null;
  origin: string | null;
  transactionBoundary: string;
  writes: readonly string[];
  readbackAndJournalLimits: readonly string[];
}

/**
 * Mutation inventory is intentionally descriptive. A listed writer is not
 * automatically a second authority: it may be nested under a parent command or
 * be a projection/legacy hydration boundary.
 */
export const RELATIONSHIP_MUTATION_EVIDENCE: readonly RelationshipMutationEvidenceRow[] = deepFreeze([
  {
    id: 'pair-sync', evidenceClass: 'PRODUCTION_PATH',
    sourcePath: 'services/authoritativeRelationshipService.ts', symbol: 'syncRelationshipPair',
    commandType: 'relationship.set', origin: 'relationship:sync-pair',
    transactionBoundary: 'executeAuthoritativeMutation; standalone call opens a TurnTransaction, nested call joins the existing parent transaction. Character-side pair-a/pair-b writes carry their own update origins.',
    writes: [
      'Replaces all Character.relationships rows for the pair on both characters with the submitted normalized type list.',
      'Raises each side affinity to at least the category bonus; it does not lower an existing larger value.',
      'Calls RelationStore.setTags (pair tag set replacement), then sets each available directed affinity value.',
      'normalizedTypes trims strings, drops blanks, exact-deduplicates and caps the submitted list at 32.',
    ],
    readbackAndJournalLimits: [
      'The command parameters contain the submitted tag list and character IDs/names, not before/after per-tag instances.',
      'Same-type re-entry is idempotent at the active label-set level; no per-type episode ID, validity interval or tombstone is produced.',
    ],
  },
  {
    id: 'pair-remove', evidenceClass: 'PRODUCTION_PATH',
    sourcePath: 'services/authoritativeRelationshipService.ts', symbol: 'removeAffinityPair',
    commandType: 'relationship.remove', origin: 'relationship:remove-pair',
    transactionBoundary: 'executeAuthoritativeMutation; nested calls join the outer purge/policy/action transaction when one is active.',
    writes: [
      'Removes both directed Character.affinities rows; optionally removes both Character.relationships sides.',
      'Removes the whole RelationEdge pair from useRelationStore.',
    ],
    readbackAndJournalLimits: [
      'A whole-pair delete is not a per-tag ended event; no edge tombstone remains in RelationStore.',
      'clearRelationships=false intentionally may leave Character.relationships rows while the pair edge is removed.',
    ],
  },
  {
    id: 'mark-met', evidenceClass: 'PRODUCTION_PATH',
    sourcePath: 'services/authoritativeRelationshipService.ts', symbol: 'markCharactersAsMet',
    commandType: 'relationship.set', origin: 'relationship:characters-met',
    transactionBoundary: 'executeAuthoritativeMutation; one command handles all eligible unordered pairs.',
    writes: [
      'Creates missing zero-valued affinity rows in both Character records, but does not overwrite existing rows.',
      'Upserts RelationEdge with met=true and source label meet; it does not create a relationship type tag.',
    ],
    readbackAndJournalLimits: [
      'The event summary identifies pairs but does not carry full per-row before/after payloads.',
      'Zero-valued affinity-row presence is intentionally distinct from absence of an affinity row.',
    ],
  },
  {
    id: 'character-projection-reconcile', evidenceClass: 'PRODUCTION_PATH',
    sourcePath: 'services/authoritativeRelationshipService.ts', symbol: 'synchronizeRelationEdgesFromCharacters',
    commandType: 'relationship.set', origin: 'relationship:reconcile-character-projections',
    transactionBoundary: 'executeAuthoritativeMutation; current production caller is world.initialize only, after an explicit RelationStore reset. Runtime Story/Interaction/Cruise, passive drift, rename and purge do not invoke the full rebuild.',
    writes: [
      'Builds pair projections from initial Character.affinities and Character.relationships after world.initialize reset; relationship labels are trimmed and exact-deduplicated across both sides.',
      'Newly bootstrapped pairs are marked met=true when a valid affinity/relationship row creates the pair projection.',
      'Prunes unexpected orphan edges in the freshly reset Store, then upserts initial tags/met and directed affinity values; this is not a runtime affinity-change path.',
    ],
    readbackAndJournalLimits: [
      'Pruning removes unexpected orphan edges without a per-edge deletion tombstone; the current caller resets the Store before this bootstrap.',
      'The projection is an initial current-state bootstrap, not a historical event reconstruction; duplicate row counts and source-side asymmetry are not preserved in Edge.tags.',
    ],
  },
  {
    id: 'runtime-affinity-delta-projection', evidenceClass: 'PRODUCTION_PATH',
    sourcePath: 'services/authoritativeRelationshipService.ts', symbol: 'synchronizeChangedAffinityEdgesFromCharacters',
    commandType: 'relationship.set', origin: 'relationship:project-changed-affinity-directions',
    transactionBoundary: 'executeAuthoritativeMutation; caller supplies the pre-engine Character snapshot, the service captures current state and rechecks the exact delta inside the mutation before writing.',
    writes: [
      'For an existing Edge, writes only changed directed numeric values through setAffinityProjection; tags, met, sources and unchanged direction are retained.',
      'For a missing Edge only, bootstraps once from the current Character pair projection, then writes the available directed values.',
      'An absent Character affinity row is not interpreted as a deletion instruction; explicit removals continue through their existing policy/pair command.',
    ],
    readbackAndJournalLimits: [
      'The command summary records the changed pair set, not a complete before/after Edge payload per direction.',
      'The projection does not resolve pre-existing Character/Edge conflicts; it limits writes to values changed by this caller.',
    ],
  },
  {
    id: 'character-generic-ingress', evidenceClass: 'PRODUCTION_PATH',
    sourcePath: 'stores/useCharacterStore.ts', symbol: '_internal_setProtagonist / _internal_addOrUpdateCharacter / _internal_updateCharacter',
    commandType: 'character.create / character.update', origin: 'caller-specific origins',
    transactionBoundary: 'Requires authoritative write context; caller owns the parent command/transaction. Relationship projection writes are checked by existing policy guards when the supplied payload changes affinities/relationships.',
    writes: [
      'Full Character payload creation/upsert can carry affinities and relationships; the input normalizer normalizes affinity rows but does not make these fields a single-source relation object.',
      'Partial updates can write affinity/relationship rows through the Character store after policy validation.',
    ],
    readbackAndJournalLimits: [
      'Command parameters record field names/origin metadata rather than every submitted relationship row.',
      'A generic Character payload update must not be misclassified as a typed relation lifecycle event.',
    ],
  },
  {
    id: 'item-gift-goodwill', evidenceClass: 'PRODUCTION_PATH',
    sourcePath: 'services/itemTransactionService.ts', symbol: 'gift recipient goodwill settlement',
    commandType: 'item.transaction', origin: 'item-gift:recipient-goodwill',
    transactionBoundary: 'Nested in the item transaction command after gift eligibility and state are revalidated; Character update and RelationStore.setAffinity are part of the same authoritative mutation path.',
    writes: [
      'Changes recipient→sender directed affinity only and updates the recipient Character.affinities row.',
      'Does not create a relation type tag and does not itself establish met; gift preconditions already require met and both affinity-row links.',
    ],
    readbackAndJournalLimits: [
      'Goodwill is an affinity side effect, not a relationship.set event or TypedRelation instance.',
    ],
  },
  {
    id: 'interaction-affinity', evidenceClass: 'PRODUCTION_PATH',
    sourcePath: 'services/interactionEngine.ts / services/actionHandler.ts', symbol: 'updateAffinitiesFromStory',
    commandType: 'character.update', origin: 'interaction/story affinity projection origin',
    transactionBoundary: 'Runs through actionHandler post-commit internal projection; Character writes pass through _internal_updateCharacter. actionHandler then projects only changed directed affinity values through synchronizeChangedAffinityEdgesFromCharacters.',
    writes: [
      'Changes directed Character.affinities according to the existing Story/Interaction mode formula.',
      'The protected interaction engine does not create TypedRelation rows; changed numeric directions are projected without replacing existing Edge tags/met/sources.',
    ],
    readbackAndJournalLimits: [
      'This path must retain the existing mode-specific delta formulas; this audit does not alter or unify them.',
    ],
  },
  {
    id: 'passive-affinity-drift', evidenceClass: 'PRODUCTION_PATH',
    sourcePath: 'services/interactionEngine.ts / services/actionHandler.ts', symbol: 'applyPassiveAffinityDrift',
    commandType: 'character.update', origin: 'world:passive-affinity-drift',
    transactionBoundary: 'Called by actionHandler world-time advancement under authoritative world progression; updated Character affinities are followed by the changed-direction affinity projection command.',
    writes: [
      'Updates selected Character.affinities rows for eligible living female characters according to the existing passive drift rule.',
      'Does not create or end relationship type labels; existing Edge tags/met/sources are not rewritten by the affinity-only projection.',
    ],
    readbackAndJournalLimits: [
      'This row is not permission to adjust drift formulas, eligibility, or timing.',
    ],
  },
  {
    id: 'protagonist-exclusive-clear', evidenceClass: 'PRODUCTION_PATH',
    sourcePath: 'services/characterPolicyService.ts', symbol: 'setCharacterProtagonistExclusive',
    commandType: 'character.update', origin: 'character-policy:protagonist-exclusive',
    transactionBoundary: 'One outer executeAuthoritativeMutation; per-character updates and low-level RelationStore.removeEdge calls are nested inside the same write context.',
    writes: [
      'When enabling the existing female-NPC protagonist-exclusive policy, clears her links to other male NPCs in both Character arrays and removes those pair edges.',
      'The operation is a deliberate policy side effect; it is not a generic relationship deletion rule.',
    ],
    readbackAndJournalLimits: [
      'The journal records the parent policy command and bounded summaries, not an independent tombstone for every removed edge.',
    ],
  },
  {
    id: 'character-rename', evidenceClass: 'PRODUCTION_PATH',
    sourcePath: 'services/actionHandler.ts / domain/relationshipProjection.ts', symbol: 'renameCharacter / renameRelationEdgeEndpoints',
    commandType: 'character.rename', origin: 'character rename command; nested projection origins',
    transactionBoundary: 'Parent rename transaction rewrites dependent Character name references, rekeys RelationEdges, preserves directed values by endpoint order, and updates protagonist pointer by stable CharacterId; it does not run a full Character-to-Edge reconciliation.',
    writes: [
      'Changes display-name references while retaining the CharacterId.',
      'Rekeys pair edges using current display names and swaps aToB/bToA when the sorted endpoint order reverses.',
    ],
    readbackAndJournalLimits: [
      'The persisted RelationEdge key remains display-name based; this is not a stable RelationId migration.',
      'The rename command summary does not serialize a complete per-edge before/after proof bundle.',
    ],
  },
  {
    id: 'character-purge', evidenceClass: 'PRODUCTION_PATH',
    sourcePath: 'services/characterLifecycle.ts', symbol: 'purgeCharacterCompletely',
    commandType: 'character.purge', origin: 'character-lifecycle:purge-completely',
    transactionBoundary: 'One outer executeAuthoritativeMutation snapshot; survivor Character-side relation pairs are removed through nested removeAffinityPair calls, Character is removed, then a relationship.remove command prunes only Edges whose endpoints no longer exist; surviving active pairs are not rebuilt.',
    writes: [
      'Removes all surviving Character affinity/relationship references to the purged identity and removes pair edges.',
      'Scrubs world/faction/interactions/journal references and permanently removes the NPC identity under the current purge policy.',
    ],
    readbackAndJournalLimits: [
      'No durable RelationEdge tombstone or per-tag end record is produced by the current Store shape.',
    ],
  },
  {
    id: 'world-initialize', evidenceClass: 'PRODUCTION_PATH',
    sourcePath: 'services/actionHandler.ts', symbol: 'startGame',
    commandType: 'world.initialize', origin: 'world initialization origin',
    transactionBoundary: 'One world.initialize authoritative transaction; clears current Characters and RelationStore, prepares world state, creates the protagonist/NPCs and applies the initial relationship projection before final postcondition checks.',
    writes: [
      'Resets the current pair graph as part of starting the canonical world.',
      'Creates initial Character relationship/affinity payloads from template and opening scene paths, then reconciles current pairs.',
    ],
    readbackAndJournalLimits: [
      'No explicit WorldId or ResetEpoch is assigned by the current flow.',
      'The committed command is not a per-relation migration history.',
    ],
  },
  {
    id: 'world-reset', evidenceClass: 'PRODUCTION_PATH',
    sourcePath: 'services/actionHandler.ts / stores/useWorldStore.ts', symbol: 'restartGame / useWorldStore.reset',
    commandType: 'world.reset', origin: 'game-restart:reset-canonical-world / world-store:reset',
    transactionBoundary: 'restartGame owns the outer world.reset transaction; character clear, relation reset, world reset, clock reset and other Store resets execute inside it.',
    writes: [
      'Clears all Character/ECS records and the RelationStore edges map; resets the world Store and game clock.',
      'Keeps explicitly retained user settings/media outside the world reset as coded.',
    ],
    readbackAndJournalLimits: [
      'No explicit ResetEpoch/WorldId transition is written.',
      'Clearing the complete edges map does not generate one tombstone per former pair/tag.',
    ],
  },
  {
    id: 'relation-low-level-api', evidenceClass: 'LOW_LEVEL_STORE_API',
    sourcePath: 'stores/useRelationStore.ts', symbol: 'upsertEdge / setTags / setAffinity / removeEdge / reset',
    commandType: null, origin: null,
    transactionBoundary: 'Store functions themselves do not open a GameCommand/TurnTransaction; production callers must supply the enclosing authoritative write context where required.',
    writes: [
      'upsertEdge/setTags store a deduplicated pair-level tag array; setTags replaces the current tag array and marks met=true.',
      'setAffinity updates one directed pair value and marks met=true.',
      'removeEdge deletes the whole pair key; reset replaces the entire map with an empty object.',
    ],
    readbackAndJournalLimits: [
      'No per-tag object identity, relation version, validity time or tombstone exists in RelationEdge.',
      'The low-level API is not a substitute for an application command/transaction.',
    ],
  },
  {
    id: 'legacy-migrate-from-characters', evidenceClass: 'NO_PRODUCTION_CALLER_FOUND',
    sourcePath: 'stores/useRelationStore.ts', symbol: 'migrateFromCharacters',
    commandType: null, origin: null,
    transactionBoundary: 'Store migration helper is declared but no production caller was found by source search in this baseline.',
    writes: [
      'If called, rebuilds an in-memory edges map from Character.affinities/relationships using display-name pair keys and mutates the supplied legacy projection into pair-level fields.',
    ],
    readbackAndJournalLimits: [
      'Do not delete, reconnect or treat this method as an active migration route without new caller evidence.',
    ],
  },
  {
    id: 'legacy-relationship-sync-module', evidenceClass: 'NO_PRODUCTION_CALLER_FOUND',
    sourcePath: 'services/relationshipSync.ts', symbol: 'legacy syncProtagonistRelations / removeAffinityPair / getRelationTypes',
    commandType: null, origin: null,
    transactionBoundary: 'Legacy helper directly writes Stores and does not use the current authoritativeRelationshipService transaction pattern; no production import/caller was found in this baseline.',
    writes: [
      'Contains direct legacy writes to Character relation arrays and RelationStore tags/affinity/edge data.',
    ],
    readbackAndJournalLimits: [
      'Keep dormant and disconnected; do not reconnect it as part of the current architecture audit.',
    ],
  },
] as const);

export interface RelationshipReaderEvidenceRow {
  id: string;
  sourcePath: string;
  symbol: string;
  reads: readonly string[];
  semantics: string;
}

export const RELATIONSHIP_READER_EVIDENCE: readonly RelationshipReaderEvidenceRow[] = deepFreeze([
  {
    id: 'character-row-type-reader', sourcePath: 'services/authoritativeRelationshipService.ts', symbol: 'getRelationTypes',
    reads: ['Character.relationships'],
    semantics: '按 fromName 读取单侧 Character.relationships，并返回与 toName 匹配的非空 type；不会从 RelationEdge.tags 回补。',
  },
  {
    id: 'marriage-policy-reader', sourcePath: 'domain/relationshipBonusRules.ts / services/authoritativeRelationshipService.ts', symbol: 'getMarriageExclusivityError / isMarriageRelationshipType',
    reads: ['Character.relationships on both characters', 'RelationEdge.tags across current edges'],
    semantics: '当前婚姻排他性判断结合角色侧标签和 Edge 标签；保留既有男性多妻、女性限一夫与主角专属策略。',
  },
  {
    id: 'initial-affinity-bonus-reader', sourcePath: 'domain/relationshipBonusRules.ts / stores/useRelationStore.ts', symbol: 'getInitialAffinityBonusFromRelationTypes',
    reads: ['RelationEdge.tags', 'submitted relationship type strings'],
    semantics: '自由字符串谓词匹配类别并按既有优先级返回初始好感 bonus；不是关系类型枚举验证器。',
  },
  {
    id: 'ability-teaching-reader', sourcePath: 'services/abilityService.ts', symbol: 'teaching eligibility checks',
    reads: ['RelationEdge.tags', 'teacher→recipient directed affinity'],
    semantics: '现有配偶/伴侣标签条件与方向好感阈值共同参与技能传授资格；不改变关系类型语义。',
  },
  {
    id: 'quick-gift-reader', sourcePath: 'services/itemTransactionService.ts / components/InventoryScreen.tsx', symbol: 'gift preflight / commit recheck',
    reads: ['RelationEdge.met', 'sender Character.affinities row presence', 'recipient Character.affinities row presence'],
    semantics: '赠礼准入要求 met=true 且双方 affinity link 行存在；不能以好感数值为 0 推导缺失链接。',
  },
  {
    id: 'interaction-affinity-reader', sourcePath: 'services/interactionEngine.ts', symbol: 'updateAffinitiesFromStory / applyPassiveAffinityDrift',
    reads: ['Character.affinities'],
    semantics: 'Story / Interaction / Cruise 共用关系对数据，但保留各自已有 delta/结算路径；本模块不改动这些规则。',
  },
  {
    id: 'character-ui-reader', sourcePath: 'components/CharacterScreen.tsx', symbol: 'relationship editor / relationship list',
    reads: ['Character.relationships'],
    semantics: 'UI 按 Character.relationships 展示和编辑标签；允许 type 为空的草稿行，编辑时会通过 syncRelationshipPair 重新提交整组类型。',
  },
  {
    id: 'social-graph-reader', sourcePath: 'components/SocialGraphScreen.tsx', symbol: 'pair graph projection',
    reads: ['RelationEdge listFor / edge tags / directed affinity / met'],
    semantics: '社交图读取 pair-level edge 与方向好感；不为每个 tag 建立独立关系实例。',
  },
] as const);

export type RelationshipLabelSetStatus =
  | 'CONSISTENT_ACTIVE_LABEL_SET'
  | 'CONSISTENT_WITH_DRAFT_ROWS'
  | 'CHARACTER_SIDE_ASYMMETRY'
  | 'EDGE_PROJECTION_MISMATCH'
  | 'MULTIPLE_CONFLICTS'
  | 'INVALID_SOURCE_PAYLOAD'
  | 'UNKNOWN';

export interface RelationshipLabelSetSnapshot {
  leftRows?: readonly { type?: unknown }[];
  rightRows?: readonly { type?: unknown }[];
  edgeTags?: readonly unknown[];
}

export interface RelationshipLabelSetAssessment {
  status: RelationshipLabelSetStatus;
  leftActiveTypes: string[];
  rightActiveTypes: string[];
  projectedActiveTypes: string[];
  edgeActiveTypes: string[];
  leftDuplicateCount: number;
  rightDuplicateCount: number;
  blankDraftRowCount: number;
  edgeDuplicateCount: number;
  invalidCharacterTypeRowCount: number;
  invalidEdgeTagCount: number;
  canInferTypedRelationInstanceCount: false;
  canInferPerTagLifecycle: false;
  limitations: string[];
}

function activeCharacterTypes(rows: readonly { type?: unknown }[]): { values: string[]; duplicates: number; blanks: number; invalid: number } {
  const values: string[] = [];
  let duplicates = 0;
  let blanks = 0;
  let invalid = 0;
  for (const row of rows) {
    if (typeof row?.type !== 'string') { invalid += 1; continue; }
    const value = row.type.trim();
    if (!value) { blanks += 1; continue; }
    if (values.includes(value)) duplicates += 1;
    else values.push(value);
  }
  return { values, duplicates, blanks, invalid };
}

function edgeTagSet(tags: readonly unknown[]): { values: string[]; duplicates: number; invalid: number } {
  const values: string[] = [];
  let duplicates = 0;
  let invalid = 0;
  for (const item of tags) {
    // Mirrors Array.filter(Boolean) + Set for string values; non-string truthy
    // legacy payloads are surfaced as invalid instead of silently discarded.
    if (!item) continue;
    if (typeof item !== 'string') { invalid += 1; continue; }
    if (values.includes(item)) duplicates += 1;
    else values.push(item);
  }
  return { values, duplicates, invalid };
}

function sameStringSet(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every(value => right.includes(value));
}

/**
 * Compare a synthetic snapshot of the current three label representations.
 * The function is an audit aid only; it does not choose a winner or repair rows.
 */
export function assessRelationshipLabelSet(snapshot: RelationshipLabelSetSnapshot): RelationshipLabelSetAssessment {
  if (!Array.isArray(snapshot.leftRows) || !Array.isArray(snapshot.rightRows) || !Array.isArray(snapshot.edgeTags)) {
    return {
      status: 'UNKNOWN', leftActiveTypes: [], rightActiveTypes: [], projectedActiveTypes: [], edgeActiveTypes: [],
      leftDuplicateCount: 0, rightDuplicateCount: 0, blankDraftRowCount: 0, edgeDuplicateCount: 0,
      invalidCharacterTypeRowCount: 0, invalidEdgeTagCount: 0,
      canInferTypedRelationInstanceCount: false, canInferPerTagLifecycle: false,
      limitations: ['缺少任一侧 Character.relationships 或 RelationEdge.tags 快照；不得补全或判定权威来源。'],
    };
  }
  const left = activeCharacterTypes(snapshot.leftRows);
  const right = activeCharacterTypes(snapshot.rightRows);
  const edge = edgeTagSet(snapshot.edgeTags);
  const projected = [...left.values, ...right.values.filter(value => !left.values.includes(value))];
  const asymmetric = !sameStringSet(left.values, right.values);
  const edgeMismatch = !sameStringSet(projected, edge.values);
  const invalidCharacterTypeRowCount = left.invalid + right.invalid;
  const invalidEdgeTagCount = edge.invalid;
  const status: RelationshipLabelSetStatus = invalidCharacterTypeRowCount + invalidEdgeTagCount > 0
    ? 'INVALID_SOURCE_PAYLOAD'
    : asymmetric && edgeMismatch ? 'MULTIPLE_CONFLICTS'
      : asymmetric ? 'CHARACTER_SIDE_ASYMMETRY'
        : edgeMismatch ? 'EDGE_PROJECTION_MISMATCH'
          : left.blanks + right.blanks > 0 ? 'CONSISTENT_WITH_DRAFT_ROWS'
            : 'CONSISTENT_ACTIVE_LABEL_SET';
  return {
    status,
    leftActiveTypes: [...left.values],
    rightActiveTypes: [...right.values],
    projectedActiveTypes: projected,
    edgeActiveTypes: [...edge.values],
    leftDuplicateCount: left.duplicates,
    rightDuplicateCount: right.duplicates,
    blankDraftRowCount: left.blanks + right.blanks,
    edgeDuplicateCount: edge.duplicates,
    invalidCharacterTypeRowCount,
    invalidEdgeTagCount,
    canInferTypedRelationInstanceCount: false,
    canInferPerTagLifecycle: false,
    limitations: [
      '本比较只观察当前 active label set，不推导 tag 对应独立 RelationId。',
      '相同 rawType 重复提交/移除后重新提交没有 per-tag episode、validFrom、validTo 或 tombstone 证据。',
      'Character 空白 type 行是可编辑草稿；非字符串 type 与非字符串 truthy Edge tag 属于无效来源载荷，不能伪装成空白草稿。',
      'sources[] 是旧 pair-level 注记，不能补造每标签 sourceEventId/provenance。',
      '冲突仅报告差异，不使用 last-row-wins、多数票或投影覆盖作为裁决。',
    ],
  };
}

export type RelationshipMetEvidenceStatus =
  | 'UNKNOWN'
  | 'EDGE_FALSE_WITH_CHARACTER_ROWS'
  | 'EDGE_TRUE_WITHOUT_CHARACTER_ROWS'
  | 'EDGE_MISSING_WITH_CHARACTER_ROWS'
  | 'EDGE_MISSING_WITHOUT_CHARACTER_ROWS'
  | 'EDGE_TRUE_WITH_CHARACTER_ROWS'
  | 'EDGE_FALSE_WITHOUT_CHARACTER_ROWS';

export interface RelationshipMetEvidenceSnapshot {
  edgeMet?: unknown;
  leftAffinityRowPresent?: boolean;
  rightAffinityRowPresent?: boolean;
  leftRelationshipRowPresent?: boolean;
  rightRelationshipRowPresent?: boolean;
  anyProjectableCharacterRowPresent?: boolean;
}

export interface RelationshipMetEvidenceAssessment {
  status: RelationshipMetEvidenceStatus;
  edgeMet: boolean | null;
  anyCharacterRowsPresent: boolean | null;
  bothAffinityRowsPresent: boolean | null;
  projectionWouldCreateMetTrue: boolean | null;
  metCanBeInferredFromAffinityValue: false;
  limitations: string[];
}

/**
 * Keep persisted Edge.met and Character-side row presence as separate facts.
 * The initial world.initialize bootstrap can create met=true from valid Character rows.
 * Runtime affinity-delta projection preserves met on existing Edges. This audit
 * never performs promotion or infers historical first-meeting truth.
 */
export function assessRelationshipMetEvidence(snapshot: RelationshipMetEvidenceSnapshot): RelationshipMetEvidenceAssessment {
  const fieldsKnown = typeof snapshot.edgeMet === 'boolean'
    && typeof snapshot.leftAffinityRowPresent === 'boolean'
    && typeof snapshot.rightAffinityRowPresent === 'boolean'
    && typeof snapshot.leftRelationshipRowPresent === 'boolean'
    && typeof snapshot.rightRelationshipRowPresent === 'boolean';
  if (!fieldsKnown) {
    return {
      status: 'UNKNOWN', edgeMet: typeof snapshot.edgeMet === 'boolean' ? snapshot.edgeMet : null,
      anyCharacterRowsPresent: null, bothAffinityRowsPresent: null, projectionWouldCreateMetTrue: null,
      metCanBeInferredFromAffinityValue: false,
      limitations: ['缺少 Edge.met 或任一侧 Character affinity/relationship 行存在性快照；不得补全。'],
    };
  }
  const anyRows = Boolean(snapshot.leftAffinityRowPresent || snapshot.rightAffinityRowPresent
    || snapshot.leftRelationshipRowPresent || snapshot.rightRelationshipRowPresent);
  const bothAffinities = Boolean(snapshot.leftAffinityRowPresent && snapshot.rightAffinityRowPresent);
  const edgeMet = snapshot.edgeMet as boolean;
  const status: RelationshipMetEvidenceStatus = !edgeMet && anyRows
    ? 'EDGE_FALSE_WITH_CHARACTER_ROWS'
    : edgeMet && !anyRows ? 'EDGE_TRUE_WITHOUT_CHARACTER_ROWS'
      : edgeMet ? 'EDGE_TRUE_WITH_CHARACTER_ROWS'
        : 'EDGE_FALSE_WITHOUT_CHARACTER_ROWS';
  return {
    status,
    edgeMet,
    anyCharacterRowsPresent: anyRows,
    bothAffinityRowsPresent: bothAffinities,
    projectionWouldCreateMetTrue: typeof snapshot.anyProjectableCharacterRowPresent === 'boolean'
      ? snapshot.anyProjectableCharacterRowPresent : null,
    metCanBeInferredFromAffinityValue: false,
    limitations: [
      '当前 buildRelationshipPairProjections 对任一有效且目标角色存在的 Character affinity 或非空 relationship 行创建的 pair 标记 met=true；仅有 raw row-presence 不足以证明该行有效。',
      '当前审计的生产 TS/TSX 写入路径未发现 met:false 写入；这不排除旧档/外部导入/直接持久化载荷含 false。',
      '新 Edge 的 upsert 默认 met=true；setTags、显式 setAffinity 和 markCharactersAsMet 保持各自原有 met=true 语义。setAffinityProjection 对已有 Edge 保留当前 met，不会升级旧 met=false。',
      '完整 Character projection 仅在 world.initialize 且 RelationStore 已 reset 后用于初始 bootstrap；运行时 affinity delta 不全量重建 tags/met。',
      'quick gift 还要求 Edge.met=true 与双方 affinity 行存在；好感数值为 0 不等于行缺失。',
    ],
  };
}

export const RELATIONSHIP_MET_EVIDENCE = deepFreeze({
  currentProductionFalseWritesFound: false,
  currentTrueWritePaths: [
    'stores/useRelationStore.ts:upsertEdge default for newly created edges',
    'stores/useRelationStore.ts:setTags',
    'stores/useRelationStore.ts:setAffinity',
    'services/authoritativeRelationshipService.ts:markCharactersAsMet',
    'services/authoritativeRelationshipService.ts:synchronizeRelationEdgesFromCharacters (world.initialize bootstrap after RelationStore reset)',
    'services/authoritativeRelationshipService.ts:synchronizeChangedAffinityEdgesFromCharacters (new Edge bootstrap only; existing met retained)',
  ],
  projectionRule: 'Initial world bootstrap creates met=true edges from valid Character rows; runtime changed-affinity projection preserves met for an existing edge and uses met=true only when an Edge is absent.',
  persistedLegacyFalseStillPossible: true,
  conflictCase: 'Persisted RelationEdge.met=false with Character rows remains a source conflict for read-only migration review; runtime affinity-only projection preserves the existing false flag and does not adjudicate historical acquaintance.',
  quickGiftRequires: ['RelationEdge.met === true', 'sender Character.affinities row exists', 'recipient Character.affinities row exists'],
  cannotInfer: [
    '不能由 affinityValue === 0 推导 affinity 行缺失。',
    '不能由 met === false 推导角色从未相识。',
    '不能由任一 Character 行存在推导其历史初遇时间或来源事件。',
  ],
} as const);

export interface RelationshipMutationCoverageReport {
  status: 'COVERED' | 'UNREGISTERED_ORIGINS';
  matchedEvidenceIds: string[];
  unregisteredOrigins: string[];
  unobservedEvidenceIds: string[];
}

/** Map observed command origins to a closed source-evidence catalog; never invent a match. */
export function auditRelationshipMutationOrigins(observedOrigins: readonly string[]): RelationshipMutationCoverageReport {
  const knownOrigins = new Map<string, string>([
    ['relationship:sync-pair', 'pair-sync'],
    ['relationship:remove-pair', 'pair-remove'],
    ['relationship:characters-met', 'mark-met'],
    ['relationship:reconcile-character-projections', 'character-projection-reconcile'],
    ['relationship:project-changed-affinity-directions', 'runtime-affinity-delta-projection'],
    ['item-gift:recipient-goodwill', 'item-gift-goodwill'],
    ['world:passive-affinity-drift', 'passive-affinity-drift'],
    ['character-policy:protagonist-exclusive', 'protagonist-exclusive-clear'],
    ['character-lifecycle:purge-completely', 'character-purge'],
    ['game-restart:reset-canonical-world', 'world-reset'],
  ]);
  const matched = new Set<string>();
  const unregistered = new Set<string>();
  for (const origin of observedOrigins) {
    const id = knownOrigins.get(origin);
    if (id) matched.add(id);
    else unregistered.add(origin);
  }
  return {
    status: unregistered.size ? 'UNREGISTERED_ORIGINS' : 'COVERED',
    matchedEvidenceIds: [...matched].sort(),
    unregisteredOrigins: [...unregistered].sort(),
    unobservedEvidenceIds: RELATIONSHIP_MUTATION_EVIDENCE
      .filter(row => row.evidenceClass === 'PRODUCTION_PATH' && !matched.has(row.id))
      .map(row => row.id).sort(),
  };
}

export const WORLD_NAMESPACE_CANDIDATE_REQUIREMENTS = deepFreeze([
  'WorldId 必须来自游戏世界根身份，而不是 Country/City/Faction ID、存档文件名或 worldVersion。',
  'ResetEpoch 必须在 world.reset/world.initialize 的真实提交边界中明确分配、持久化并可从旧档迁移/恢复；旧档缺失时保持 UNKNOWN。',
  'CharacterId 仍是角色身份根；关系端点以 CharacterId 引用，不能使用 display name。',
  'WorldId/ResetEpoch 只有在源码与 save contract 证明后，才能进入 PairAggregate/RelationId 命名空间。',
  'Protagonist new-round 必须拥有独立且有代码证据的生命周期入口；不得映射为 world.reset。',
  '任何候选身份迁移都必须能回滚、幂等并在 Readback 中复核；OUTCOME_UNKNOWN 不得盲目重试。',
] as const);
