/**
 * V20.60.0 — task-scoped, read-only Structure Five-Dimension profiles.
 *
 * The five dimensions are analysis lenses, not mandatory payload sections.
 * Profiles describe only fields and rules already present in the audited source.
 * This module neither reads Stores nor validates/authorizes a gameplay command.
 */

export const STRUCTURE_FIVE_DIMENSIONS = [
  { id: 'subject-boundary', label: '主体完整逻辑边界' },
  { id: 'internal-rules', label: '内在规则构成' },
  { id: 'mutable-traits', label: '本身特质呈现' },
  { id: 'role-permission', label: '位格' },
  { id: 'facts-relations', label: '事实/事态关系' },
] as const;

export type StructureFiveDimensionId = typeof STRUCTURE_FIVE_DIMENSIONS[number]['id'];
export type StructureProfileObjectKind = 'character' | 'item';
export type StructureProfileApplicability = 'REQUIRED' | 'OPTIONAL' | 'NOT_REQUIRED' | 'RULES_ONLY';
export type StructureProfileFieldRequirement = 'REQUIRED' | 'OPTIONAL';
export type StructureProfileEvidenceState = 'PRESENT' | 'MISSING' | 'UNKNOWN' | 'CONFLICT';
export type StructureProfileFieldAuditStatus = 'SUPPORTED' | 'DEFERRED' | 'CONFLICT' | 'OPTIONAL_NOT_OBSERVED';
export type StructureProfileDimensionAuditStatus =
  | 'SUPPORTED_WITHIN_PROFILE'
  | 'INCOMPLETE'
  | 'CONFLICT'
  | 'NOT_REQUIRED'
  | 'RULES_DECLARED_ONLY';
export type StructureProfileAuditStatus = 'SATISFIED_WITHIN_PROFILE' | 'INCOMPLETE' | 'CONFLICT';

export interface StructureProfileSourceRef {
  file: string;
  symbol: string;
  role: 'writer' | 'reader' | 'planner' | 'validator' | 'transaction' | 'projection';
  note: string;
}

export interface StructureProfileFieldDefinition {
  fieldPath: string;
  requirement: StructureProfileFieldRequirement;
  purpose: string;
  source: StructureProfileSourceRef;
  limitations: readonly string[];
}

export interface StructureProfileRuleReference {
  ruleId: string;
  statement: string;
  source: StructureProfileSourceRef;
  runtimeVerification: 'SOURCE_DEFINED_NOT_RUNTIME_VERIFIED';
  limitations: readonly string[];
}

export interface StructureProfileDimensionDefinition {
  id: StructureFiveDimensionId;
  label: string;
  applicability: StructureProfileApplicability;
  fields: readonly StructureProfileFieldDefinition[];
  rules: readonly StructureProfileRuleReference[];
  note: string;
}

export interface StructureTaskProfile {
  profileId: string;
  profileVersion: '0.1.0-draft';
  objectKind: StructureProfileObjectKind;
  taskLabel: string;
  scope: string;
  dimensions: readonly StructureProfileDimensionDefinition[];
  explicitExclusions: readonly string[];
  authorityBoundary: string;
}

const source = (
  file: string,
  symbol: string,
  role: StructureProfileSourceRef['role'],
  note: string,
): StructureProfileSourceRef => ({ file, symbol, role, note });

const field = (
  fieldPath: string,
  requirement: StructureProfileFieldRequirement,
  purpose: string,
  sourceRef: StructureProfileSourceRef,
  limitations: readonly string[] = [],
): StructureProfileFieldDefinition => ({ fieldPath, requirement, purpose, source: sourceRef, limitations });

const rule = (
  ruleId: string,
  statement: string,
  sourceRef: StructureProfileSourceRef,
  limitations: readonly string[] = [],
): StructureProfileRuleReference => ({
  ruleId,
  statement,
  source: sourceRef,
  runtimeVerification: 'SOURCE_DEFINED_NOT_RUNTIME_VERIFIED',
  limitations,
});

const dimension = (
  id: StructureFiveDimensionId,
  applicability: StructureProfileApplicability,
  fields: readonly StructureProfileFieldDefinition[],
  rules: readonly StructureProfileRuleReference[],
  note: string,
): StructureProfileDimensionDefinition => ({
  id,
  label: STRUCTURE_FIVE_DIMENSIONS.find(row => row.id === id)!.label,
  applicability,
  fields: [...fields],
  rules: [...rules],
  note,
});

