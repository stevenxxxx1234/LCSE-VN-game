/**
 * V20.61.0 read-only source/authority matrix for the current relationship model.
 *
 * This is an evidence catalogue, not a RelationGraph runtime, Store adapter,
 * validator, migration, or write gateway. It intentionally describes the current
 * transitional model, including duplicated persisted projections, instead of
 * declaring the roadmap's desired single-source design already implemented.
 */

export type RelationshipAuthorityResolution =
  | 'CURRENT_EDGE_INDEX'
  | 'DUAL_PERSISTED_UNRESOLVED'
  | 'EDGE_FLAG_WITH_CHARACTER_COMPATIBILITY_SIGNAL'
  | 'EDGE_METADATA_NOT_EVENT_PROVENANCE'
  | 'SHARED_ACROSS_INTERACTION_MODES'
  | 'SEPARATE_DOMAIN'
  | 'NOT_MODELLED';

export type RelationshipEvidenceRole =
  | 'writer'
  | 'reader'
  | 'projection'
  | 'persistence'
  | 'migration'
  | 'transaction'
  | 'event'
  | 'cleanup'
  | 'historical-or-unused';

export interface RelationshipSourceEvidence {
  path: string;
  symbol: string;
  role: RelationshipEvidenceRole;
  detail: string;
}

export interface RelationshipAuthorityRow {
  id: string;
  fact: string;
  resolution: RelationshipAuthorityResolution;
  currentRepresentation: readonly string[];
  activeEvidence: readonly RelationshipSourceEvidence[];
  unresolved: readonly string[];
}

export interface RelationshipMutationPath {
  id: string;
  operation: string;
  commandTypes: readonly string[];
  transactionBoundary: string;
  storesTouched: readonly string[];
  domainEventCoverage: string;
  caveat: string;
}

export interface RelationshipAuthorityAudit {
  version: '20.61.0';
  kind: 'READ_ONLY_SOURCE_AUTHORITY_AUDIT';
  overallStatus: 'PARTIAL_DUAL_SOURCE_REMAINS';
  productionIntegration: 'NONE';
  rows: readonly RelationshipAuthorityRow[];
  mutationPaths: readonly RelationshipMutationPath[];
  globalLimitations: readonly string[];
}

function deepFreeze<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value as Record<string, unknown>)) deepFreeze(child);
  }
  return value;
}

const source = (
  path: string,
  symbol: string,
  role: RelationshipEvidenceRole,
  detail: string,
): RelationshipSourceEvidence => ({ path, symbol, role, detail });

