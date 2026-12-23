/**
 * V20.61.6 relationship lifecycle / identity-lineage readiness.
 *
 * This module is a source-backed, read-only audit contract. It documents the
 * current Character/RelationEdge call paths and evaluates synthetic lineage
 * and Readback evidence. It is NOT a production relation repository, migration
 * engine, ID allocator, Store adapter, command handler, or gameplay rule.
 */

export type RelationshipLifecycleEvidenceClass =
  | 'SOURCE_CONFIRMED_FULL_CHARACTER_PAYLOAD_PATH'
  | 'SOURCE_CONFIRMED_FULL_CHARACTER_UPDATE_PATH'
  | 'SOURCE_CONFIRMED_MINIMAL_CHARACTER_PAYLOAD_PATH'
  | 'SOURCE_CONFIRMED_CHARACTER_HYDRATION_PATH'
  | 'SOURCE_CONFIRMED_RELATIONSHIP_COMMAND_PATH'
  | 'SOURCE_CONFIRMED_LIFECYCLE_TRANSACTION_PATH'
  | 'SOURCE_CONFIRMED_PROJECTION_RECONCILIATION_PATH'
  | 'SOURCE_CONFIRMED_UI_OR_RULE_READER'
  | 'SOURCE_CONFIRMED_MANUAL_EDITOR_PATH'
  | 'LEGACY_DORMANT_NOT_CONNECTED'
  | 'COMMAND_SUMMARY_DOES_NOT_PROVE_FULL_PAYLOAD'
  | 'NO_PER_EDGE_READBACK_OR_TOMBSTONE';

export interface RelationshipLifecycleSourceEvidence {
  readonly id: string;
  readonly path: string;
  readonly symbol: string;
  readonly evidenceClass: RelationshipLifecycleEvidenceClass;
  readonly scope: string;
  readonly proven: string;
  readonly notProven: string;
  readonly protectedSemantics: readonly string[];
}

export type RelationshipIdentityOperation =
  | 'RENAME'
  | 'PURGE'
  | 'RECREATE_AFTER_PURGE'
  | 'WORLD_RESET'
  | 'PROTAGONIST_NEW_ROUND'
  | 'RELATION_KIND_CHANGE'
  | 'UNKNOWN';

export type RelationshipIdentityEvidence =
  | 'UNIQUE_STABLE_CHARACTER_IDS'
  | 'DISPLAY_NAMES_ONLY'
  | 'AMBIGUOUS'
  | 'MISSING';

export type RelationshipWorldEpochEvidence = 'SAME_EPOCH' | 'NEW_EPOCH' | 'UNKNOWN';

export interface RelationshipIdentityTransitionInput {
  operation: RelationshipIdentityOperation;
  previousEndpointCharacterIds?: readonly [string, string] | null;
  nextEndpointCharacterIds?: readonly [string, string] | null;
  previousDisplayNames?: readonly [string, string] | null;
  nextDisplayNames?: readonly [string, string] | null;
  identityEvidence: RelationshipIdentityEvidence;
  worldEpochEvidence: RelationshipWorldEpochEvidence;
  relationTypeSemantics?: 'SAME' | 'CHANGED' | 'UNKNOWN';
}

export type RelationshipIdentityTransitionDisposition =
  | 'SAME_ENDPOINT_IDENTITY_CANDIDATE'
  | 'END_EXISTING_LINEAGE_TOMBSTONE_REQUIRED'
  | 'NEW_LINEAGE_REQUIRED'
  | 'NEW_WORLD_EPOCH_SCOPE_REQUIRED'
  | 'MANUAL_RELATION_KIND_REVIEW'
  | 'UNKNOWN'
  | 'CONFLICT';

export interface RelationshipIdentityTransitionAssessment {
  readonly disposition: RelationshipIdentityTransitionDisposition;
  readonly relationIdMintAllowed: false;
  readonly productionWriteAllowed: false;
  readonly reasons: readonly string[];
}


export interface DirectedAffinityRemapInput {
  readonly previousEndpointCharacterIds: readonly [string, string];
  readonly nextEndpointCharacterIds: readonly [string, string];
  readonly previousAToB: number;
  readonly previousBToA: number;
}

export interface DirectedAffinityRemapAssessment {
  readonly disposition: 'REMAPPED_BY_ENDPOINT_ID' | 'UNKNOWN' | 'CONFLICT';
  readonly nextAToB?: number;
  readonly nextBToA?: number;
  readonly productionWriteAllowed: false;
  readonly reasons: readonly string[];
}

/**
 * Synthetic direction mapping for a future migration only. Values remain
 * attached to endpoint CharacterIds when the presentation order is reversed.
 */
export function remapDirectedAffinityByCharacterId(
  input: DirectedAffinityRemapInput,
): DirectedAffinityRemapAssessment {
  const previous = input.previousEndpointCharacterIds;
  const next = input.nextEndpointCharacterIds;
  if (!validEndpointPair(previous) || !validEndpointPair(next)
    || !Number.isFinite(input.previousAToB) || !Number.isFinite(input.previousBToA)) {
    return deepFreeze({
      disposition: 'UNKNOWN', productionWriteAllowed: false,
      reasons: ['缺少有效的稳定端点 ID 或有限方向数值；不尝试按姓名或默认槽位猜测方向。'],
    });
  }
  if (!sameUnorderedEndpointPair(previous, next)) {
    return deepFreeze({
      disposition: 'CONFLICT', productionWriteAllowed: false,
      reasons: ['前后端点身份集合不同；拒绝将旧方向数值转移到新身份。'],
    });
  }
  const unchanged = previous[0] === next[0] && previous[1] === next[1];
  return deepFreeze({
    disposition: 'REMAPPED_BY_ENDPOINT_ID',
    nextAToB: unchanged ? input.previousAToB : input.previousBToA,
    nextBToA: unchanged ? input.previousBToA : input.previousAToB,
    productionWriteAllowed: false,
    reasons: [unchanged
      ? '端点 ID 顺序保持；方向值留在相同的 CharacterId→CharacterId 方向。'
      : '端点 ID 顺序反转；aToB/bToA 已交换，使数值继续绑定原 CharacterId→CharacterId 方向。'],
  });
}

export type RelationshipReadbackTransactionStatus = 'COMMITTED' | 'ROLLED_BACK' | 'PENDING' | 'MISSING';
export type RelationshipEndpointReadback = 'UNIQUE_STABLE_CHARACTER_IDS' | 'NAME_ONLY' | 'AMBIGUOUS' | 'MISSING';
export type RelationshipPerEdgeEvidence = 'BEFORE_AFTER_AND_TOMBSTONE' | 'COMMAND_SUMMARY_ONLY' | 'NO_EVENT';
export type RelationshipSnapshotReadback = 'MATCH_TARGET' | 'MATCH_SOURCE' | 'MISMATCH' | 'NOT_OBSERVED';
export type RelationshipProjectionReadback = 'MATCH' | 'MISMATCH' | 'NOT_OBSERVED';

export interface RelationshipReadbackProofInput {
  readonly transactionStatus: RelationshipReadbackTransactionStatus;
  readonly endpointIdentity: RelationshipEndpointReadback;
  readonly perEdgeEvidence: RelationshipPerEdgeEvidence;
  readonly authoritativeSnapshot: RelationshipSnapshotReadback;
  readonly projectionReadback: RelationshipProjectionReadback;
}

export type RelationshipReadbackProofDisposition =
  | 'VERIFIED_COMMITTED_CANDIDATE'
  | 'ROLLBACK_VERIFIED_CANDIDATE'
  | 'OUTCOME_UNKNOWN'
  | 'CONFLICT'
  | 'NOT_ESTABLISHED';