function deepFreeze<T>(value: T): T {
  if (!value || typeof value !== 'object' || Object.isFrozen(value)) return value;
  Object.freeze(value);
  for (const child of Object.values(value as Record<string, unknown>)) deepFreeze(child);
  return value;
}

const ecsWriter = source(
  'services/ecsManager.ts', 'ECSManager.addEntity', 'writer',
  'The existing ECS entity creation path; it is not changed by this profile.',
);
const ecsHydrator = source(
  'services/ecsManager.ts', 'ECSManager.fromJSON', 'writer',
  'Builds replacement entity/name indexes, validates the serialized records, then replaces the live maps.',
);
const itemTransferPlanner = source(
  'domain/itemTransaction.ts', 'planTransferItem', 'planner',
  'Builds a proposed same-instance container move and validates ownership before and after the plan.',
);
const itemTransferService = source(
  'services/itemTransactionService.ts', 'transferItem', 'transaction',
  'Captures all current inventory domains, applies the plan through the existing authoritative mutation boundary, and re-plans/re-checks the gift gate at commit time.',
);

const characterCreateProfile: StructureTaskProfile = {
  profileId: 'character.create',
  profileVersion: '0.1.0-draft',
  objectKind: 'character',
  taskLabel: 'Character 创建（ECS addEntity 输入与创建后观察）',
  scope: '只描述 ECSManager.addEntity 的角色创建/同 ID 替换边界；输出字段来自调用完成后的只读 ECS 观察，不表示 addEntity 本身返回实体。',
  dimensions: [
    dimension('subject-boundary', 'REQUIRED', [
      field('input.character.name', 'REQUIRED', '角色显示姓名必须非空，并参与现有规范化姓名索引/冲突检查。', ecsWriter,
        ['姓名是显示/兼容检索值，不是 CharacterId。']),
      field('input.character.characterId', 'OPTIONAL', '调用方可提供现有 CharacterId；为空/缺失时当前 writer 会调用 createCharacterId。', ecsWriter,
        ['truthy 的调用方 ID 在 addEntity 中没有执行 isValidCharacterId 格式校验。']),
      field('observed.character.characterId', 'REQUIRED', '创建后的 Character 组件必须有实际被 writer 采用或生成的身份字段。', source('services/ecsManager.ts', 'ECSManager.addEntity', 'reader', '从 addEntity 写入的 Character 组件进行后置只读观察。')),
      field('observed.ecsEntity.id', 'REQUIRED', '创建后的 ECS Map/Entity 键与组件 CharacterId 对照；同一 ID 可能触发同键替换，而非新实例保证。', source('services/ecsManager.ts', 'ECSManager.getAllEntitiesWithComponent', 'reader', '读取实际 ECS Entity.id 与对应 Character 组件。'),
        ['一致性观察不等于写入时不可变性强制。']),
    ], [
      rule('character-create-id-selection', 'stableId = character.characterId || createCharacterId(); normalized ECS entity is stored under that same stableId.', ecsWriter,
        ['addEntity 对既有相同 stableId 执行替换语义；本 profile 不把它升级成全局新建唯一性保证。']),
      rule('character-create-name-guard', '姓名必须非空；既有规范化姓名索引若解析到不同 ID，则拒绝创建/覆盖。', ecsWriter),
    ], '本任务只要求主体身份和创建入口确实使用的最小姓名锚点，不要求补齐角色全部属性。'),
    dimension('internal-rules', 'RULES_ONLY', [], [
      rule('character-generated-payload-policy', '角色 payload 需通过 assertGeneratedWorldPayload；女性角色还会执行对应描述检查。', ecsWriter,
        ['条件规则是否触发取决于真实 gender 值；本 profile 不推断或改写性别。']),
      rule('character-affinity-normalization', '写入前对 Character.affinities 执行 normalizeAffinityRecords。', source('services/ecsManager.ts', 'ECSManager.addEntity', 'validator', '既有角色创建时的兼容关系投影归一化。')),
    ], '规则引用来自实际生产代码；静态 profile 不代表本次创建已经通过运行时验证。'),
    dimension('mutable-traits', 'OPTIONAL', [
      field('input.character.gender', 'OPTIONAL', '性别不是身份字段，也不是本 profile 的必需身份数据；现有 addEntity 仅在女性角色条件下触发对应描述校验。', ecsWriter,
        ['本 profile 不改变性别规则，不从缺失 gender 推断值。']),
    ], [], '创建身份不要求填满属性、等级、资源、外观或其他可变特质；只记录影响条件内容校验的可选 trait。'),
    dimension('role-permission', 'NOT_REQUIRED', [], [], 'ECS addEntity 本身不为角色分配职业、组织职位、控制权或其他位格权限。'),
    dimension('facts-relations', 'OPTIONAL', [
      field('input.character.affinities', 'OPTIONAL', '当前创建入口会归一化兼容 affinity 投影（若有）。', source('services/ecsManager.ts', 'ECSManager.addEntity', 'writer', '将归一化后的 affinities 写入 Character 组件。'),
        ['该投影不等于 Relationship Store 的权威边，也不证明关系历史连续性。']),
    ], [], '创建角色时不强制生成关系边；不存在关系信息时保持未观察，不自动创建关系事实。'),
  ],
  explicitExclusions: [
    '不建立 identityRootId、worldId、genesisEvent 或转世/继承谱系。',
    '不改变主角新一轮开局、NPC 永久死亡、purge、继承、世界时间推进或姓名唯一性规则。',
    '不修改 ECSManager.addEntity/updateComponent；调用方 ID 格式校验及同 ID 替换策略仍按现有实现。',
  ],
  authorityBoundary: '只读任务剖面；不 mint ID、不写 Store、不执行 ECS 操作、不提供 P_exec/P_task 许可，也不把 profile 通过等同于创建成功。',
};