const rows: RelationshipAuthorityRow[] = [
  {
    id: 'pair-endpoints-and-store-key',
    fact: '一对人物关系边的当前端点与索引键',
    resolution: 'CURRENT_EDGE_INDEX',
    currentRepresentation: [
      'useRelationStore.edges[sortedDisplayNameA + "::" + sortedDisplayNameB]',
      'RelationEdge.id',
      'RelationEdge.a / RelationEdge.b',
    ],
    activeEvidence: [
      source('stores/useRelationStore.ts', 'edgeId / getEdge / upsertEdge', 'writer', '以两个当前显示名称排序后连接 "::"，作为边对象的持久化 Map Key 与 id。'),
      source('domain/persistentGraphPreflight.ts', 'normalizeRelationEdges', 'migration', '校验 Map Key、id 与端点；旧端点逆序输入会规范化并交换对应方向值。'),
      source('domain/relationshipProjection.ts', 'renameRelationEdgeEndpoints', 'writer', '角色改名时以新显示名称重建键；若形成自我边或键冲突则拒绝。'),
      source('services/actionHandler.ts', 'confirmCharacterSheetSave', 'transaction', '角色重命名事务中重键关系边并重写角色侧引用；不触发全量关系对账。'),
    ],
    unresolved: [
      '端点仍是显示名称，不是 CharacterId；该键不是长期稳定的关系实体 ID。运行时 affinity delta 若在快照间检测到同名端点 CharacterId 改变且旧 Edge 仍存在，会拒绝写入。',
      '当前键格式不能无歧义表示含保留分隔符 "::" 的名称，存档预检会拒绝此类端点。',
      '尚无独立 relationId、别名/有效期或端点身份谱系。',
    ],
  },
  {
    id: 'directed-affinity-values',
    fact: '人物对之间的双向数值好感',
    resolution: 'DUAL_PERSISTED_UNRESOLVED',
    currentRepresentation: [
      'RelationEdge.aToB / RelationEdge.bToA',
      'Character.affinities[].targetName / affinityValue / state',
    ],
    activeEvidence: [
      source('stores/useRelationStore.ts', 'setAffinity / getDirectedAffinity', 'writer', '关系边按排序端点保存两个方向值；读取时依据实际 from/to 映射方向。'),
      source('services/interactionEngine.ts', 'updateAffinitiesFromStory', 'writer', 'Story/Erotic 互动公式只更新 Character.affinities；关系标签候选另走 syncRelationshipPair。'),
      source('services/interactionEngine.ts', 'applyPassiveAffinityDrift', 'writer', '被动漂移按 female CharacterId 聚合，并只更新已有 Character.affinities 记录。'),
      source('services/actionHandler.ts', 'projectCommittedNarrativeRelationships / advanceTimeAndWorldCore / Story Cruise', 'projection', '互动、巡航和被动漂移后触发 synchronizeChangedAffinityEdgesFromCharacters，只提交本次发生变化的方向值。'),
      source('services/itemTransactionService.ts', 'transferItem', 'writer', '快速赠礼在 item.transaction 中更新接收者方向的边好感，并同步接收者 Character.affinities。'),
      source('services/authoritativeRelationshipService.ts', 'syncRelationshipPair / synchronizeChangedAffinityEdgesFromCharacters', 'projection', '正式 pair writer 同步关系标签；运行时 affinity delta 只写已变化方向并保留既有 Edge tags/met/sources。'),
      source('services/abilityService.ts', 'getDirectedAffinity call sites', 'reader', '授业/能力服务从共享边读取 directed affinity。'),
      source('components/CharacterScreen.tsx', 'AffinitySection', 'reader', '存在边时优先读边；无边时回退到 Character.affinities。'),
      source('components/SocialGraphScreen.tsx', 'SocialGraphScreen', 'reader', '优先使用共享边的方向值；部分展示路径保留角色侧回退。'),
    ],
    unresolved: [
      'Character.affinities 和 RelationEdge 均持久化，且有主动写入者；目前不能证明所有关系变化都以同一单一事实源起始。',
      '互动和被动漂移的关系投影在已提交剧情之后执行独立隐藏事务；投影失败时保留已提交剧情，并回滚该投影事务。',
      '快速赠礼的关系变化属于 item.transaction 命令副作用，不单独生成 relationship.set 命令。',
      '关系边与角色侧数值的全面一致性仍依赖既有漂移审计和同步时机。',
    ],
  },
  {
    id: 'relationship-type-labels',
    fact: '亲属、夫妻、朋友、恋爱等关系标签',
    resolution: 'DUAL_PERSISTED_UNRESOLVED',
    currentRepresentation: [
      'RelationEdge.tags: string[]',
      'Character.relationships[].with / type',
    ],
    activeEvidence: [
      source('services/authoritativeRelationshipService.ts', 'syncRelationshipPair', 'writer', 'relationship.set 事务内更新双方 Character.relationships，并更新 RelationEdge.tags。'),
      source('services/authoritativeRelationshipService.ts', 'getRelationTypes', 'reader', '当前关系类型读取从 Character.relationships 取得。'),
      source('services/authoritativeRelationshipService.ts', 'synchronizeRelationEdgesFromCharacters', 'projection', '仅在 world.initialize 且 RelationStore 已 reset 后，从初始 Character 快照建立 Edge；不是运行时互动对账入口。'),
      source('components/CharacterScreen.tsx', 'AffinitySection / relationship editor', 'reader', '关系类型列表从当前角色 relationships 读取；编辑/删除最终委托 syncRelationshipPair。'),
      source('services/templateApplier.ts', 'applyTemplateToWorld / syncRelationshipPair call site', 'writer', '模板应用阶段通过正式关系服务将模板关系写入边和角色侧兼容字段。'),
      source('components/CharacterScreen.tsx', 'relationship editor add-row action', 'writer', '添加空白关系类型行时先直接更新单个角色侧 relationships；该空白行尚未成为已确认的共享边标签。'),
      source('domain/relationshipBonusRules.ts', 'getMarriageExclusivityError', 'reader', '婚姻唯一性同时检查角色侧 relationships 与 RelationEdge.tags。'),
    ],
    unresolved: [
      '关系类型当前是自由字符串，不是具有稳定 relationTypeId/version 的封闭类型目录。',
      'Character.relationships 与 RelationEdge.tags 都持久化，且业务规则仍读取两侧；完全单一权威尚未成立。',
      '空白 UI 编辑行可短暂只存在于角色侧，尚不能视为已确认关系事实。',
    ],
  },
  {
    id: 'acquaintance-met-state',
    fact: '双方是否已相识/是否存在有效关系边',
    resolution: 'EDGE_FLAG_WITH_CHARACTER_COMPATIBILITY_SIGNAL',
    currentRepresentation: [
      'RelationEdge.met',
      'Character.affinities 中是否存在指向对方的记录（兼容存在性信号）',
    ],
    activeEvidence: [
      source('stores/useRelationStore.ts', 'upsertEdge / setTags / setAffinity / setAffinityProjection', 'writer', '新边、显式标签/好感动作仍可建立 met=true；setAffinityProjection 对已有 Edge 只改数值方向并保留原 met。'),
      source('services/authoritativeRelationshipService.ts', 'markCharactersAsMet', 'writer', '以 relationship.set 命令为双方补零值好感记录，并创建 met=true 的共享边。'),
      source('components/CharacterScreen.tsx', 'isMeaningfulAffinity', 'reader', '角色侧存在 affinity 记录被注释为曾见面/有关系；陌生人不应出现在数组中。'),
      source('services/itemTransactionService.ts', 'canQuickGiftBetween call sites', 'reader', '快速赠礼要求边 met 且双方有相互 affinity link。'),
    ],
    unresolved: [
      'met 是边上的单一布尔标志，但角色侧 affinity 记录存在性仍参与多个玩法准入。',
      'met 没有独立的相识时间、来源事件或有效期字段。',
    ],
  },
  {
    id: 'edge-sources-metadata',
    fact: '边的来源说明',
    resolution: 'EDGE_METADATA_NOT_EVENT_PROVENANCE',
    currentRepresentation: ['RelationEdge.sources: string[]'],
    activeEvidence: [
      source('stores/useRelationStore.ts', 'upsertEdge / setTags', 'writer', '写入并合并 manual、tags、meet、character-projection 等来源短标签。'),
      source('services/authoritativeRelationshipService.ts', 'syncRelationshipPair / markCharactersAsMet / synchronizeRelationEdgesFromCharacters / synchronizeChangedAffinityEdgesFromCharacters', 'writer', '正式关系写入记录对应来源；runtime delta 只在新 Edge bootstrap 时添加 affinity-projection，已有 Edge 不改 sources。'),
      source('domain/domainEvent.ts', 'DomainEvent', 'event', '真正的命令事件另有 eventId、commandId、transactionId、origin 与状态字段。'),
    ],
    unresolved: [
      'sources 不是 sourceEventId、causationId、provenance graph，也不能单独证明某条关系变化何时提交。',
      '边上没有 validFrom/validTo、ruleVersion 或独立撤销/过期状态。',
    ],
  },
  {
    id: 'story-erotic-shared-affinity',
    fact: '剧情互动和情爱互动是否共用关系数值',
    resolution: 'SHARED_ACROSS_INTERACTION_MODES',
    currentRepresentation: [
      '单一 Character.affinities 数值记录',
      '单一 RelationEdge.aToB / bToA 数值记录',
      'interaction mode 只影响本次 proposed delta 的计算倍率/准入范围',
    ],
    activeEvidence: [
      source('domain/affinityRules.ts', 'AutonomousAffinityRecord / calculateModeAffinityDelta / normalizeAffinityRecords', 'writer', '规范化记录只按 targetName 保留单一数值，不保留 normal/erotic 双轨。'),
      source('services/interactionEngine.ts', 'updateAffinitiesFromStory', 'writer', 'Story/Erotic 使用同一记录；本次 delta 根据有效模式和角色身份计算。'),
      source('tests/v236-single-relationship.test.mjs', 'shared relation regression', 'historical-or-unused', '已有回归保护单条关系与模式分流增量语义。'),
      source('P1_D_SINGLE_RELATIONSHIP_AUDIT_V20.36.0.md', 'V20.36 correction record', 'historical-or-unused', '历史审计记录说明旧 track 双轨已经移除；本轮以当前源码和 V236 测试为准。'),
    ],
    unresolved: [
      '旧版 P1_B V20.34 文档仍描述旧 normal-track-only 规则，已被 V20.36 单关系修正及当前源码取代，不可用作当前实现依据。',
    ],
  },
  {
    id: 'faction-membership-and-control',
    fact: '势力成员、领导/职位、所有权、控制权和影响力',
    resolution: 'SEPARATE_DOMAIN',
    currentRepresentation: [
      'Country → City → Faction 的世界图谱字段',
      'Faction.memberCharacterIds / roleAssignments / ownerCharacterId / controllerCharacterId 等',
    ],
    activeEvidence: [
      source('domain/identityDriftAudit.ts', 'Faction identity/reference audit', 'reader', '现有审计分别核对成员、职位、所有者与掌控人引用。'),
      source('services/factionIdentityService.ts', 'saveFactionOrganization / assignExistingCharacterRole / removeFactionRoleAssignment', 'writer', '通过组织事务写入势力所有者、掌控人、成员和职位分配。'),
      source('services/factionAcademyService.ts', 'applyToFaction', 'writer', '准入流程更新 memberCharacterIds，并执行成员资格检查。'),
      source('services/professionalService.ts', 'hireCharacterToFaction / terminateProfessionContract', 'writer', '雇佣合同创建/终止时更新势力成员兼容列表。'),
      source('services/characterLifecycle.ts', 'scrubFactionMembers', 'cleanup', '角色永久 purge 会清理势力成员与兼容引用。'),
    ],
    unresolved: [
      '不得把 MEMBERSHIP、LEADERSHIP、OWNERSHIP、CONTROL、INFLUENCE 转换成人物间好感/社交关系标签。',
    ],
  },
  {
    id: 'relationship-temporal-lifecycle',
    fact: '关系生效时间、终止时间、关系历史和独立变更事实',
    resolution: 'NOT_MODELLED',
    currentRepresentation: [
      '当前 RelationEdge 被删除或更新；DomainEventJournal 另行保存命令提交记录',
    ],
    activeEvidence: [
      source('services/authoritativeRelationshipService.ts', 'removeAffinityPair / pruneOrphanedRelationEdgesAfterCharacterRemoval', 'cleanup', 'pair remove 清理显式端点关系；永久 purge 之后的 orphan-prune 仅删除端点已不存在的 Edge，不改写其他活跃 pair。'),
      source('services/turnTransaction.ts', 'captureSnapshot / applySnapshot', 'transaction', '回合快照同时捕获/恢复 Character ECS 数据与 RelationEdge；事务事件标记 committed 或 rolled_back。'),
      source('services/domainEventJournal.ts', 'recordCommit', 'event', 'GameCommand 提交被记录为通用 DomainEvent；事件参数摘要受长度、深度和字节预算限制。'),
      source('domain/domainEvent.ts', 'DomainEvent', 'event', '事件具有 commandType/eventId/transactionId/status，但不是每条关系边的专用 RelationshipChanged 结构。'),
    ],
    unresolved: [
      'RelationEdge 本身没有 validFrom/validTo 或生命周期状态机。',
      '关系删除通常移除当前边，不保留边级 tombstone。',
      'DomainEvent 记录命令元数据和有界参数摘要，不保证包含每个关系字段的完整 before/after 值。',
    ],
  },
];