export interface RelationshipReadbackProofAssessment {
  readonly disposition: RelationshipReadbackProofDisposition;
  readonly commitClaimAllowed: false;
  readonly retryAllowed: false;
  readonly reasons: readonly string[];
}

const deepFreeze = <T>(value: T): T => {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value as Record<string, unknown>)) deepFreeze(child);
  }
  return value;
};

function validEndpointPair(value: readonly [string, string] | null | undefined): value is readonly [string, string] {
  return Array.isArray(value)
    && value.length === 2
    && typeof value[0] === 'string' && value[0].trim().length > 0
    && typeof value[1] === 'string' && value[1].trim().length > 0
    && value[0] !== value[1];
}

function sameUnorderedEndpointPair(
  left: readonly [string, string] | null | undefined,
  right: readonly [string, string] | null | undefined,
): boolean {
  if (!validEndpointPair(left) || !validEndpointPair(right)) return false;
  return (left[0] === right[0] && left[1] === right[1])
    || (left[0] === right[1] && left[1] === right[0]);
}

/**
 * Assess synthetic identity continuity only. Display names are not identity;
 * no ID is created, no relation is restored, and no production write occurs.
 */
export function assessRelationshipIdentityTransition(
  input: RelationshipIdentityTransitionInput,
): RelationshipIdentityTransitionAssessment {
  const reasons: string[] = [];
  let disposition: RelationshipIdentityTransitionDisposition = 'UNKNOWN';

  // World reset and protagonist new-round are world/lifecycle boundary questions,
  // not ordinary endpoint-pair comparisons. Resolve them before requiring pair IDs.
  if (input.operation === 'WORLD_RESET') {
    if (input.worldEpochEvidence === 'NEW_EPOCH') {
      disposition = 'NEW_WORLD_EPOCH_SCOPE_REQUIRED';
      reasons.push('世界重置必须建立新的关系命名空间/epoch 边界；不得继承旧 epoch 的活跃关系身份。');
    } else if (input.worldEpochEvidence === 'SAME_EPOCH') {
      disposition = 'CONFLICT';
      reasons.push('重置被声明为同一 epoch；缺少显式 reset-generation 边界，无法安全隔离重置前后关系。');
    } else {
      disposition = 'UNKNOWN';
      reasons.push('当前世界没有已证明的稳定 worldId/reset epoch 契约；不能将清空操作等同于新世界身份。');
    }
  } else if (input.operation === 'PROTAGONIST_NEW_ROUND') {
    disposition = 'UNKNOWN';
    reasons.push('主角死亡后新一轮与世界重置是不同流程；具体新一轮调用者及关系继承/重建语义尚未由源码证明。');
  } else if (input.identityEvidence === 'AMBIGUOUS') {
    disposition = 'CONFLICT';
    reasons.push('端点身份存在歧义；禁止首条/末条选择，也不能用同名补足 CharacterId。');
  } else if (input.identityEvidence !== 'UNIQUE_STABLE_CHARACTER_IDS') {
    disposition = 'UNKNOWN';
    reasons.push(input.identityEvidence === 'DISPLAY_NAMES_ONLY'
      ? '只有显示名称证据；改名、永久清除后同名复用均不能证明是同一 Character。'
      : '没有完整端点身份证据；不能建立关系身份连续性。');
  } else if (!validEndpointPair(input.previousEndpointCharacterIds)
    || !validEndpointPair(input.nextEndpointCharacterIds)) {
    disposition = 'UNKNOWN';
    reasons.push('稳定 CharacterId 证据未形成两个有效且互不相同的端点。');
  } else {
    const sameEndpoints = sameUnorderedEndpointPair(
      input.previousEndpointCharacterIds,
      input.nextEndpointCharacterIds,
    );
    switch (input.operation) {
      case 'RENAME':
        if (input.worldEpochEvidence !== 'SAME_EPOCH') {
          disposition = input.worldEpochEvidence === 'NEW_EPOCH' ? 'CONFLICT' : 'UNKNOWN';
          reasons.push('改名连续性必须处于同一已确认世界 epoch；世界边界未确认或已变化。');
        } else if (!sameEndpoints) {
          disposition = 'CONFLICT';
          reasons.push('改名前后 CharacterId 端点集合不同；不能把端点替换伪装成纯改名。');
        } else if (input.relationTypeSemantics === 'CHANGED') {
          disposition = 'MANUAL_RELATION_KIND_REVIEW';
          reasons.push('端点相同但关系类型语义发生变化；是否结束旧关系并建立新关系必须由领域规则裁决。');
        } else if (input.relationTypeSemantics !== 'SAME') {
          disposition = 'UNKNOWN';
          reasons.push('关系类型语义未被明确证明保持不变；只能确认端点候选连续，不能确认关系实例连续。');
        } else {
          disposition = 'SAME_ENDPOINT_IDENTITY_CANDIDATE';
          reasons.push('改名前后稳定 CharacterId 端点集合一致；显示名排序变化不应改变端点身份。');
          reasons.push('aToB/bToA 必须按端点 CharacterId 重新绑定；无序 pair 相同不证明方向槽位可原样复制。');
          reasons.push('这是端点连续性候选，不证明当前 name-keyed RelationEdge 可直接改写，也不批准 RelationId。');
        }
        break;
      case 'PURGE':
        if (input.worldEpochEvidence !== 'SAME_EPOCH') {
          disposition = 'UNKNOWN';
          reasons.push('永久清除的历史关系必须定位在已确认的世界 epoch 内。');
        } else if (!sameEndpoints) {
          disposition = 'CONFLICT';
          reasons.push('清除对象与既有关系端点不一致；拒绝将清理范围扩大到其他身份。');
        } else {
          disposition = 'END_EXISTING_LINEAGE_TOMBSTONE_REQUIRED';
          reasons.push('永久清除应结束涉及被清除 CharacterId 的关系生命周期。');
          reasons.push('现有生产清理会移除活跃边，但当前没有逐边删除 tombstone；本结果仅是目标合同要求。');
        }
        break;
      case 'RECREATE_AFTER_PURGE':
        if (input.worldEpochEvidence !== 'SAME_EPOCH') {
          disposition = input.worldEpochEvidence === 'NEW_EPOCH' ? 'NEW_WORLD_EPOCH_SCOPE_REQUIRED' : 'UNKNOWN';
          reasons.push('重建身份所属世界 epoch 未确认，不能决定关系身份命名空间。');
        } else if (!sameEndpoints) {
          disposition = 'NEW_LINEAGE_REQUIRED';
          reasons.push('至少一个稳定 CharacterId 已变化；即使显示名称相同，也必须视为新端点关系谱系。');
        } else {
          disposition = 'CONFLICT';
          reasons.push('永久清除后仍提交完全相同的 CharacterId 端点，和“旧身份已彻底清除”的前置事实冲突。');
        }
        break;
      case 'RELATION_KIND_CHANGE':
        disposition = input.relationTypeSemantics === 'CHANGED'
          ? 'MANUAL_RELATION_KIND_REVIEW'
          : 'UNKNOWN';
        reasons.push('关系类型改变不能由同一对 CharacterId 自动推导为同一关系事实。');
        break;
      default:
        disposition = 'UNKNOWN';
        reasons.push('操作类型未被本合同定义；不得推测关系身份转换。');
        break;
    }
  }

  return deepFreeze({
    disposition,
    relationIdMintAllowed: false,
    productionWriteAllowed: false,
    reasons,
  });
}

