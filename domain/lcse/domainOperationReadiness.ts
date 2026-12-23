import { LCSE_DOMAIN_CAPABILITY_CATALOG } from './capabilityCatalog';
import { TRUSTED_DOMAIN_OPERATION_REGISTRY } from './domainOperationRegistry';

export type DomainEvidenceReadiness = 'IDENTIFIED' | 'PARTIAL' | 'NOT_ESTABLISHED';
export type DomainOperationAdmissionStatus = 'SHADOW_ONLY_REGISTERED' | 'UNREGISTERED';

export interface LcseDomainSourceReadiness {
  readonly domainId: string;
  readonly sourceEvidence: readonly string[];
  readonly authorityStatus: DomainEvidenceReadiness;
  readonly authorityNote: string;
  readonly commandTypes: readonly string[];
  readonly commandBoundaryRefs: readonly string[];
  readonly commandStatus: DomainEvidenceReadiness;
  readonly transactionRefs: readonly string[];
  readonly transactionStatus: DomainEvidenceReadiness;
  readonly eventRefs: readonly string[];
  readonly eventStatus: DomainEvidenceReadiness;
  readonly readbackRefs: readonly string[];
  readonly readbackStatus: DomainEvidenceReadiness;
  readonly registeredOperationTypes: readonly string[];
  readonly admission: DomainOperationAdmissionStatus;
  readonly blockers: readonly string[];
}

/**
 * Source-backed readiness inventory for all 17 current game capability families.
 * File references are evidence pointers to inspect, not assertions that the whole
 * family has a completed LCSE adapter. Only a descriptor in the trusted operation
 * registry can receive SHADOW_ONLY_REGISTERED admission.
 */