const characterHydrateProfile: StructureTaskProfile = {
  profileId: 'character.hydrate',
  profileVersion: '0.1.0-draft',
  objectKind: 'character',
  taskLabel: 'Character 旧档 hydrate（ECS fromJSON）',
  scope: '只描述现有 ECSManager.fromJSON 序列化输入、身份兼容迁移及替换前检查；不扩展到其他 Store 的 hydrate。',
  dimensions: [
    dimension('subject-boundary', 'REQUIRED', [
      field('input.serializedEntityKey', 'REQUIRED', '旧档实体键参与缺失 CharacterId 的确定性兼容 ID 派生。', ecsHydrator),
      field('input.components.character.name', 'REQUIRED', '序列化角色必须具有非空姓名；用于规范化姓名索引及 legacy ID 回退。', ecsHydrator),
      field('input.components.character.characterId', 'OPTIONAL', '有效旧 ID 被保留；缺失时由 legacy key + name 派生。', ecsHydrator,
        ['若提供但格式非法，hydrate 会拒绝；这与 addEntity 的调用方 ID 行为不同。']),
      field('observed.character.characterId', 'REQUIRED', '成功 hydrate 后，角色组件应具有最终有效身份字段。', source('services/ecsManager.ts', 'ECSManager.fromJSON', 'reader', 'hydrate 后实际组件身份。')),
      field('observed.ecsEntity.id', 'REQUIRED', '成功 hydrate 后 ECS Map Key 必须使用同一 stableId。', source('services/ecsManager.ts', 'ECSManager.fromJSON', 'reader', 'replacement Map 以 stableId 为键。')),
    ], [
      rule('character-hydrate-id-validation', '有效既有 CharacterId 被保留；缺失 ID 使用 createLegacyCharacterId(legacyKey, name)；结果必须符合现有 char_* 格式并且不重复。', ecsHydrator),
      rule('character-hydrate-name-collision', '规范化姓名冲突会在 live map 替换前被拒绝。', ecsHydrator),
      rule('character-hydrate-atomic-map-replacement', '先构建并验证 nextEntities/nextNameIndex，成功后再替换当前 Map。', ecsHydrator),
    ], '身份检查范围限于 ECS serialized-data hydrate；不把其它持久化 Store 的加载行为包括进来。'),
    dimension('internal-rules', 'RULES_ONLY', [], [
      rule('character-hydrate-payload-sanitization', 'hydrate 对 legacy payload 执行 sanitizeLegacyWorldPayload，并对姓名执行 assertWorldTextAllowed。', ecsHydrator),
      rule('character-hydrate-affinity-normalization', 'hydrate 对 Character.affinities 执行 normalizeAffinityRecords。', ecsHydrator),
    ], '仅记录源码规则；不在 profile evaluator 中重复实现内容策略或身份规则。'),
    dimension('mutable-traits', 'OPTIONAL', [
      field('input.components.character.entityVersion', 'OPTIONAL', '非负整数版本被保留；缺失或不符合现有条件时 hydrate 设置为 0。', ecsHydrator,
        ['entityVersion 是实体并发版本，不是 schemaVersion，也不是身份根。']),
    ], [], 'hydrate 不要求角色全部可变属性齐全；portraitUrl/fullBodyPortraitUrl 会按现有规则从序列化实体移除。'),
    dimension('role-permission', 'NOT_REQUIRED', [], [], 'ECS fromJSON 不建立职业、职位、权限或组织位格。'),
    dimension('facts-relations', 'OPTIONAL', [
      field('input.components.character.affinities', 'OPTIONAL', '旧档 affinities 会被归一化以维持现有兼容投影。', ecsHydrator,
        ['不把 affinities 提升为 Relationship Store 权威边，也不生成关系谱系。']),
    ], [], '关系补全仅限来源中实际存在的兼容投影；缺失时不合成关系事实。'),
  ],
  explicitExclusions: [
    '不迁移其它 Zustand Store，不改变 save schema 或跨 Store hydrate 顺序。',
    '不把 fallback ID 当作 genesis event、身份根或跨世界永不复用证明。',
    '不改变旧档重复姓名拒绝规则或角色生命周期语义。',
  ],
  authorityBoundary: '只读任务剖面；ECSManager.fromJSON 仍是实际 hydrate 实现，profile 不执行 hydrate，也不改变回滚/替换行为。',
};