/**
 * Synthetic acceptance rule for a future per-edge proof bundle. A command
 * summary alone is never sufficient; this helper is not a live Readback API.
 */
export function assessRelationshipReadbackProof(
  input: RelationshipReadbackProofInput,
): RelationshipReadbackProofAssessment {
  const reasons: string[] = [];
  let disposition: RelationshipReadbackProofDisposition = 'NOT_ESTABLISHED';

  if (input.endpointIdentity === 'AMBIGUOUS' || input.authoritativeSnapshot === 'MISMATCH'
    || input.projectionReadback === 'MISMATCH') {
    disposition = 'CONFLICT';
    reasons.push('端点解析或权威状态/投影回读出现冲突；停止提交和盲目重试。');
  } else if (input.transactionStatus === 'PENDING' || input.transactionStatus === 'MISSING'
    || input.authoritativeSnapshot === 'NOT_OBSERVED'
    || input.projectionReadback === 'NOT_OBSERVED'
    || input.endpointIdentity === 'MISSING') {
    disposition = 'OUTCOME_UNKNOWN';
    reasons.push('事务状态或权威回读尚未闭合；保持 OUTCOME_UNKNOWN，必须使用原幂等键调查同一结果。');
  } else if (input.endpointIdentity !== 'UNIQUE_STABLE_CHARACTER_IDS') {
    disposition = 'NOT_ESTABLISHED';
    reasons.push('只有姓名或非唯一端点；Readback 未能绑定稳定 CharacterId。');
  } else if (input.perEdgeEvidence !== 'BEFORE_AFTER_AND_TOMBSTONE') {
    disposition = 'NOT_ESTABLISHED';
    reasons.push('仅有命令摘要或没有逐边事件；不能证明该边的 before/after 或删除事实。');
  } else if (input.transactionStatus === 'COMMITTED'
    && input.authoritativeSnapshot === 'MATCH_TARGET'
    && input.projectionReadback === 'MATCH') {
    disposition = 'VERIFIED_COMMITTED_CANDIDATE';
    reasons.push('合成证据满足未来逐边提交证明的必要条件；仍非当前生产验证或迁移许可。');
  } else if (input.transactionStatus === 'ROLLED_BACK'
    && input.authoritativeSnapshot === 'MATCH_SOURCE'
    && input.projectionReadback === 'MATCH') {
    disposition = 'ROLLBACK_VERIFIED_CANDIDATE';
    reasons.push('合成证据表明回滚后权威状态与来源快照一致；仍需生产环境可复现实测。');
  } else {
    disposition = 'NOT_ESTABLISHED';
    reasons.push('事务标记、逐边证据和权威快照未形成同一可验证结果。');
  }

  return deepFreeze({ disposition, commitClaimAllowed: false, retryAllowed: false, reasons });
}

/**
 * Source-backed call-path inventory. A source entry proves only the listed
 * code path; payload contents and full runtime execution are explicitly scoped.
 */