const SOURCE_READINESS: Readonly<Record<string, Omit<LcseDomainSourceReadiness,
  'domainId' | 'registeredOperationTypes' | 'admission'>>> = Object.freeze({
  profession: {
    sourceEvidence: ['services/professionalService.ts', 'domain/professionRules.ts', 'domain/factionPayroll.ts', 'domain/lcse/professionHireAdapter.ts'],
    authorityStatus: 'IDENTIFIED',
    authorityNote: 'profession.hire 的 Character.professions、Faction.memberCharacterIds、enrollments 与 jobOpenings 有明确读写源；只完成 hire 操作级 Shadow 纵切片。',
    commandTypes: ['profession.hire', 'profession.terminate'],
    commandBoundaryRefs: ['services/professionalService.ts#hireCharacterToFaction', 'services/authoritativeMutation.ts#executeAuthoritativeMutation'],
    commandStatus: 'IDENTIFIED',
    transactionRefs: ['domain/transactionBoundary.ts#runTransactionLifecycle', 'services/turnTransaction.ts', 'services/domainEventJournal.ts'],
    transactionStatus: 'IDENTIFIED',
    eventRefs: ['services/domainEventJournal.ts', 'domain/domainEvent.ts'],
    eventStatus: 'IDENTIFIED',
    readbackRefs: ['domain/lcse/professionHireAdapter.ts#readback', 'domain/lcse/persistedProvenance.ts'],
    readbackStatus: 'PARTIAL',
    blockers: ['Only profession.hire has a trusted persisted-provenance policy.', 'SHADOW_ONLY does not promote the existing hire writer into new LCSE production authority.', 'profession.terminate and profession.service-delivery remain unregistered.'],
  },
  character: {
    sourceEvidence: ['stores/useCharacterStore.ts', 'services/authoritativeCharacterService.ts', 'services/characterLifecycle.ts', 'domain/characterIdentityRules.ts', 'domain/identityContracts.ts'],
    authorityStatus: 'PARTIAL',
    authorityNote: 'Character store 与权威角色服务/生命周期规则存在；尚未把所有 create/update/rename/delete/purge 操作统一为 LCSE adapter。',
    commandTypes: ['character.create', 'character.update', 'character.rename', 'character.remove', 'character.purge'],
    commandBoundaryRefs: ['services/authoritativeCharacterService.ts', 'services/characterLifecycle.ts', 'services/authoritativeMutation.ts'],
    commandStatus: 'PARTIAL',
    transactionRefs: ['services/authoritativeMutation.ts', 'services/turnTransaction.ts'], transactionStatus: 'PARTIAL',
    eventRefs: ['services/domainEventJournal.ts', 'domain/domainEvent.ts'], eventStatus: 'PARTIAL',
    readbackRefs: ['domain/characterLifecycleJournalEvidence.ts', 'domain/identityDriftSnapshot.ts', 'stores/useCharacterStore.ts'], readbackStatus: 'PARTIAL',
    blockers: ['No character operation descriptor/adapter is registered.', 'Identity lifecycle actions have distinct create/rename/death/purge semantics and must not be collapsed.'],
  },
  inventory: {
    sourceEvidence: ['domain/itemOwnership.ts', 'domain/itemTransaction.ts', 'domain/itemTransferPolicy.ts', 'domain/equipmentRules.ts', 'services/itemTransactionService.ts', 'stores/useInventoryStore.ts', 'stores/useCharacterInventoryStore.ts'],
    authorityStatus: 'PARTIAL', authorityNote: '物品所有权、转移策略、装备规则及库存 Store 可定位；跨物品/装备/角色派生属性的统一读回仍需逐操作签核。',
    commandTypes: ['inventory.add', 'inventory.remove', 'inventory.rename', 'item.transaction', 'equipment.equip', 'equipment.unequip'],
    commandBoundaryRefs: ['services/itemTransactionService.ts', 'services/authoritativeMutation.ts'], commandStatus: 'PARTIAL',
    transactionRefs: ['domain/transactionBoundary.ts', 'services/turnTransaction.ts', 'domain/itemTransaction.ts'], transactionStatus: 'PARTIAL',
    eventRefs: ['services/domainEventJournal.ts', 'domain/domainEvent.ts'], eventStatus: 'PARTIAL',
    readbackRefs: ['domain/itemOwnership.ts', 'stores/useInventoryStore.ts', 'stores/useCharacterInventoryStore.ts'], readbackStatus: 'PARTIAL',
    blockers: ['No inventory operation descriptor/adapter is registered.', 'Ownership, quantity/stacking, durability and equipment-side effects require operation-specific result bindings.'],
  },
  ability: {
    sourceEvidence: ['domain/abilityRules.ts', 'domain/abilityCatalog.ts', 'domain/learningSourceRules.ts', 'services/abilityService.ts'],
    authorityStatus: 'PARTIAL', authorityNote: '技能资格、学习来源与能力目录规则已存在；学习/训练/使用/遗忘的完整统一生命周期尚未签入 LCSE。',
    commandTypes: ['ability.skill.learn', 'ability.skill.create', 'ability.skill.forget', 'ability.skill.train', 'ability.skill.activate', 'ability.skill.use', 'ability.skill.teach'],
    commandBoundaryRefs: ['services/abilityService.ts', 'services/actionHandler.ts'], commandStatus: 'PARTIAL',
    transactionRefs: ['services/authoritativeMutation.ts', 'services/turnTransaction.ts'], transactionStatus: 'PARTIAL',
    eventRefs: ['services/domainEventJournal.ts'], eventStatus: 'PARTIAL',
    readbackRefs: ['stores/useCharacterStore.ts#skills', 'domain/learningSourceRules.ts'], readbackStatus: 'PARTIAL',
    blockers: ['No ability operation descriptor/adapter is registered.', 'Ability learning source, prerequisites, cost, cooldown and derived effects need exact per-operation readback.'],
  },
  commerce: {
    sourceEvidence: ['services/assetTradingService.ts', 'services/actionHandler.ts', 'domain/economy.ts', 'services/authoritativeMutation.ts'],
    authorityStatus: 'PARTIAL', authorityNote: '资产交易及账务规则/服务可定位；报价、成交、所有权和资金账本的统一操作闭环尚未注册。',
    commandTypes: ['economy.asset.purchase', 'economy.asset.sell', 'economy.book.purchase', 'economy.item.sell', 'economy.service.deliver'],
    commandBoundaryRefs: ['services/assetTradingService.ts', 'services/actionHandler.ts', 'services/authoritativeMutation.ts'], commandStatus: 'PARTIAL',
    transactionRefs: ['services/authoritativeMutation.ts', 'services/turnTransaction.ts', 'domain/transactionBoundary.ts'], transactionStatus: 'PARTIAL',
    eventRefs: ['services/domainEventJournal.ts', 'domain/economy.ts'], eventStatus: 'PARTIAL',
    readbackRefs: ['stores/useCharacterStore.ts#assets', 'stores/useAssetStore.ts'], readbackStatus: 'PARTIAL',
    blockers: ['No commerce operation descriptor/adapter is registered.', 'Listing/offer/settlement/ownership/ledger result must be proven together; UI receipt is not authority.'],
  },
  economy: {
    sourceEvidence: ['domain/economy.ts', 'domain/factionPayroll.ts', 'services/professionalService.ts', 'services/assetTradingService.ts'],
    authorityStatus: 'PARTIAL', authorityNote: '账本、工资结算和资产交易规则已存在，但各主体账户、收入来源、预算承诺、结算幂等与跨域回读尚未形成一个 LCSE 操作集合。',
    commandTypes: ['economy.income.settle', 'economy.asset.purchase', 'economy.asset.sell', 'profession.hire', 'profession.terminate'],
    commandBoundaryRefs: ['services/professionalService.ts', 'services/assetTradingService.ts', 'services/actionHandler.ts'], commandStatus: 'PARTIAL',
    transactionRefs: ['services/authoritativeMutation.ts', 'services/turnTransaction.ts', 'domain/factionPayroll.ts'], transactionStatus: 'PARTIAL',
    eventRefs: ['services/domainEventJournal.ts', 'domain/domainEvent.ts'], eventStatus: 'PARTIAL',
    readbackRefs: ['domain/economy.ts', 'stores/useCharacterStore.ts#assets', 'stores/useWorldStore.ts#faction.assets'], readbackStatus: 'PARTIAL',
    blockers: ['No economy operation descriptor/adapter is registered.', 'Do not conflate payroll commitment checks with wage deduction or settlement.'],
  },
  production: {
    sourceEvidence: ['domain/craftingRules.ts', 'services/blueprints.ts', 'services/templateApplier.ts', 'domain/itemTransaction.ts'],
    authorityStatus: 'PARTIAL', authorityNote: '制作规则、蓝图及物品事务组件存在；多阶段工单/设施/物料批次/产出批次的完整权威链未确立。',
    commandTypes: ['crafting.execute', 'item.transaction'], commandBoundaryRefs: ['services/actionHandler.ts', 'services/itemTransactionService.ts'], commandStatus: 'PARTIAL',
    transactionRefs: ['domain/transactionBoundary.ts', 'services/turnTransaction.ts'], transactionStatus: 'PARTIAL',
    eventRefs: ['services/domainEventJournal.ts'], eventStatus: 'PARTIAL',
    readbackRefs: ['stores/useInventoryStore.ts', 'stores/useSystemInventoryStore.ts'], readbackStatus: 'PARTIAL',
    blockers: ['No production operation descriptor/adapter is registered.', 'Work-order lifecycle, facility capacity, material consumption and product-lot creation are not established as a complete authoritative vertical slice.'],
  },
  'territory-map': {
    sourceEvidence: ['domain/worldGraphRules.ts', 'stores/useWorldStore.ts', 'WORLD_MAP_TERRITORY_DESIGN_V20.25.0.md'],
    authorityStatus: 'NOT_ESTABLISHED', authorityNote: '当前 Country→City→Faction 属于世界名录/行政与组织树；现有源码没有完整空间节点、边、地图拓扑及领地控制领域模型。',
    commandTypes: ['world.countries.set'], commandBoundaryRefs: ['stores/useWorldStore.ts#_internal_setCountries', 'services/authoritativeMutation.ts'], commandStatus: 'PARTIAL',
    transactionRefs: ['services/turnTransaction.ts', 'services/authoritativeMutation.ts'], transactionStatus: 'PARTIAL',
    eventRefs: ['services/domainEventJournal.ts'], eventStatus: 'PARTIAL',
    readbackRefs: ['stores/useWorldStore.ts#countries'], readbackStatus: 'PARTIAL',
    blockers: ['No territory-map operation descriptor/adapter is registered.', 'A country/faction list is not a spatial map; do not infer topology or land-control semantics from it.'],
  },
  'npc-autonomy': {
    sourceEvidence: ['domain/npcAgentRules.ts', 'domain/worldScheduler.ts', 'services/actionHandler.ts', 'stores/useGameStore.ts'],
    authorityStatus: 'PARTIAL', authorityNote: 'NPC 意图、排班、世界调度与行动编排均有代码；意图/排班不等于工作、社交、移动等完整行为已提交。',
    commandTypes: ['npc-agent.decide', 'world.npc-schedule'], commandBoundaryRefs: ['domain/worldScheduler.ts', 'services/actionHandler.ts'], commandStatus: 'PARTIAL',
    transactionRefs: ['services/authoritativeMutation.ts', 'services/turnTransaction.ts'], transactionStatus: 'PARTIAL',
    eventRefs: ['services/domainEventJournal.ts', 'domain/domainEvent.ts'], eventStatus: 'PARTIAL',
    readbackRefs: ['stores/useGameStore.ts', 'stores/useCharacterStore.ts', 'stores/useWorldStore.ts'], readbackStatus: 'PARTIAL',
    blockers: ['No NPC autonomy operation descriptor/adapter is registered.', 'Candidate intent, NPC report and memory/belief must never become authoritative world facts.'],
  },
  combat: {
    sourceEvidence: ['domain/combatRoundRules.ts', 'domain/combatAbilityRules.ts', 'services/combatService.ts', 'services/combatCalculator.ts'],
    authorityStatus: 'PARTIAL', authorityNote: '确定性战斗规则和服务存在；本轮不替换战斗结算或战斗流程，也未形成 LCSE Shadow 领域 Adapter。',
    commandTypes: ['combat.resolve-basic-attack', 'combat.resolve-round'], commandBoundaryRefs: ['services/combatService.ts', 'services/actionHandler.ts'], commandStatus: 'PARTIAL',
    transactionRefs: ['services/authoritativeMutation.ts', 'services/turnTransaction.ts'], transactionStatus: 'PARTIAL',
    eventRefs: ['services/domainEventJournal.ts'], eventStatus: 'PARTIAL',
    readbackRefs: ['stores/useCharacterStore.ts', 'domain/combatRoundRules.ts'], readbackStatus: 'PARTIAL',
    blockers: ['No combat operation descriptor/adapter is registered.', 'Keep existing human-vs-human combat semantics and deterministic rules; do not invent monster combat.'],
  },
  organization: {
    sourceEvidence: ['domain/factionIdentityRules.ts', 'domain/factionAcademyRules.ts', 'domain/factionLibraryRules.ts', 'services/factionIdentityService.ts', 'stores/useWorldStore.ts'],
    authorityStatus: 'PARTIAL', authorityNote: 'Faction 身份、学院/藏书规则和组织服务存在；成员、职位、治理、组织重构等不同操作尚未形成统一 operation readback。',
    commandTypes: ['world.countries.set'], commandBoundaryRefs: ['services/factionIdentityService.ts', 'stores/useWorldStore.ts'], commandStatus: 'PARTIAL',
    transactionRefs: ['services/turnTransaction.ts', 'services/authoritativeMutation.ts'], transactionStatus: 'PARTIAL',
    eventRefs: ['services/domainEventJournal.ts'], eventStatus: 'PARTIAL',
    readbackRefs: ['stores/useWorldStore.ts#countries.cities.factions'], readbackStatus: 'PARTIAL',
    blockers: ['No organization operation descriptor/adapter is registered.', 'Do not treat profession.hire as full organization-domain coverage.'],
  },
  'social-relationship': {
    sourceEvidence: ['services/authoritativeRelationshipService.ts', 'domain/relationshipAuthorityMatrix.ts', 'domain/relationshipEvidence.ts', 'domain/relationshipPairMutation.ts', 'stores/useRelationStore.ts'],
    authorityStatus: 'IDENTIFIED', authorityNote: '关系权威服务、端点身份、生命周期、基数、事件与回读治理均已形成大量可复用资产；尚未建立 Relationship LCSE Adapter。',
    commandTypes: ['relationship.set', 'relationship.remove'], commandBoundaryRefs: ['services/authoritativeRelationshipService.ts', 'domain/relationshipPairMutation.ts'], commandStatus: 'PARTIAL',
    transactionRefs: ['domain/transactionBoundary.ts', 'services/turnTransaction.ts', 'domain/relationshipPairMutation.ts'], transactionStatus: 'IDENTIFIED',
    eventRefs: ['services/domainEventJournal.ts#journal-snapshot'], eventStatus: 'IDENTIFIED',
    readbackRefs: ['domain/relationshipPairReadback.ts', 'domain/relationshipReaderContract.ts', 'stores/useRelationStore.ts'], readbackStatus: 'IDENTIFIED',
    blockers: ['No social-relationship operation descriptor/adapter is registered.', 'Relationship cardinality, identity, conflict and lifecycle semantics remain under existing relationship authority; do not replace them with generic defaults.'],
  },
  'world-simulation': {
    sourceEvidence: ['domain/gameClockRules.ts', 'domain/worldScheduler.ts', 'services/actionHandler.ts', 'stores/useGameStore.ts', 'services/turnTransaction.ts'],
    authorityStatus: 'PARTIAL', authorityNote: '游戏时钟、世界推进与 Scheduler 已有规则/服务；持续世界、Tick 幂等、catch-up 与离线持续运行尚未完整建立。',
    commandTypes: ['world.advance', 'world.events.add', 'world.events.remove', 'world.events.confirm'], commandBoundaryRefs: ['domain/worldScheduler.ts', 'services/actionHandler.ts'], commandStatus: 'PARTIAL',
    transactionRefs: ['services/turnTransaction.ts', 'services/authoritativeMutation.ts'], transactionStatus: 'PARTIAL',
    eventRefs: ['services/domainEventJournal.ts', 'domain/domainEvent.ts'], eventStatus: 'PARTIAL',
    readbackRefs: ['stores/useGameStore.ts', 'stores/useWorldStore.ts'], readbackStatus: 'PARTIAL',
    blockers: ['No world-simulation operation descriptor/adapter is registered.', 'LCSE integration must not replace the current world clock, scheduling or game loop.'],
  },
  'resource-management': {
    sourceEvidence: ['domain/economy.ts', 'domain/itemOwnership.ts', 'domain/itemTransaction.ts', 'stores/useSystemInventoryStore.ts', 'stores/useInventoryStore.ts', 'stores/useAssetStore.ts'],
    authorityStatus: 'PARTIAL', authorityNote: '资金、物品所有权、库存及系统库存管理的多个事实源存在；资源节点/再生/预算占用等完整资源域模型未确立。',
    commandTypes: ['inventory.add', 'item.transaction', 'economy.income.settle'], commandBoundaryRefs: ['services/itemTransactionService.ts', 'services/assetTradingService.ts'], commandStatus: 'PARTIAL',
    transactionRefs: ['services/turnTransaction.ts', 'domain/transactionBoundary.ts'], transactionStatus: 'PARTIAL',
    eventRefs: ['services/domainEventJournal.ts'], eventStatus: 'PARTIAL',
    readbackRefs: ['stores/useSystemInventoryStore.ts', 'stores/useInventoryStore.ts', 'stores/useAssetStore.ts'], readbackStatus: 'PARTIAL',
    blockers: ['No resource-management operation descriptor/adapter is registered.', 'Do not collapse currency, item ownership, resource capacity and production inputs into one undifferentiated scalar.'],
  },
  crafting: {
    sourceEvidence: ['domain/craftingRules.ts', 'domain/itemTransaction.ts', 'services/itemTransactionService.ts', 'services/blueprints.ts'],
    authorityStatus: 'PARTIAL', authorityNote: '制作规则、物品事务和蓝图服务可定位；配方来源、工单生命周期、材料批次与结果批次的跨周期闭环未签入。',
    commandTypes: ['crafting.execute', 'item.transaction'], commandBoundaryRefs: ['services/actionHandler.ts', 'services/itemTransactionService.ts'], commandStatus: 'PARTIAL',
    transactionRefs: ['services/turnTransaction.ts', 'domain/transactionBoundary.ts'], transactionStatus: 'PARTIAL',
    eventRefs: ['services/domainEventJournal.ts'], eventStatus: 'PARTIAL',
    readbackRefs: ['stores/useInventoryStore.ts', 'stores/useSystemInventoryStore.ts'], readbackStatus: 'PARTIAL',
    blockers: ['No crafting operation descriptor/adapter is registered.', 'Future craft operations must prove material decrement and product creation in one transaction or explicit Saga.'],
  },
  transport: {
    sourceEvidence: ['domain/worldGraphRules.ts', 'domain/gameClockRules.ts', 'stores/useWorldStore.ts', 'stores/useGameStore.ts'],
    authorityStatus: 'NOT_ESTABLISHED', authorityNote: '存在世界图/时间相关基础，但地图节点边、可达性、路径、运费/风险、旅行状态及实际抵达的权威运输模型尚未确立。',
    commandTypes: ['world.advance'], commandBoundaryRefs: ['domain/worldScheduler.ts', 'services/actionHandler.ts'], commandStatus: 'NOT_ESTABLISHED',
    transactionRefs: ['services/turnTransaction.ts'], transactionStatus: 'PARTIAL',
    eventRefs: ['services/domainEventJournal.ts'], eventStatus: 'PARTIAL',
    readbackRefs: ['stores/useCharacterStore.ts#location', 'stores/useWorldStore.ts'], readbackStatus: 'NOT_ESTABLISHED',
    blockers: ['No transport operation descriptor/adapter is registered.', 'No authoritative route/travel/arrival source is claimed by the current code.'],
  },
  'quest-narrative': {
    sourceEvidence: ['domain/goalContract.ts', 'domain/eventTask.ts', 'domain/domainEvent.ts', 'stores/useJournalStore.ts', 'services/interactionEngine.ts', 'services/aiService.ts'],
    authorityStatus: 'PARTIAL', authorityNote: 'GoalContract、EventTask、Journal Goal、WorldEvent 与叙事生成服务已存在；它们是不同的语义对象，尚未合并成统一 Quest operation authority。',
    commandTypes: ['journal.goals.replace', 'journal.goal.toggle-track', 'world.events.add', 'world.events.confirm'], commandBoundaryRefs: ['services/interactionEngine.ts', 'services/actionHandler.ts'], commandStatus: 'PARTIAL',
    transactionRefs: ['services/authoritativeMutation.ts', 'services/turnTransaction.ts'], transactionStatus: 'PARTIAL',
    eventRefs: ['services/domainEventJournal.ts', 'domain/domainEvent.ts'], eventStatus: 'PARTIAL',
    readbackRefs: ['stores/useJournalStore.ts', 'stores/useWorldStore.ts', 'domain/goalContract.ts#verifyGoalResult'], readbackStatus: 'PARTIAL',
    blockers: ['No quest-narrative operation descriptor/adapter is registered.', 'Narrative text, Journal projection and AI output must not be upgraded to authoritative world facts.'],
  },
});