const itemQuickGiftTransferProfile: StructureTaskProfile = {
  profileId: 'item.quick-gift-transfer',
  profileVersion: '0.1.0-draft',
  objectKind: 'item',
  taskLabel: 'Item 快速赠送/角色间转交（不含市场出售）',
  scope: '只描述 itemTransactionService.transferItem → planTransferItem → executeAuthoritativeMutation 的现有角色间赠送路径；不是市场交易/出售 profile。',
  dimensions: [
    dimension('subject-boundary', 'REQUIRED', [
      field('input.itemId', 'REQUIRED', '命令请求标识要转交的 Item 实例。', itemTransferService),
      field('source.item.id', 'REQUIRED', '来源容器必须恰好存在一条与 itemId 匹配的实例。', itemTransferPlanner),
      field('observed.result.item.id', 'REQUIRED', '计划结果保留同一个 Item.id；不通过转移生成新身份。', itemTransferPlanner),
    ], [
      rule('item-transfer-same-instance', 'planTransferItem 将 source 中匹配的 Item 对象移到 destination，保留原 Item.id 和 payload。', itemTransferPlanner),
      rule('item-transfer-no-same-container', '规范化来源与目标容器相同则拒绝转移。', itemTransferPlanner),
    ], '本任务只证明当前 Item 实例在这次容器转移中的身份保持，不证明历史 ID 永不复用。'),
    dimension('internal-rules', 'REQUIRED', [
      field('snapshot.state.inventory', 'REQUIRED', '主角全局背包参与完整 Item 所有权图校验。', itemTransferService),
      field('snapshot.state.characterInventories', 'REQUIRED', '全部角色个人背包参与完整 Item 所有权图校验。', itemTransferService),
      field('snapshot.state.systemInventory', 'REQUIRED', '系统物品池参与完整 Item 所有权图校验；生产 service 总是从 Store 采集此字段。', itemTransferService,
        ['ItemContainerState 类型将 systemInventory 声明为可选，但若缺少该快照，profile 不允许把所有权图视为完整。']),
      field('snapshot.characters[].equipment', 'REQUIRED', '所有角色装备槽参与完整 Item 所有权图校验。', itemTransferService),
      field('snapshot.expectedWorldVersion', 'REQUIRED', '作为 item.transaction 命令的 expectedWorldVersion，避免使用过期世界版本提交。', itemTransferService),
    ], [
      rule('item-transfer-ownership-closure', 'validateUniqueItemOwnership 在计划前后检查玩家背包、个人背包、系统池和全部装备槽，拒绝重复所有权及孤儿个人背包。', source('domain/itemOwnership.ts', 'validateUniqueItemOwnership', 'validator', '唯一跨容器 Item 所有权规则。')),
      rule('item-transfer-source-and-destination', '来源容器必须恰好匹配一件，接收容器不得已持有相同 Item.id。', itemTransferPlanner),
      rule('item-transfer-commit-replan', '权威事务提交期间重新读取状态并重新计划，避免使用过期来源/目标库存。', itemTransferService),
    ], '状态字段证据由调用方只读快照提供；profile 不自行读取 Zustand，也不重复实现所有权算法。'),
    dimension('mutable-traits', 'OPTIONAL', [
      field('source.item.value', 'OPTIONAL', 'Item.value 可用于计算赠送后的有限好感奖励；非有限或非正数时奖励为 0，不影响物品身份转交。', itemTransferService,
        ['该字段不用于身份判定，也不是能否转交的必要条件。']),
    ], [
      rule('item-transfer-payload-preservation', '转交仅移动同一个 Item 实例；Item 的价值/耐久/属性等可变特质不是本次身份剖面的必填字段。', itemTransferPlanner),
    ], '本任务不要求重新补齐 Item Definition 或全部可变属性；转移本身不修改 Item payload。'),
    dimension('role-permission', 'REQUIRED', [
      field('input.fromCharacterId', 'REQUIRED', '转交来源；null 按当前现有映射代表主角背包。', itemTransferService),
      field('input.toCharacterId', 'REQUIRED', '转交目标；null 按当前现有映射代表主角背包。', itemTransferService),
      field('snapshot.protagonistId', 'REQUIRED', '用于将 null/主角标识映射到实际主角身份，并解析赠送双方。', itemTransferService),
      field('snapshot.characters[].characterId', 'REQUIRED', '来源/接收者必须解析为稳定角色身份；非空个人背包键也必须有对应角色。', itemTransferService),
      field('snapshot.characters[].name', 'REQUIRED', '快速赠送关系边仍按双方当前显示名称读取；名称相同会被拒绝。', itemTransferService,
        ['名称是当前关系查找键，不是 CharacterId。']),
      field('snapshot.recipient.lifeStatus', 'OPTIONAL', '若明确为 deceased，当前赠送规则会拒绝；lifeStatus 缺失时沿用现有代码行为，不在本 profile 中推断为 alive。', itemTransferService,
        ['该字段不是转交身份/所有权闭合所需的必填值；仅用于观察现有的条件性拒绝规则。']),
    ], [
      rule('quick-gift-relationship-gate', 'canQuickGiftBetween 要求双方角色存在、名称有效、不同角色、接收者未死亡，并且双方已相识且互有 affinity link。', source('domain/itemTransferPolicy.ts', 'canQuickGiftBetween', 'validator', '快速赠送的既有授权规则。')),
      rule('quick-gift-commit-recheck', '提交时重新读取并检查 sender/recipient 以及关系状态；关系已解除则拒绝提交。', itemTransferService),
    ], '这是快速赠送的既有角色资格规则，不是本 profile 新增的通用 Item 所有权授权策略。'),
    dimension('facts-relations', 'REQUIRED', [
      field('snapshot.relationship.met', 'REQUIRED', '关系边需标记双方已相识。', itemTransferService),
      field('snapshot.relationship.senderLinked', 'REQUIRED', '发送者需存在指向接收者的当前 affinity link。', itemTransferService),
      field('snapshot.relationship.recipientLinked', 'REQUIRED', '接收者需存在指向发送者的当前 affinity link。', itemTransferService),
      field('observed.result.sourceContainerId', 'REQUIRED', '观察本次计划的规范化来源容器。', itemTransferPlanner),
      field('observed.result.destinationContainerId', 'REQUIRED', '观察本次计划的规范化目标容器。', itemTransferPlanner),
    ], [
      rule('quick-gift-goodwill-projection', '提交后可能根据 Item.value 计算有限好感奖励，并更新关系边及接收者 Character.affinities 投影。', itemTransferService,
        ['奖励为 0 时不产生该关系增量；这是现有赠送副作用，不代表 Item 身份变化。']),
    ], '关系边和容器归属是本次任务的事实/关系信息；不重键关系，也不把好感投影当作新的身份字段。'),
  ],
  explicitExclusions: [
    '不包括 sellItem/市场出售、商店购买、经济结算或资金账本；不能把此 profile 用于市场交易验收。',
    '不包括系统池回收/发放、装备/卸装、制作和材料消耗；这些有不同 task contract。',
    '不改变 canQuickGiftBetween、好感奖励计算、关系方向、交易 UI 或事务提交顺序。',
  ],
  authorityBoundary: '仅审查调用方提供的快照证据是否满足此任务 profile；不调用 planTransferItem，不执行转移，不授予许可，也不声称命令已提交或 Readback 已验证。',
};