export const RELATIONSHIP_LIFECYCLE_SOURCE_INVENTORY: readonly RelationshipLifecycleSourceEvidence[] = deepFreeze([
  {
    id: 'ingress-template-ai-protagonist-and-template-relations',
    path: 'services/templateApplier.ts', symbol: 'applyConfirmedTemplateInternal',
    evidenceClass: 'SOURCE_CONFIRMED_FULL_CHARACTER_PAYLOAD_PATH',
    scope: '模板主角使用 aiProtagonist.relationships/affinities；模板 NPC 的 relationToProtagonist 可先写 Character.relationships，再调用 syncRelationshipPair。',
    proven: '模板应用在 world.initialize 父事务内建立主角/NPC，并在同一复合流程中建立指定关系。',
    notProven: '不能证明每个模板或 AI payload 实际包含任一关系行；身份字段和数值规则仍由现有代码处理。',
    protectedSemantics: ['template relationToProtagonist', 'initial relationship bonus', 'shared Story/Erotic relationship values'],
  },
  {
    id: 'ingress-start-game-generated-world',
    path: 'services/actionHandler.ts', symbol: 'startGame',
    evidenceClass: 'SOURCE_CONFIRMED_FULL_CHARACTER_PAYLOAD_PATH',
    scope: '开局 command world.initialize；模板分支传入 initialProtagonist；无模板分支将 protagonist.relationships 对应的场景 NPC 建立为双方零好感行。',
    proven: '开局父事务先 reset 多个 Store，写入主角和 NPC，再调用 synchronizeRelationEdgesFromCharacters。',
    notProven: '命令 parameters 里的姓名列表不是完整角色 payload，也不证明未出现角色或关系。',
    protectedSemantics: ['world initialization atomic boundary', 'first acquaintance row presence', 'zero-valued affinity is meaningful'],
  },
  {
    id: 'ingress-world-simulation-generated-npcs',
    path: 'services/actionHandler.ts', symbol: 'processSimulationAction',
    evidenceClass: 'SOURCE_CONFIRMED_FULL_CHARACTER_PAYLOAD_PATH',
    scope: 'aiService.simulateWorldAction 返回 newNpcs；逐个 sanitizeAndCalculateStats 后传给 _internal_addOrUpdateCharacter。',
    proven: '生产入口接收完整 Character 对象，不是只传 displayName。',
    notProven: 'AI payload 实际是否携带 relationships/affinities，不能从调用点或 Journal 摘要推断。',
    protectedSemantics: ['AI output remains a candidate payload until program validation', 'no assumption of historical field presence'],
  },
  {
    id: 'update-world-simulation-protagonist-patch',
    path: 'services/actionHandler.ts', symbol: 'processSimulationAction',
    evidenceClass: 'SOURCE_CONFIRMED_FULL_CHARACTER_UPDATE_PATH',
    scope: 'simulateWorldAction 返回 protagonistUpdate 时，直接对主角现有 Character 执行 _internal_updateCharacter；newNpcs 则另行完整对象 upsert。',
    proven: '世界模拟存在部分 Character 更新入口；若 patch 提供关系字段会进入既有更新保护边界。',
    notProven: 'AI 返回对象实际是否包含关系字段及字段语义不能由函数名或事件摘要推断。',
    protectedSemantics: ['existing protagonist CharacterId retained', 'candidate update remains guarded by Character Store rules'],
  },
  {
    id: 'update-ai-adjudication-relationship-patches',
    path: 'services/actionHandler.ts', symbol: 'processAdjudicationAction',
    evidenceClass: 'SOURCE_CONFIRMED_FULL_CHARACTER_UPDATE_PATH',
    scope: 'adjudicateInteractionAction 返回 protagonistUpdate 与 targetsUpdate 时，对已存在主角/目标角色逐一调用 _internal_updateCharacter；调用处按角色名定位后仍由 Store 解析实体。',
    proven: '交互裁决 AI 具有主角及目标角色 partial update 入口，可能携带 relationships/affinities。',
    notProven: 'AI 每次是否输出关系字段、每个目标更新是否成功提交，不能由静态调用点证明。',
    protectedSemantics: ['existing interaction mode dispatch', 'identity and protagonist-exclusive write guards', 'AI output remains candidate data'],
  },
  {
    id: 'ingress-faction-generated-npc',
    path: 'services/factionIdentityService.ts', symbol: 'generateFactionMember',
    evidenceClass: 'SOURCE_CONFIRMED_FULL_CHARACTER_PAYLOAD_PATH',
    scope: 'generateFactionMember 调用 forgeCharacter，随后将 forged 完整对象扩展并传入角色 upsert。',
    proven: '势力 NPC 生成存在完整 Character payload 写入入口，并在外层组织事务中提交势力成员/职位引用。',
    notProven: 'forgeCharacter 的单次实际结果是否含关系字段，不能由函数类型或调用结果摘要证明。',
    protectedSemantics: ['Faction membership/role assignment is not interpersonal relationship', 'organization transaction boundary'],
  },
  {
    id: 'ingress-temporary-form-generated-character',
    path: 'services/characterLifecycle.ts', symbol: 'createCharacterFromTempForm',
    evidenceClass: 'SOURCE_CONFIRMED_FULL_CHARACTER_PAYLOAD_PATH',
    scope: 'genesisEngine.forgeCharacter 生成完整角色；清除旧 characterId/entityVersion 后，经 sanitizeAndCalculateStats 进入 character.create 事务。',
    proven: '被永久清除姓名可被新角色复用，但新角色在 upsert 时取得新 CharacterId。',
    notProven: 'command parameters 摘要只有 displayName/gender/source，不证明 forged 实际关系字段。',
    protectedSemantics: ['purged identity is not restored', 'new identity receives fresh CharacterId', 'name reuse is not identity continuity'],
  },
  {
    id: 'update-flesh-out-existing-npc-profile',
    path: 'services/actionHandler.ts', symbol: '_fleshOutNpcDetails',
    evidenceClass: 'SOURCE_CONFIRMED_FULL_CHARACTER_UPDATE_PATH',
    scope: 'NPC 占位实体存在后，genesisEngine.forgeCharacter 返回完整资料候选；移除返回对象中的 characterId/entityVersion，保留已有 CharacterId/版本，再 sanitize 并经 updateCharacterAuthoritatively 写回原身份。',
    proven: 'AI 补全是既有 Character 的资料更新路径，不是新角色创建；可能更新关系字段，但命令摘要只记录 fields/identity 等参数。',
    notProven: '不能证明每次 forgeCharacter 响应实际包含 relationships/affinities，也不能从命令摘要还原字段值。',
    protectedSemantics: ['existing CharacterId preserved', 'stale AI identity fields discarded', 'AI generation failure keeps placeholder', 'AI candidate does not bypass deterministic write validation'],
  },
  {
    id: 'ingress-placeholder-character',
    path: 'services/actionHandler.ts', symbol: '_ensureCharacterExists',
    evidenceClass: 'SOURCE_CONFIRMED_MINIMAL_CHARACTER_PAYLOAD_PATH',
    scope: '缺失场景 NPC 仅由姓名、性别、isFollowed 建立；资料补全另行进行。',
    proven: '占位创建调用 sanitizeAndCalculateStats 与 _internal_addOrUpdateCharacter。',
    notProven: '该占位构造本身没有显式关系 payload；后续 AI 补全不因此被证明会创建关系。',
    protectedSemantics: ['placeholder creation is not acquaintance by itself', 'first-meet remains separately governed'],
  },
  {
    id: 'ingress-character-store-set-protagonist',
    path: 'stores/useCharacterStore.ts', symbol: '_internal_setProtagonist',
    evidenceClass: 'SOURCE_CONFIRMED_FULL_CHARACTER_PAYLOAD_PATH',
    scope: '接收完整 Character，sanitize 后分配新 CharacterId 并写入 ECS；命令摘要只记录 displayName。',
    proven: '完整 payload 可以携带 affinities/relationships；生产 command event 不展开这些字段。',
    notProven: '不能根据 character.create / character-store:set-protagonist 摘要断言实际字段值。',
    protectedSemantics: ['protagonist identity allocation', 'existing protagonist policies'],
  },
  {
    id: 'ingress-character-store-upsert',
    path: 'stores/useCharacterStore.ts', symbol: '_internal_addOrUpdateCharacter',
    evidenceClass: 'COMMAND_SUMMARY_DOES_NOT_PROVE_FULL_PAYLOAD',
    scope: '接收完整 Character；若关系字段随 payload 提供，会进入关系投影策略检查和 sanitize。',
    proven: '命令摘要只记 displayName；完整 payload 与 Journal summary 是不同证据对象。',
    notProven: '事件日志不能证明历史调用实际提供了哪些关系字段或具体值。',
    protectedSemantics: ['stable CharacterId matching on update', 'projection policy guard', 'no inference from omitted parameters'],
  },
  {
    id: 'ingress-ecs-character-save-hydration',
    path: 'services/ecsManager.ts', symbol: 'fromJSON',
    evidenceClass: 'SOURCE_CONFIRMED_CHARACTER_HYDRATION_PATH',
    scope: 'ECS 从保存的完整 Character 组件构造新 entity map；旧 ID 兼容、重复 ID/规范化姓名冲突会拒绝。',
    proven: '完整序列化 Character payload 被保留并对 affinities 执行 normalizeAffinityRecords；角色侧存档独立恢复。',
    notProven: '这不是真实旧档 fixture 验证；Relation Store 独立 persist hydration 不构成同一个原子恢复事务。',
    protectedSemantics: ['legacy identity validation', 'duplicate character rejection', 'no silent name-based merge'],
  },
  {
    id: 'ingress-relation-store-independent-persistence',
    path: 'stores/useRelationStore.ts', symbol: 'visualNovelRelationEdges_v18',
    evidenceClass: 'SOURCE_CONFIRMED_CHARACTER_HYDRATION_PATH',
    scope: 'RelationEdge 通过独立 Zustand persist key 保存/恢复，不与 Character ECS key 共用一个提交载体。',
    proven: 'Character 与 RelationEdge 存在分离的客户端持久化入口。',
    notProven: '源码不提供跨两个独立 hydration 操作的整体原子一致性证明。',
    protectedSemantics: ['persisted RelationEdge shape unchanged', 'display-name key retained', 'no eager migration reconnect'],
  },
  {
    id: 'lifecycle-remove-affinity-pair',
    path: 'services/authoritativeRelationshipService.ts', symbol: 'removeAffinityPair',
    evidenceClass: 'SOURCE_CONFIRMED_RELATIONSHIP_COMMAND_PATH',
    scope: 'relationship.remove 命令；两端 Character affinity 删除，可选删除两端 relationship label，再删除 RelationEdge。',
    proven: '明确删除调用通过 executeAuthoritativeMutation；parameters 携带端点 IDs/names 与 clearRelationships。',
    notProven: '提交事件不是逐字段 before/after edge image，也不形成持久 tombstone。',
    protectedSemantics: ['clearRelationships option', 'directed affinity pair', 'Character label deletion semantics'],
  },
  {
    id: 'lifecycle-rename-character-and-edge',
    path: 'services/actionHandler.ts', symbol: 'renameCharacter',
    evidenceClass: 'SOURCE_CONFIRMED_LIFECYCLE_TRANSACTION_PATH',
    scope: 'character.rename outer mutation 更新 Character/Faction/World/UI refs，并调用 renameRelationEdgeEndpoints 重键现有 Edge；改名不触发全局关系投影 reconcile，以免裁决并覆盖 Character/Edge 历史差异。',
    proven: '角色改名保持 CharacterId；edge key 按新的显示名重键；若端点字典序反转则交换方向值；Edge tags/met/sources 随原 Edge 保留。',
    notProven: '改名前已存在的 Character/Edge 不一致仍未裁决；现有日志也不足以形成关系边逐边身份 alias/tombstone 历史。',
    protectedSemantics: ['rename behavior', 'directional aToB/bToA mapping', 'relationship rename is not new acquaintance'],
  },
  {
    id: 'lifecycle-protagonist-exclusive-cleanup',
    path: 'services/characterPolicyService.ts', symbol: 'setCharacterProtagonistExclusive',
    evidenceClass: 'SOURCE_CONFIRMED_LIFECYCLE_TRANSACTION_PATH',
    scope: 'character.update 父命令内清除特定女性 NPC 与男性 NPC 的两端关系行及对应 edge。',
    proven: '这是有明确游戏目的的主角专属边界副作用，不是通用 relationship.remove 规则。',
    notProven: '批量 removeEdge 没有逐边 relationship.remove 事件/tombstone。',
    protectedSemantics: ['female NPC only', 'protagonist exception', 'male NPC links are deliberately cleared'],
  },
  {
    id: 'lifecycle-permanent-npc-purge',
    path: 'services/characterLifecycle.ts', symbol: 'purgeCharacterCompletely',
    evidenceClass: 'SOURCE_CONFIRMED_LIFECYCLE_TRANSACTION_PATH',
    scope: 'character.purge 父事务；通过 scrubReferencesTo 调用多个嵌套 relationship.remove，再清除其他引用、角色实体和孤儿关系边。',
    proven: '父事务快照覆盖 Character/Relation Store 等状态；失败时尝试恢复媒体并回滚父事务。',
    notProven: '逐边清除后的 tombstone、每条关系来源和历史 Readback 没有完整持久记录。',
    protectedSemantics: ['death is not purge', 'protagonist cannot be purged', 'inventory/memory/history/reference cleanup', 'name reuse after complete purge'],
  },
  {
    id: 'lifecycle-world-initialize-reset',
    path: 'services/actionHandler.ts', symbol: 'restartGame',
    evidenceClass: 'SOURCE_CONFIRMED_LIFECYCLE_TRANSACTION_PATH',
    scope: 'world.reset 父事务清空 Character/ECS、Relation Store、世界、时钟与历史。开局 world.initialize 也会重置多个 Store。',
    proven: '关系边清空是世界生命周期事务的一部分，而非逐关系删除流程。',
    notProven: '当前调用链没有在 reset 中证明新 worldId/resetEpoch 被分配或保留。',
    protectedSemantics: ['world reset remains distinct from protagonist new-round', 'world clock reset behavior', 'no relation carry-over inferred'],
  },
  {
    id: 'lifecycle-character-reconciliation',
    path: 'services/authoritativeRelationshipService.ts', symbol: 'synchronizeRelationEdgesFromCharacters',
    evidenceClass: 'SOURCE_CONFIRMED_PROJECTION_RECONCILIATION_PATH',
    scope: '仅由 world.initialize 在 RelationStore.reset 后调用；以初始 Character affinities/relationships 快照构建 pair projections，校验快照后进行启动 Edge bootstrap。',
    proven: '当前生产 full sync 调用点只有世界初始化；Story/Interaction/Cruise、被动漂移使用 synchronizeChangedAffinityEdgesFromCharacters，purge 使用定向 orphan pruning。',
    notProven: 'prune/removeEdge 不等价于记录逐边 ended event；启动 bootstrap 不是稳定 RelationId 迁移，也不裁决已存在旧档 Edge/Character 冲突。',
    protectedSemantics: ['shared Story/Erotic affinity projection', 'zero-valued acquaintance rows', 'orphan edge removal remains distinct from NPC purge'],
  },
  {
    id: 'lifecycle-mark-met',
    path: 'services/authoritativeRelationshipService.ts', symbol: 'markCharactersAsMet',
    evidenceClass: 'SOURCE_CONFIRMED_RELATIONSHIP_COMMAND_PATH',
    scope: 'relationship.set 命令为双方缺失方向写入数值 0 的 affinity row，并对 RelationEdge 设置 met=true。',
    proven: '初遇 row presence 和 met edge 标记在同一命令作用域里被写入。',
    notProven: '不应由 met=false 或 edge 缺失反推角色从未相识。',
    protectedSemantics: ['first acquaintance', 'zero-value affinity row presence', 'protagonist-exclusive gate'],
  },
  {
    id: 'transaction-nested-commit-and-rollback',
    path: 'services/turnTransaction.ts', symbol: 'commitTurnTransaction',
    evidenceClass: 'SOURCE_CONFIRMED_LIFECYCLE_TRANSACTION_PATH',
    scope: '父事务负责跨 Store 快照；提交前 flush store writes/journal，更新 snapshot status，再标记 transaction events committed；回滚恢复 snapshot 并标记 rolled_back。',
    proven: '嵌套 authoritative mutation 由父事务拥有唯一快照/提交屏障；rollback 包含 Relation Store snapshot。',
    notProven: 'commit barrier 不是逐边 before/after Readback；Journal flush 不是 per-edge receipt。',
    protectedSemantics: ['nested transaction ownership', 'rollback snapshot recovery', 'same idempotency key investigation for unknown result'],
  },
  {
    id: 'transaction-domain-event-summary-retention',
    path: 'services/domainEventJournal.ts', symbol: 'MAX_DOMAIN_EVENT_RECORDS',
    evidenceClass: 'NO_PER_EDGE_READBACK_OR_TOMBSTONE',
    scope: 'Journal 保留最多 20,000 条事件；以命令记录的参数摘要记载提交信息，事件 status 最终标为 committed/rolled_back。',
    proven: 'Journal 有保留上限并存在截断；持久化失败会令 flush 抛错。',
    notProven: 'Journal 没有统一每条 RelationEdge 的完整 before/after 和 delete tombstone schema。',
    protectedSemantics: ['event absence is not proof of no event', 'command summary is not full payload', 'OUTCOME_UNKNOWN requires authoritative readback'],
  },
  {
    id: 'reader-character-label-query',
    path: 'services/authoritativeRelationshipService.ts', symbol: 'getRelationTypes',
    evidenceClass: 'SOURCE_CONFIRMED_UI_OR_RULE_READER',
    scope: '关系类型查询仅读取 Character.relationships，不从 RelationEdge.tags 回填。',
    proven: '某些领域规则/UI仍以角色侧标签数组为输入。',
    notProven: 'Edge.tags 与 Character.relationships 不可在迁移时简单互相替代。',
    protectedSemantics: ['relationship labels', 'blank draft row preservation'],
  },
  {
    id: 'reader-marriage-exclusivity',
    path: 'domain/relationshipBonusRules.ts', symbol: 'getMarriageExclusivityError',
    evidenceClass: 'SOURCE_CONFIRMED_UI_OR_RULE_READER',
    scope: '婚姻排他校验同时查看 Character.relationships 与 Edge.tags，且按性别/现有配偶设定判定。',
    proven: '两侧事实表达均参与当前结婚资格判断。',
    notProven: '不授予两个字段任一侧单独作为权威源的许可。',
    protectedSemantics: ['male multi-wife', 'female single-husband', 'romance/marriage policy'],
  },
  {
    id: 'reader-skill-teaching',
    path: 'services/abilityService.ts', symbol: 'spouseOrPartner',
    evidenceClass: 'SOURCE_CONFIRMED_UI_OR_RULE_READER',
    scope: '技能传授例外准入读取 Edge.tags 伴侣类标签，并读取 teacher→recipient directed affinity。',
    proven: '标签与方向数值共同影响技能传授门槛。',
    notProven: '不能把所有标签和好感聚合为一个无方向关系强度。',
    protectedSemantics: ['skill teaching qualification', 'directed affinity threshold', 'partner exception'],
  },
  {
    id: 'reader-character-panel',
    path: 'components/CharacterScreen.tsx', symbol: 'AffinitySection',
    evidenceClass: 'SOURCE_CONFIRMED_UI_OR_RULE_READER',
    scope: '若有 met edge，出向好感列表从 Edge 投影；否则回退 Character.affinities；关系标签及入向值仍读取 Character 字段。',
    proven: 'UI 对 edge availability 有 fallback 分支，并允许空 type 编辑行。',
    notProven: 'UI 展示和草稿输入不构成领域事实；空行不是空关系标签事实。',
    protectedSemantics: ['blank type draft rows', 'outgoing/incoming direction', 'zero affinity row presence'],
  },
  {
    id: 'reader-social-graph',
    path: 'components/SocialGraphScreen.tsx', symbol: 'processedData',
    evidenceClass: 'SOURCE_CONFIRMED_UI_OR_RULE_READER',
    scope: '出向列表优先使用 met edges，否则回退 Character.affinities；入向列表结合 edge 与 source Character.affinities。',
    proven: '图 UI 不是单向从单一存储读取的纯投影。',
    notProven: 'UI fallback 不构成事实裁决。',
    protectedSemantics: ['incoming/outgoing affinity', 'met edge visibility gate'],
  },
  {
    id: 'reader-quick-gift',
    path: 'components/InventoryScreen.tsx', symbol: 'senderLinked',
    evidenceClass: 'SOURCE_CONFIRMED_UI_OR_RULE_READER',
    scope: 'quick gift eligibility context uses RelationEdge.met and both Character-side affinity row presence；domain/itemTransferPolicy checks all three. ',
    proven: 'met=true 与双向 link presence 是准入必要条件。',
    notProven: 'goodwill bonus is a separate item transaction side effect, not a relationship label or new acquaintance command.',
    protectedSemantics: ['quick gift eligibility', 'goodwill side effect', 'first acquaintance is not synthesized by gift'],
  },
  {
    id: 'reader-passive-affinity-drift',
    path: 'services/interactionEngine.ts', symbol: 'applyPassiveAffinityDrift',
    evidenceClass: 'SOURCE_CONFIRMED_UI_OR_RULE_READER',
    scope: '被动漂移以符合既有条件的女性角色 Character.affinities 为输入，通过现有公式输出后再由 actionHandler 调用 synchronizeChangedAffinityEdgesFromCharacters。',
    proven: '被动漂移只写角色侧已存在方向值；随后只投影实际变化方向，不覆盖既有 Edge tags/met/sources。',
    notProven: '不可通过改造存储让 Story/Interaction/Cruise 或被动漂移获得另一套独立好感轨。',
    protectedSemantics: ['passive drift formula', 'shared affinity field', 'Story/Interaction/Cruise modes'],
  },
  {
    id: 'reader-ai-context-is-not-fact',
    path: 'services/geminiProvider.ts', symbol: 'updateRules',
    evidenceClass: 'SOURCE_CONFIRMED_UI_OR_RULE_READER',
    scope: 'AI prompt 将关系描述放入上下文并要求输出关系候选；protagonist.affinities 在部分请求中被剥离。',
    proven: '模型文本是上下文/候选生成输入，不是世界关系事实权威。',
    notProven: 'prompt 中的表述不能证明模型每次都遵循或输出了指定内容。',
    protectedSemantics: ['AI proposal is not domain fact', 'prompt behavior unchanged'],
  },
  {
    id: 'reader-relation-store-directed-query-and-dormant-migration',
    path: 'stores/useRelationStore.ts', symbol: 'getDirectedAffinity',
    evidenceClass: 'SOURCE_CONFIRMED_UI_OR_RULE_READER',
    scope: 'getDirectedAffinity 根据姓名与当前 edge.a 槽位映射 aToB/bToA；listFor 仅返回 met=true 的边。migrateFromCharacters 定义在 Store 中，但本轮未发现生产调用者。',
    proven: '方向读取和 UI 可见关系列表存在独立行为；遗留迁移方法仍然存在。',
    notProven: '方法存在不等于迁移已执行；未发现调用不证明任何历史运行都没有调用。',
    protectedSemantics: ['directed affinity slots', 'met visibility filter', 'legacy migration remains dormant and disconnected'],
  },
  {
    id: 'reader-affinity-legacy-duplicate-normalization',
    path: 'domain/affinityRules.ts', symbol: 'normalizeAffinityRecords',
    evidenceClass: 'SOURCE_CONFIRMED_UI_OR_RULE_READER',
    scope: '旧 affinity 同 targetName 重复行按输入顺序 last-row-wins；目标名 trim、数值 clamp、state 重算，track 作为 legacy 输入移除。',
    proven: '这是现存兼容归一化行为，代码注释明确其与旧投影顺序保持兼容。',
    notProven: '该历史兼容策略不构成所有跨来源关系冲突的通用权威裁决规则。',
    protectedSemantics: ['legacy last-row-wins compatibility', 'no average/majority replacement', 'shared Story/Erotic affinity track'],
  },
  {
    id: 'reader-relationship-projection-normalization-and-ordering',
    path: 'domain/relationshipProjection.ts', symbol: 'buildRelationshipPairProjections',
    evidenceClass: 'SOURCE_CONFIRMED_PROJECTION_RECONCILIATION_PATH',
    scope: '使用 localeCompare 排序 pair；affinity 同方向重复赋值由最后迭代项覆盖；relationship type trim、过滤空白并按精确标签去重。renameRelationEdgeEndpoints 则使用默认字符串 sort。',
    proven: '投影和改名边重键使用两种不同端点排序比较器。',
    notProven: '未对所有 Unicode 字符/locale 的生产 UI 行为作穷尽验证；不得因审计发现比较器差异而改写现有 key 规则。',
    protectedSemantics: ['blank relationship draft rows remain Character-side', 'exact current tag normalization', 'direction remapping on rename', 'legacy comparator divergence is not auto-migrated'],
  },
  {
    id: 'reader-protagonist-exclusive-projection-guard',
    path: 'domain/characterPolicyRules.ts', symbol: 'assertCharacterRelationshipProjectionAllowed',
    evidenceClass: 'SOURCE_CONFIRMED_UI_OR_RULE_READER',
    scope: '对受主角专属约束的角色，关系/affinity projection 若指向被禁止对象则拒绝。',
    proven: '角色投影写入前存在明确的既有政策门槛。',
    notProven: '此规则本身不定义所有关系类型或迁移冲突的权威。',
    protectedSemantics: ['female NPC protagonist-exclusive policy', 'existing protagonist exception'],
  },
  {
    id: 'reader-interaction-story-affinity-write',
    path: 'services/interactionEngine.ts', symbol: 'updateAffinitiesFromStory',
    evidenceClass: 'SOURCE_CONFIRMED_UI_OR_RULE_READER',
    scope: 'Story/Interaction/Erotic 对同一 Character.affinities 方向值应用模式 delta；后续通过 synchronizeChangedAffinityEdgesFromCharacters 投影变化方向至 Edge。',
    proven: '模式作用于 delta，不是分别持久化的好感轨；方向投影不改既有 tags/met/sources。',
    notProven: '审计模块不改动好感公式或各模式流程。',
    protectedSemantics: ['shared affinity values', 'existing mode-specific delta calculation', 'passive drift formula'],
  },
  {
    id: 'reader-quick-gift-commit-side-effect',
    path: 'services/itemTransactionService.ts', symbol: 'transferItem',
    evidenceClass: 'SOURCE_CONFIRMED_UI_OR_RULE_READER',
    scope: '转移前与提交事务内部均重新校验 met edge 和双方 affinity 行存在；礼物 goodwill 作为 item.transaction 副作用更新 recipient→sender 方向值及收礼者 Character.affinities。',
    proven: '快速赠送准入和 goodwill 写入均在源码存在，且提交时重新检查关系。',
    notProven: 'goodwill 写入不创建 relationship tag 或初次相识。',
    protectedSemantics: ['quick gift admission', 'commit-time recheck', 'recipient goodwill directed update', 'no acquaintance creation'],
  },
  {
    id: 'reader-quick-gift-domain-predicate',
    path: 'domain/itemTransferPolicy.ts', symbol: 'canQuickGiftBetween',
    evidenceClass: 'SOURCE_CONFIRMED_UI_OR_RULE_READER',
    scope: '必须双方角色可解析且不同、收礼者非 deceased，并同时满足 met/senderLinked/recipientLinked。',
    proven: '纯函数域规则给出 quick-gift 的必要关系条件。',
    notProven: '不能把单独 met 或单方向 affinity 行解释为足够条件。',
    protectedSemantics: ['quick gift admission', 'deceased recipient denial', 'mutual link presence'],
  },
  {
    id: 'reader-game-screen-affinity-ranking',
    path: 'components/GameScreen.tsx', symbol: 'protagonist?.affinities.find',
    evidenceClass: 'SOURCE_CONFIRMED_UI_OR_RULE_READER',
    scope: '主界面部分角色排序读取 protagonist.affinities 的对应方向值。',
    proven: '即使其他界面优先读取 met edge，仍有 UI 直接读 Character affinity 的用例。',
    notProven: 'UI 排序不是领域权威裁决。',
    protectedSemantics: ['existing protagonist affinity sorting', 'no UI redesign'],
  },
  {
    id: 'reader-erotic-ai-context',
    path: 'services/aiService.ts', symbol: 'updateEroticStatusCard',
    evidenceClass: 'SOURCE_CONFIRMED_UI_OR_RULE_READER',
    scope: '情爱状态卡 prompt 将 Character.relationships 作为上下文文本输入模型。',
    proven: '角色关系标签参与 AI 上下文构造。',
    notProven: 'AI prompt/返回值不具备关系 Store 的事实权威。',
    protectedSemantics: ['existing adult-content context', 'AI output validation remains unchanged'],
  },
  {
    id: 'reader-manual-character-sheet-relationship-editor',
    path: 'components/CharacterScreen.tsx', symbol: 'AffinitySection / startRelationshipEditor / saveRelationshipEditor / syncRelationshipPair',
    evidenceClass: 'SOURCE_CONFIRMED_MANUAL_EDITOR_PATH',
    scope: "角色详情页在受控编辑器状态中暂存空简称（type: 空字符串），保存前不会写入 Character.relationships；玩家确认简称后统一调用 syncRelationshipPair 同步双方关系行与 RelationEdge 标签。",
    proven: '空白简称仅存在于受控编辑器草稿状态，不是已确认关系类型；人工保存/删除均触发既有关系服务同步路径。',
    notProven: '单独添加空白行不证明对应 RelationEdge 已创建，也不表示空标签是有效关系类型。',
    protectedSemantics: ['blank relationship editor state remains draft-only', 'manual label edits keep the existing pair writer', 'do not persist or auto-confirm empty relationship types'],
  },
  {
    id: 'reader-narrative-ai-update-excludes-relationship-fields',
    path: 'services/actionHandler.ts', symbol: 'mergeAiCharacterUpdate / processNarrativeAction',
    evidenceClass: 'SOURCE_CONFIRMED_UI_OR_RULE_READER',
    scope: 'Erotic/Interaction 分支的主角更新经过 mergeAiCharacterUpdate；该 merge 明确跳过 affinities/relationships。Story 与 Cruise 分支则通过 ActionProposal，仅允许 description、personalityTraitsText、motivation 三类 profile patch。',
    proven: '这三条普通叙事更新路径均不允许直接以 AI 完整返回对象覆盖关系/好感数组。',
    notProven: '保护仅覆盖本 inventory 指定的 Narrative/Interaction/Cruise 分支；adjudication、simulation、NPC forge/upsert 等专用入口另行审计。',
    protectedSemantics: ['shared Story/Erotic affinity flow', 'Interaction merge excludes affinity/relationship arrays', 'Story/Cruise ActionProposal profile allowlist excludes relation fields', 'preserve dedicated relationship processing'],
  },
  {
    id: 'reader-action-proposal-profile-field-allowlist',
    path: 'domain/actionProposal.ts', symbol: 'CharacterProfilePatch / createNarrativeActionProposal / validateActionProposal',
    evidenceClass: 'SOURCE_CONFIRMED_UI_OR_RULE_READER',
    scope: 'Story 与 Cruise 将旧 AI 返回适配成 ActionProposal；CharacterProfilePatch 和 validateActionProposal 只允许 description、personalityTraitsText、motivation，不允许 affinities/relationships。',
    proven: '普通叙事与巡航 profile patch 在类型和运行时验证两层都限制为文本资料字段。',
    notProven: '该 allowlist 不约束其他专用 AI 领域命令，也不证明任一具体叙事响应的真实性。',
    protectedSemantics: ['Story narrative proposal boundary', 'Cruise proposal boundary', 'relationship fields excluded from profile patch'],
  },
  {
    id: 'reader-ai-profile-refresh-excludes-relationship-fields',
    path: 'services/actionHandler.ts', symbol: 'updateCharacterInfo',
    evidenceClass: 'SOURCE_CONFIRMED_UI_OR_RULE_READER',
    scope: 'AI 人物资料刷新只构造 description、personalityTraitsText、preferences 三类文本更新，再调用 updateCharacterAuthoritatively；不把模型响应作为完整 Character 覆盖。',
    proven: '此资料刷新路径不写 affinities/relationships。',
    notProven: '它不能证明其他 AI 生成完整角色或关系裁决入口同样不携带关系字段。',
    protectedSemantics: ['text-only AI profile refresh', 'existing Character identity/version check', 'no relationship field overwrite'],
  },
  {
    id: 'reader-ai-compatible-provider-context',
    path: 'services/openAICompatibleProvider.ts', symbol: 'updateRules',
    evidenceClass: 'SOURCE_CONFIRMED_UI_OR_RULE_READER',
    scope: 'OpenAI-compatible provider 的角色更新提示允许将剧情中确立的新社会关系写入候选 protagonist.relationships。',
    proven: '另一 Provider 路径存在相同的候选关系字段输入/输出契约。',
    notProven: '提示要求不证明模型输出已被游戏接受或真实提交。',
    protectedSemantics: ['provider prompt unchanged', 'candidate output is not committed world fact'],
  },
  {
    id: 'reader-save-bundle-normalization-is-preflight-only',
    path: 'domain/saveBundlePreflight.ts', symbol: 'normalizeRelationEdges',
    evidenceClass: 'SOURCE_CONFIRMED_CHARACTER_HYDRATION_PATH',
    scope: '存档包 preflight 会独立归一化 ECS Character affinities 与 Relation Store edges；preflight 不等于真实旧存档 hydrate/commit。',
    proven: '导入验证同时触及两份关系表达。',
    notProven: '没有真实旧存档样本时，不能证明历史 schema 的完整兼容性或实际跨 key 原子恢复。',
    protectedSemantics: ['save import preflight remains non-destructive before approval', 'legacy relation key unchanged'],
  },
  {
    id: 'reader-legacy-sync-module-not-connected',
    path: 'services/relationshipSync.ts', symbol: 'syncProtagonistRelations / removeAffinityPair',
    evidenceClass: 'LEGACY_DORMANT_NOT_CONNECTED',
    scope: '模块保留直接操作两侧 Character 关系行并更新 RelationEdge 的旧同步函数；在当前源树中未发现生产 import/call path。',
    proven: '旧同步实现仍在代码库中。',
    notProven: '本轮搜索没有发现调用，不足以证明历史运行时绝无动态/外部入口。',
    protectedSemantics: ['do not delete or reconnect legacy module', 'no change to old call semantics'],
  },
] as const);