export function getLcseCrossDomainSourceReadiness(): readonly LcseDomainSourceReadiness[] {
  const registered = TRUSTED_DOMAIN_OPERATION_REGISTRY.valid
    ? TRUSTED_DOMAIN_OPERATION_REGISTRY.contracts.filter(contract => contract.lifecycle.status === 'ACTIVE' && contract.admission !== 'RETIRED')
    : [];
  return Object.freeze(LCSE_DOMAIN_CAPABILITY_CATALOG.map(capability => {
    const source = SOURCE_READINESS[capability.domainId];
    const registeredRows = registered.filter(contract => contract.domainId === capability.domainId);
    const registeredOperationTypes = Object.freeze(registeredRows.map(contract => contract.operationType).sort());
    return Object.freeze({
      domainId: capability.domainId,
      ...source,
      registeredOperationTypes,
      admission: (registeredRows.length ? 'SHADOW_ONLY_REGISTERED' : 'UNREGISTERED') as DomainOperationAdmissionStatus,
    });
  }));
}

export function validateLcseCrossDomainSourceReadiness(): readonly string[] {
  const issues: string[] = [];
  const ids = LCSE_DOMAIN_CAPABILITY_CATALOG.map(row => row.domainId);
  if (ids.length !== 17 || new Set(ids).size !== 17) issues.push('CAPABILITY_CATALOG_MUST_CONTAIN_17_UNIQUE_FAMILIES');
  for (const id of ids) if (!SOURCE_READINESS[id]) issues.push(`DOMAIN_SOURCE_READINESS_MISSING:${id}`);
  for (const id of Object.keys(SOURCE_READINESS)) if (!ids.includes(id)) issues.push(`DOMAIN_SOURCE_READINESS_UNKNOWN:${id}`);
  const rows = getLcseCrossDomainSourceReadiness();
  for (const row of rows) {
    if (!row.sourceEvidence.length) issues.push(`DOMAIN_SOURCE_EVIDENCE_EMPTY:${row.domainId}`);
    if (row.admission === 'UNREGISTERED' && row.registeredOperationTypes.length) issues.push(`UNREGISTERED_DOMAIN_HAS_OPERATION:${row.domainId}`);
    if (row.admission === 'SHADOW_ONLY_REGISTERED' && row.registeredOperationTypes.length === 0) issues.push(`SHADOW_ADMISSION_WITHOUT_OPERATION:${row.domainId}`);
  }
  return Object.freeze(issues);
}