export const STRUCTURE_TASK_PROFILES: Readonly<Record<string, StructureTaskProfile>> = deepFreeze({
  [characterCreateProfile.profileId]: characterCreateProfile,
  [characterHydrateProfile.profileId]: characterHydrateProfile,
  [itemQuickGiftTransferProfile.profileId]: itemQuickGiftTransferProfile,
});

export const DEFERRED_STRUCTURE_TASK_PROFILES = deepFreeze([
  {
    profileId: 'faction.headquarters.reassign',
    objectKind: 'faction',
    status: 'DEFERRED' as const,
    reason: '当前可确认新建势力时总部选择/层级校验和删除保护，但未建立通用总部重设字段的权威写入、事务、事件及历史读取闭环；待路径完整后再定义任务剖面。',
    source: source('domain/factionIdentityRules.ts', 'deriveFactionRoster', 'projection', '目前可读到派系层级与角色分配投影；这不能替代总部字段写入链。'),
  },
]);

export interface StructureFieldEvidenceObservation {
  fieldPath: string;
  state: StructureProfileEvidenceState;
  /** Exact path in the caller-provided snapshot or transaction observation. */
  sourcePath?: string;
  evidenceRef?: string;
  note?: string;
}

export interface StructureProfileFieldAudit {
  fieldPath: string;
  requirement: StructureProfileFieldRequirement;
  status: StructureProfileFieldAuditStatus;
  sourcePath: string | null;
  evidenceRef: string | null;
  reason: string;
}