export const RELATIONSHIP_IDENTITY_LINEAGE_DRAFT = deepFreeze({
  version: '20.61.6',
  status: 'DRAFT_NOT_EXECUTABLE',
  migrationAuthorized: false,
  relationIdMintingAuthorized: false,
  productionIntegration: 'NONE',
  proposedIdentityInvariants: [
    '关系端点必须绑定稳定 CharacterId；显示名称只作为读写兼容期投影，不进入身份键。',
    'RelationId 的唯一性必须限定在明确的 WorldId + ResetEpoch 或等价不可混淆的世界命名空间内；当前代码尚未证明该命名空间已具备。',
    '重命名只改变展示名映射；只有在同一世界 epoch 且两端 CharacterId 均稳定时，才可提出关系端点连续性候选。',
    '永久 purge 应使涉及被清除 CharacterId 的活跃关系终止，并要求逐边 tombstone；死亡保留不是 purge。',
    '清除后即使复用相同显示名，只要 CharacterId 不同，就必须形成新的关系谱系候选，不能复活旧边。',
    'aToB/bToA 应绑定明确端点身份，而不是绑定当前按名称排序的 a/b 槽位；任何重排都必须按 CharacterId 重新映射方向值。',
    '当前 key/rename 使用默认字符串 sort，而 pair projection 使用 localeCompare；不得在未设计存档兼容与方向映射前统一比较器。',
    'sources 短标签不得替代 sourceEventId/causation/correlation/provenance；met 不得替代相识历史事件。',
    'validFrom/validTo、status、relationVersion 和 event provenance 需要来源证据；没有记录不能自动补出历史时间或生命周期状态。',
  ],
  unresolvedDesignDecisions: [
    '当前 RelationEdge 是每个无序姓名对的聚合容器，包含双向好感、多个 tags、met 和 sources；路线图/补充卷的 WorldRelation 则是带单一 relationType、方向与生命周期的一等关系对象。两者不是天然一对一映射。',
    '必须决定未来稳定 ID 对应 pair aggregate、单一 typed relation，还是两层对象（Pair/Relation）；不能通过把现有 tags 数组每项随意分配 ID 来隐式决定。',
    '一个关系标签被替换/新增/删除，是修改同一 relation、结束旧 relation 并新建，还是 pair 上的集合属性变化，必须按关系类型语义逐类裁决。',
    'WorldId / ResetEpoch 是否作为持久化根、世界重置后是否新建 epoch，以及旧世界历史是否保留，尚未在当前生产存档结构中完成验证。',
    '主角死亡后的新一轮是否继承、重建或隔离关系，不能沿用 world.reset 规则，必须先追踪实际新一轮调用链和设计意图。',
    '同一对角色在关系结束后重新建立关系，是复用 relationId 的新版本还是新 relationId，尚未获得领域规则审批。',
    '关系从一对角色综合容器迁移到多 typed relations 时，如何保留非对称 affinity、未命名/空白草稿行、重复标签及 UI 编辑状态，尚未确定。',
    '旧 affinity 重复行 last-row-wins 是现行兼容规则；未来迁移必须先区分同一输入数组内的兼容归一化与跨持久化来源的事实冲突，不能扩大为通用 last-write-wins。',
  ],
  currentCodeGaps: [
    'RelationEdge.id 以排序显示名和 :: 连接；edge.a/edge.b 不保存 CharacterId。',
    'Character 与 RelationEdge 使用独立 persist key；当前没有一个跨二者的统一持久化原子容器。',
    'DomainEvent Journal 最多保留 20,000 条记录；命令摘要不是完整 Character payload。',
    '现有 Journal 没有统一逐 edge before/after 快照和删除 tombstone。',
    '关系投影 orphan cleanup 根据当前 active display names 删除边；这不等同于有历史依据的关系终止事件。',
    '没有真实脱敏存档 fixture，旧档 RelationId/lineage 兼容性未建立。',
  ],
  requiredBeforeImplementation: [
    '冻结真实脱敏存档的原始 SHA-256、来源、游戏版本、脱敏说明和完整性清单；若无真实样本，则仅限 synthetic contract tests。',
    '明确 Pair 与 typed relation 的基数映射、唯一性作用域、端点方向、关系版本和终止/重建语义。',
    '建立 per-edge event/projection contract，至少包含 before/after、端点 CharacterId、relation identity/version、causation/source、transaction/idempotency、tombstone、commit status 和 Readback。',
    '证明世界重置、主角新一轮、永久 purge、普通死亡和改名的差异化语义。',
    '通过真实存档 differential migration、幂等、回滚、重放、未知结果和独立 Readback 验证；之后才讨论唯一权威切换。',
  ],
  prohibitedUntilApproval: [
    '不新增生产 Relation Store，不改 RelationEdge key 或字段，不 mint RelationId，不改 CharacterId。',
    '不改变 Character.affinities、Character.relationships、Edge.tags、met、sources 的写入/读取、归一化或投影规则。',
    '不自动清除重复行、空白草稿行、重复标签或 orphan relation 历史。',
    '不改变婚姻/多配偶、主角专属、相识、quick gift、好感漂移、NPC death/purge、world reset、新一轮和 rename 玩法。',
    '不把 Journal 缺席、sources 标签、摘要字段或 UI 当前展示作为否定历史证据。',
  ],
});