const mutationPaths: RelationshipMutationPath[] = [
  {
    id: 'formal-pair-set', operation: '显式创建/更新关系类型与双方初始好感',
    commandTypes: ['relationship.set', 'character.update'],
    transactionBoundary: 'executeAuthoritativeMutation；嵌套关系命令与角色字段更新加入同一回合快照事务。',
    storesTouched: ['useCharacterStore / ECS Character.relationships + affinities', 'useRelationStore.edges'],
    domainEventCoverage: 'GameCommandExecutor commit observer 为 relationship.set 及嵌套 character.update 记录通用 DomainEvent；事务结束统一标记 committed/rolled_back。',
    caveat: '边 tags/方向值和角色侧投影被双写；UI 编辑、模板应用及行动流程都会进入该正式服务，但不是只有一个持久化事实副本。',
  },
  {
    id: 'formal-pair-remove', operation: '移除一对角色好感与可选关系标签',
    commandTypes: ['relationship.remove', 'character.update'],
    transactionBoundary: 'executeAuthoritativeMutation；独立调用建立事务，嵌套调用加入父事务。',
    storesTouched: ['useCharacterStore / ECS Character.affinities + relationships（clearRelationships=true 时）', 'useRelationStore.edges'],
    domainEventCoverage: '记录 relationship.remove 与角色更新的通用 DomainEvent；事件有事务状态。',
    caveat: 'clearRelationships=false 会保留角色侧标签但仍删除整条关系边；当前代码未发现生产调用者使用 false。',
  },
  {
    id: 'meeting-mark', operation: '将同场角色标记为相识',
    commandTypes: ['relationship.set', 'character.update'],
    transactionBoundary: 'executeAuthoritativeMutation；批量角色对同一事务提交。',
    storesTouched: ['useCharacterStore / Character.affinities', 'useRelationStore.edges.met'],
    domainEventCoverage: '外层 relationship.set 和实际执行的 character.update 均经 GameCommandExecutor 记录。',
    caveat: '不自动添加关系类型 tag；met 与关系类型/好感数值是不同事实。',
  },
  {
    id: 'story-erotic-interaction', operation: '已提交剧情/情爱互动后的好感变化',
    commandTypes: ['character.update', 'relationship.set'],
    transactionBoundary: '场景先提交；随后在独立隐藏内部回滚点中更新角色 affinity，再用 relationship:project-changed-affinity-directions 事务投影仅发生变化的数值方向。',
    storesTouched: ['useCharacterStore / Character.affinities', 'useRelationStore.edges.aToB + bToA'],
    domainEventCoverage: '角色更新与方向 delta 投影各自记录通用 DomainEvent；投影失败会回滚该隐藏事务，不撤销已提交场景。',
    caveat: '剧情已提交不代表后续关系投影必然成功；错误会显示为关系同步失败。',
  },
  {
    id: 'passive-affinity-drift', operation: '世界时间推进中的被动好感漂移',
    commandTypes: ['character.update', 'relationship.set'],
    transactionBoundary: '世界推进事务内先更新 Character.affinities，再通过 relationship:project-changed-affinity-directions 事务投影变化的方向值。',
    storesTouched: ['useCharacterStore / Character.affinities', 'useRelationStore.edges'],
    domainEventCoverage: '角色更新和方向 delta 投影命令被通用 DomainEventJournal 记录；所在世界事务决定最终状态。',
    caveat: '漂移规则只处理已存在的符合条件链接；不创建陌生 affinity 行。Edge 已存在时只更新改变方向并保留 tags/met/sources；Edge 缺失时才允许一次性 bootstrap。现有公式与主角专属筛选不变。',
  },
  {
    id: 'story-cruise-aggregate', operation: 'Story Cruise 多段叙事完成后的聚合好感更新',
    commandTypes: ['character.update', 'relationship.set'],
    transactionBoundary: "Story Cruise 自身的 beginTurnTransaction('cruise')；段落完成后聚合 affinityChanges，再调用方向 delta 投影，之后推进世界时间并提交同一回合事务。",
    storesTouched: ['useCharacterStore / ECS Character.affinities', 'useRelationStore.edges'],
    domainEventCoverage: '角色更新与方向 delta 投影通过通用命令事件记录；没有按每段文本或每条边独立的 RelationshipChanged 事件。',
    caveat: '巡航使用默认 story affinity delta，并不是 Interaction/Erotic 模式；方向 delta 投影不改写已存在 Edge 标签/相识标记，本轮不改变 Story Cruise 的行为。',
  },
  {
    id: 'quick-gift-goodwill', operation: '快速赠礼导致的接收者对赠礼者好感变化',
    commandTypes: ['item.transaction', 'character.update'],
    transactionBoundary: 'transferItem 的权威 item.transaction；接收者 Character 更新作为嵌套命令执行。',
    storesTouched: ['useRelationStore.edges directed affinity', 'useCharacterStore / recipient.affinities', 'inventory ownership stores'],
    domainEventCoverage: '主事件为 item.transaction，嵌套角色更新另有通用 DomainEvent；没有独立 relationship.set 事件。',
    caveat: '准入依赖双方已相识、双向 affinity links 和当前角色状态；不是普通市场出售流程。',
  },
  {
    id: 'protagonist-exclusive-cleanup', operation: '启用主角专属规则时清理不允许的关系链接',
    commandTypes: ['character.update'],
    transactionBoundary: 'setCharacterProtagonistExclusive 的 character.update 权威事务。',
    storesTouched: ['useCharacterStore / 双方 affinities + relationships', 'useRelationStore.edges'],
    domainEventCoverage: '由 character.update 及嵌套角色更新命令记录；removeEdge 本身不产生独立 relationship.remove 命令。',
    caveat: '这是角色政策的关系副作用，不应将其误解为另一个独立社交规则入口。',
  },
  {
    id: 'character-rename', operation: '角色改名时更新关系端点键及角色侧引用',
    commandTypes: ['character.rename', 'relationship.set', 'character.update'],
    transactionBoundary: '角色资料保存的 character.rename 权威事务，重键 Edge 并重写 Character 关系引用；不触发全量关系对账。',
    storesTouched: ['useRelationStore.edges key/id/a/b', 'useCharacterStore / ECS Character.affinities + relationships'],
    domainEventCoverage: '记录 character.rename 与角色更新通用事件；边重键是该事务的 Store 副作用，没有独立 per-edge DomainEvent；UI eventBus 的 character:renamed 不是 DomainEvent。',
    caveat: '重键保持 aToB/bToA 所指向的原人物方向；碰撞或生成自我边会拒绝。',
  },
  {
    id: 'character-purge', operation: 'NPC 永久 purge 时清理所有关系引用',
    commandTypes: ['character.purge', 'relationship.remove', 'character.update'],
    transactionBoundary: 'purgeCharacterCompletely 的外层 character.purge 事务；双方 Character 行通过嵌套 removeAffinityPair 清理，删除角色后再以 relationship.remove 命令定向裁剪孤儿 Edge。',
    storesTouched: ['useCharacterStore / surviving Character projections and ECS identity', 'useRelationStore.edges', 'Faction compatibility references'],
    domainEventCoverage: '外层 purge、嵌套 relationship.remove 与角色更新写入通用 DomainEvent，并由父事务统一提交/回滚。',
    caveat: '孤儿 Edge 清理以端点缺失为准，不重建仍存活人物对，也不生成逐边 ended tombstone；保留现有 NPC 永久死亡/purge 规则，不引入主角新一轮语义。',
  },
  {
    id: 'world-initialize-reset', operation: '新世界初始化与 restartGame 清空关系图',
    commandTypes: ['world.initialize', 'world.reset', 'character.clear'],
    transactionBoundary: '世界初始化/重置的权威事务，包含角色清空及关系 Store reset。',
    storesTouched: ['useRelationStore.edges', 'useCharacterStore / ECS state'],
    domainEventCoverage: '记录 world.initialize/world.reset/character.clear 通用命令事件；不为每条被清空边生成独立事件。',
    caveat: '主角新一轮和世界重置的已有业务流程按原代码执行，本轮不修改。',
  },
  {
    id: 'legacy-orphan-api', operation: '遗留同步函数与旧 Character-to-edge 迁移 API',
    commandTypes: [],
    transactionBoundary: '当前仓库未发现引用 relationshipSync 模块或调用 migrateFromCharacters 的生产调用者。',
    storesTouched: ['可触达 useCharacterStore', '可触达 useRelationStore.edges'],
    domainEventCoverage: 'relationshipSync.ts 中的同步/删除函数直接改 Store 且不建立权威事务；目前无生产 import 调用者。',
    caveat: '本轮不删除这些兼容 API；若未来重新接入，必须先复核事务和事件边界。',
  },
];