export interface StructureProfileDimensionAudit {
  id: StructureFiveDimensionId;
  label: string;
  applicability: StructureProfileApplicability;
  status: StructureProfileDimensionAuditStatus;
  fields: readonly StructureProfileFieldAudit[];
  ruleRefs: readonly string[];
  reason: string;
}

export interface StructureProfileCompletenessAudit {
  profileId: string;
  profileVersion: StructureTaskProfile['profileVersion'];
  objectKind: StructureProfileObjectKind;
  status: StructureProfileAuditStatus;
  dimensions: readonly StructureProfileDimensionAudit[];
  unresolvedRequiredFields: readonly string[];
  ignoredOutOfProfileEvidence: number;
  authorityBoundary: string;
  warning: string;
}

function auditField(
  definition: StructureProfileFieldDefinition,
  observations: readonly StructureFieldEvidenceObservation[],
): StructureProfileFieldAudit {
  const matching = observations.filter(row => row.fieldPath === definition.fieldPath);
  if (matching.length > 1) {
    return {
      fieldPath: definition.fieldPath,
      requirement: definition.requirement,
      status: 'CONFLICT', sourcePath: null, evidenceRef: null,
      reason: '同一 profile 字段收到多条独立观察，当前输入未提供可安全裁决的单一来源。',
    };
  }
  const observation = matching[0];
  if (!observation) {
    return {
      fieldPath: definition.fieldPath,
      requirement: definition.requirement,
      status: definition.requirement === 'OPTIONAL' ? 'OPTIONAL_NOT_OBSERVED' : 'DEFERRED',
      sourcePath: null, evidenceRef: null,
      reason: definition.requirement === 'OPTIONAL'
        ? '该字段在此任务 profile 中为可选；未观察不阻止本范围审查。'
        : '缺少该必需字段的来源证据；保持 UNKNOWN/DEFERRED，不推断或合成值。',
    };
  }
  if (observation.state === 'CONFLICT') {
    return { fieldPath: definition.fieldPath, requirement: definition.requirement, status: 'CONFLICT', sourcePath: observation.sourcePath || null, evidenceRef: observation.evidenceRef || null, reason: observation.note || '调用方标记该字段存在冲突。' };
  }
  if (observation.state !== 'PRESENT') {
    return {
      fieldPath: definition.fieldPath,
      requirement: definition.requirement,
      status: definition.requirement === 'OPTIONAL' ? 'OPTIONAL_NOT_OBSERVED' : 'DEFERRED',
      sourcePath: observation.sourcePath || null, evidenceRef: observation.evidenceRef || null,
      reason: observation.note || (definition.requirement === 'OPTIONAL' ? '可选字段当前未观察到。' : '字段缺失或状态未知；不能作为完整证据。'),
    };
  }
  if (typeof observation.sourcePath !== 'string' || !observation.sourcePath.trim()) {
    return {
      fieldPath: definition.fieldPath,
      requirement: definition.requirement,
      status: 'DEFERRED', sourcePath: null, evidenceRef: observation.evidenceRef || null,
      reason: '虽标记为 PRESENT，但没有精确 sourcePath；无法追溯此字段来自哪个快照位置。',
    };
  }
  return {
    fieldPath: definition.fieldPath,
    requirement: definition.requirement,
    status: 'SUPPORTED',
    sourcePath: observation.sourcePath.trim(),
    evidenceRef: observation.evidenceRef || null,
    reason: observation.note || '字段存在且带有调用方提供的来源路径；本结果只说明证据被观察到。',
  };
}