export const RELATIONSHIP_LIFECYCLE_READBACK_GATES = deepFreeze({
  version: '20.61.6',
  currentProductionReadback: 'NOT_ESTABLISHED_PER_EDGE',
  currentProductionTombstones: 'NOT_ESTABLISHED_PER_EDGE',
  transactionCommitBarrier: 'STORE_FLUSH_AND_JOURNAL_STATUS',
  journalRetentionLimit: 20_000,
  minimumFutureProofBundle: [
    'worldId/resetEpoch',
    'relationId + relationVersion',
    'sourceCharacterId + targetCharacterId',
    'relationType + direction semantics',
    'validFrom + validTo + lifecycle status',
    'before/after edge or typed-relation state hash and snapshot refs',
    'commandId + idempotencyKey + transactionId + eventId',
    'causationId + sourceEventId + provenance',
    'explicit delete tombstone for ended/purged relation',
    'committed/rolled_back transaction marker',
    'independent authoritative Readback and projection consistency result',
  ],
  noBlindRetryAfterUnknown: true,
  noCommitClaimFromCommandSummaryOnly: true,
  syntheticHelpersAreProductionAdapters: false,
});

export const RELATIONSHIP_LIFECYCLE_AUTHORITY_GUARANTEES = deepFreeze({
  version: '20.61.6',
  productionIntegration: 'NONE',
  readsLiveStores: false,
  writesLiveStores: false,
  persistsData: false,
  emitsCommandsOrEvents: false,
  mintsRelationIds: false,
  rewritesRelationEdgeKeys: false,
  changesSaveSchema: false,
  changesGameplayRules: false,
  executesMigration: false,
  authorizesMigration: false,
  claimsRealSaveCompatibility: false,
  unresolvedRelationIdentityMapping: true,
  perEdgeReadbackEstablished: false,
  perEdgeDeletionTombstoneEstablished: false,
});