export const RELATIONSHIP_AUTHORITY_AUDIT: RelationshipAuthorityAudit = deepFreeze({
  version: '20.61.0',
  kind: 'READ_ONLY_SOURCE_AUTHORITY_AUDIT',
  overallStatus: 'PARTIAL_DUAL_SOURCE_REMAINS',
  productionIntegration: 'NONE',
  rows,
  mutationPaths,
  globalLimitations: [
    '本目录是源码审计说明，不是运行时 Store、关系规则校验器、迁移器、命令网关或写入授权。',
    '当前 RelationEdge 是共享关系图索引，但 directed affinity 与关系标签仍在 Character 兼容字段和关系边中双份持久化。',
    '旧关系端点以显示名称为键；改名需要现有的重键和方向交换逻辑。',
    'DomainEventJournal 记录通用命令事件与有限参数摘要，不等于关系边完整 before/after 历史。',
    'Story/Erotic 共用一套好感记录；模式仅影响本次交互增量及现有内容准入，不创建第二套关系集合。',
    'Faction 成员、领导、所有权、控制权和影响力属于世界/势力域，不得塞入人物社交边。',
  ],
});

export function summarizeRelationshipAuthorityAudit(audit = RELATIONSHIP_AUTHORITY_AUDIT): {
  rowCount: number;
  mutationPathCount: number;
  resolutionCounts: Record<RelationshipAuthorityResolution, number>;
  hasUnresolvedDualSources: boolean;
  productionIntegrated: boolean;
} {
  const resolutionCounts: Record<RelationshipAuthorityResolution, number> = {
    CURRENT_EDGE_INDEX: 0,
    DUAL_PERSISTED_UNRESOLVED: 0,
    EDGE_FLAG_WITH_CHARACTER_COMPATIBILITY_SIGNAL: 0,
    EDGE_METADATA_NOT_EVENT_PROVENANCE: 0,
    SHARED_ACROSS_INTERACTION_MODES: 0,
    SEPARATE_DOMAIN: 0,
    NOT_MODELLED: 0,
  };
  for (const row of audit.rows) resolutionCounts[row.resolution] += 1;
  return {
    rowCount: audit.rows.length,
    mutationPathCount: audit.mutationPaths.length,
    resolutionCounts,
    hasUnresolvedDualSources: resolutionCounts.DUAL_PERSISTED_UNRESOLVED > 0,
    productionIntegrated: audit.productionIntegration !== 'NONE',
  };
}