/**
 * Audits only fields declared by one bounded task profile. Out-of-profile data
 * is ignored, and missing evidence is never synthesized. This is not an
 * operation validator, identity registry, or command authorization gate.
 */
export function inspectStructureProfileCompleteness(input: {
  profileId: string;
  evidence: readonly StructureFieldEvidenceObservation[];
}): StructureProfileCompletenessAudit {
  const profile = STRUCTURE_TASK_PROFILES[input.profileId];
  if (!profile) throw new Error(`Unknown structure task profile: ${input.profileId}`);

  const declaredPaths = new Set(profile.dimensions.flatMap(row => row.fields.map(item => item.fieldPath)));
  const scopedEvidence = input.evidence.filter(row => declaredPaths.has(row.fieldPath));
  const ignoredOutOfProfileEvidence = input.evidence.length - scopedEvidence.length;
  const dimensionAudits = profile.dimensions.map(spec => {
    const fieldAudits = spec.fields.map(fieldSpec => auditField(fieldSpec, scopedEvidence));
    const hasConflict = fieldAudits.some(row => row.status === 'CONFLICT');
    const hasDeferredRequired = fieldAudits.some(row => row.requirement === 'REQUIRED' && row.status !== 'SUPPORTED');
    let status: StructureProfileDimensionAuditStatus;
    let reason: string;
    if (spec.applicability === 'NOT_REQUIRED') {
      status = 'NOT_REQUIRED';
      reason = spec.note;
    } else if (hasConflict) {
      status = 'CONFLICT';
      reason = '至少一个 profile 字段存在冲突证据。';
    } else if (hasDeferredRequired) {
      status = 'INCOMPLETE';
      reason = '至少一个必需字段缺少可追溯证据。';
    } else if (spec.fields.some(row => row.requirement === 'REQUIRED')) {
      status = 'SUPPORTED_WITHIN_PROFILE';
      reason = '本维度列出的必需字段均在调用方快照中观察到；不扩展到 profile 之外。';
    } else if (spec.rules.length > 0) {
      status = 'RULES_DECLARED_ONLY';
      reason = '该维度有源码规则引用，但本只读目录没有执行这些规则或验证运行时结果。';
    } else {
      status = 'NOT_REQUIRED';
      reason = spec.note;
    }
    return {
      id: spec.id, label: spec.label, applicability: spec.applicability,
      status, fields: fieldAudits, ruleRefs: spec.rules.map(row => row.ruleId), reason,
    };
  });

  const hasConflict = dimensionAudits.some(row => row.status === 'CONFLICT');
  const hasIncomplete = dimensionAudits.some(row => row.status === 'INCOMPLETE');
  const unresolvedRequiredFields = dimensionAudits.flatMap(row => row.fields
    .filter(fieldAudit => fieldAudit.requirement === 'REQUIRED' && fieldAudit.status !== 'SUPPORTED')
    .map(fieldAudit => fieldAudit.fieldPath));

  return deepFreeze({
    profileId: profile.profileId,
    profileVersion: profile.profileVersion,
    objectKind: profile.objectKind,
    status: hasConflict ? 'CONFLICT' : hasIncomplete ? 'INCOMPLETE' : 'SATISFIED_WITHIN_PROFILE',
    dimensions: dimensionAudits,
    unresolvedRequiredFields,
    ignoredOutOfProfileEvidence,
    authorityBoundary: profile.authorityBoundary,
    warning: 'SATISFIED_WITHIN_PROFILE 仅表示本次任务剖面声明的必需字段有可追溯观察；不等于对象完整、规则验证通过、命令授权、执行提交或 Readback VERIFIED。',
  });
}
