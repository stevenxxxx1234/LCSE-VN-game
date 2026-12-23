/**
 * V20.61.7 relationship cardinality / type semantics readiness.
 *
 * This is a source-backed, read-only architecture proposal. It is not a live
 * relation repository, tag normalizer, ID allocator, migration runner, Store
 * adapter, command handler, or gameplay-rule implementation.
 */

export type RelationshipCardinalityModel =
  | 'PAIR_AGGREGATE_ONLY'
  | 'TYPED_RELATION_ONLY'
  | 'PAIR_PLUS_TYPED_RELATIONS';

export type RelationshipCardinalityDecisionStatus = 'CANDIDATE_NOT_APPROVED';

export interface RelationshipCardinalityEvidenceRow {
  readonly field: string;
  readonly currentRepresentation: string;
  readonly currentMeaning: string;
  readonly candidatePlacement: 'PAIR_AGGREGATE' | 'LEGACY_SOURCE_ANNOTATION' | 'TYPED_RELATION_CANDIDATE_INPUT' | 'SOURCE_OBSERVATION' | 'UNRESOLVED';
  readonly lossRisk: string;
  readonly sourceReaders: readonly string[];
}

export interface RelationshipTypePredicateEvidence {
  readonly id: string;
  readonly source: string;
  readonly predicate: string;
  readonly normalization: string;
  readonly meaning: string;
  readonly policy: string;
  readonly evidenceLimit: string;
}

export const RELATIONSHIP_CARDINALITY_DECISION = deepFreeze({
  version: '20.61.7',
  status: 'CANDIDATE_NOT_APPROVED' as RelationshipCardinalityDecisionStatus,
  currentRuntimeModel: 'ONE_NAME_KEYED_PAIR_EDGE_WITH_DIRECTED_VALUES_AND_TAG_SET',
  recommendedCandidate: 'PAIR_PLUS_TYPED_RELATIONS' as RelationshipCardinalityModel,
  authorization: {
    relationIdMintingAllowed: false,
    productionWriteAllowed: false,
    saveSchemaChangeAllowed: false,
    authoritySwitchAllowed: false,
    realSaveCompatibilityClaimed: false,
  },
  rationale: [
    'aToB/bToA、met 和 sources 当前描述无序角色对上的共享状态；它们不能自然地复制到每个关系标签实例上。',
    '同一角色对可同时具有多个自由字符串关系标签；标签的新增、删除和生命周期需要独立表达。',
    'PairAggregate + 0..N TypedRelation 能同时表达 pair 级好感/相识与每个关系事实的类型、方向、有效期和事件来源。',
    '该模型只是目标架构候选；当前数据不能证明历史标签的方向、关系实例基数、起止时间或独立来源事件。',
  ],
  modelComparison: [
    {
      model: 'PAIR_AGGREGATE_ONLY',
      cardinality: '每个无序 Character 对一个聚合对象；关系标签仍是集合字段。',
      fit: '可直接承载当前双向好感、met、sources 和多个 tags。',
      limitation: '无法给单个标签建立独立 relationId、方向、生命周期、关系版本和删除 tombstone。',
      migrationRisk: '若直接沿用该模型，目标架构中的每条一等关系仍被压成 pair 上的标签。',
    },
    {
      model: 'TYPED_RELATION_ONLY',
      cardinality: '每个类型关系事实一个对象；同一对象对可有多个关系对象。',
      fit: '适合表达关系类型、方向、有效时间、状态、来源事件和关系版本。',
      limitation: '当前 met-only / affinity-only pair 在没有标签时也是真实存在的社交状态；仅 typed rows 无法自然承载该状态。',
      migrationRisk: '把 met、双向好感和 sources 强行复制到每条 typed relation 会制造重复事实，并可能令无标签 pair 消失。',
    },
    {
      model: 'PAIR_PLUS_TYPED_RELATIONS',
      cardinality: '一个 PairAggregate 对应 0..N 个 TypedRelation；每个 TypedRelation 有独立身份候选和生命周期。',
      fit: 'Pair 层保留双向好感、相识和 pair 级上下文；TypedRelation 层承载有类型的关系事实。',
      limitation: '必须先裁决 Character 双侧关系行与 Edge.tags 的来源冲突、方向语义、重复行和标签分类。',
      migrationRisk: '不能从 tag 字符串或当前投影自动 mint RelationId、补写 validFrom/validTo 或推导历史 provenance。',
    },
  ],
  proposedCardinality: {
    pairAggregate: {
      uniquenessCandidate: 'WorldId + ResetEpoch + unordered pair of stable CharacterIds',
      pairLevelFacts: ['directedAffinityFromFirstToSecond', 'directedAffinityFromSecondToFirst', 'met'],
      legacyAnnotations: ['RelationEdge.sources short labels; retain as source observations until their semantics are proven'],
      relationCollection: '0..N TypedRelation references',
    },
    typedRelation: {
      identityCandidate: '独立 RelationId；当前不分配、不生成',
      endpointCandidate: '稳定 sourceCharacterId / targetCharacterId；若关系语义无方向，显式记录 undirected',
      typeCandidate: '保留 rawType 字符串；semanticType 需要单独版本化规则分类，不覆盖 rawType',
      lifecycleCandidate: ['status', 'validFrom', 'validTo', 'relationVersion', 'sourceEventId', 'provenance'],
      uniqueness: '同一 pair 可有多个 typed relations；同一 rawType 的历史重建基数未获规则批准，不加唯一性猜测。',
    },
  },
  fieldMatrix: [
    {
      field: 'directed affinity',
      currentRepresentation: 'Character.affinities rows and RelationEdge.aToB/bToA',
      currentMeaning: '同一角色对的两个独立有向数值；Story/Interaction/Erotic 共享数值，不按标签拆轨。',
      candidatePlacement: 'PAIR_AGGREGATE',
      lossRisk: '按每个 TypedRelation 复制将造成重复数值或多条关系之间数值不一致。',
      sourceReaders: ['stores/useRelationStore.ts:getDirectedAffinity/setAffinity', 'domain/affinityRules.ts', 'components/CharacterScreen.tsx', 'components/SocialGraphScreen.tsx', 'services/itemTransactionService.ts'],
    },
    {
      field: 'met',
      currentRepresentation: 'RelationEdge.met',
      currentMeaning: '角色对的相识状态；可由 markCharactersAsMet 建立，和零值 affinity row presence 分开。',
      candidatePlacement: 'PAIR_AGGREGATE',
      lossRisk: '不能从关系标签是否存在、好感是否大于零或 quick-gift 副作用推导。',
      sourceReaders: ['stores/useRelationStore.ts:listFor/upsertEdge', 'services/authoritativeRelationshipService.ts:markCharactersAsMet', 'services/itemTransactionService.ts:transferItem'],
    },
    {
      field: 'sources',
      currentRepresentation: 'RelationEdge.sources string[]',
      currentMeaning: '短来源标签集合；upsert 会合并标签，不是 eventId、causationId 或完整 provenance。',
      candidatePlacement: 'LEGACY_SOURCE_ANNOTATION',
      lossRisk: '只保留为旧 pair 级来源注记；不得冒充每个 TypedRelation 的来源事件，也不得将其拆成因果链。',
      sourceReaders: ['stores/useRelationStore.ts:upsertEdge/setTags/mark met'],
    },
    {
      field: 'tags',
      currentRepresentation: 'RelationEdge.tags string[]',
      currentMeaning: 'pair 级自由字符串集合；正式写入 trim、过滤空字符串并精确去重。最多 32 个唯一标签；超过上限 fail-closed 拒绝整次写入，不截断。Story/NPC 候选最多 64 条原始输入，按无序人物对分组后预检现有标签 + 新标签容量；单个人物对超限整批拒绝，不部分写入。新婚姻候选冲突时只拒绝该婚姻候选，避免批处理误扩大婚姻排他范围；若已有冲突婚姻标签，保持原 pair writer 对该人物对所有更新的拒绝语义。',
      candidatePlacement: 'TYPED_RELATION_CANDIDATE_INPUT',
      lossRisk: 'Edge.tags 是 pair 级集合，不是已证实的一标签一实例关系；已丢失重复数量和 Character 行来源方向，不能直接按数组索引生成历史 RelationId。',
      sourceReaders: ['domain/relationshipPresentation.ts:normalizeRelationshipTypeLabels/validateRelationshipProposals/groupRelationshipProposalsByPair/buildRelationshipProposalWritePlan', 'services/authoritativeRelationshipService.ts:syncRelationshipPair/applyGeneratedRelationshipCandidatesForCharacter', 'services/actionHandler.ts:applyNarrativeRelationshipChanges/initial no-template opening', 'domain/relationshipProjection.ts:buildRelationshipPairProjections', 'domain/relationshipBonusRules.ts', 'services/abilityService.ts'],
    },
    {
      field: 'Character.relationships rows',
      currentRepresentation: 'Character.relationships: { with, type }[]',
      currentMeaning: '附着在某个 Character 上的有向观察行；当前部分写入路径会将相同标签镜像到双方。',
      candidatePlacement: 'SOURCE_OBSERVATION',
      lossRisk: '双侧标签不一致可能是方向语义差异、旧数据或冲突；不可无证据地镜像、合并或删除重复行。',
      sourceReaders: ['services/authoritativeRelationshipService.ts:getRelationTypes', 'domain/relationshipBonusRules.ts:getMarriageExclusivityError', 'components/CharacterScreen.tsx:AffinitySection/CharacterDetailView', 'domain/characterPolicyRules.ts'],
    },
    {
      field: 'relation lifecycle / validity',
      currentRepresentation: 'Not present on RelationEdge',
      currentMeaning: '当前 removeEdge 删除整个 pair edge；没有每个标签的 status/validFrom/validTo/version。',
      candidatePlacement: 'UNRESOLVED',
      lossRisk: '从当前活跃标签不能重建历史开始时间、结束时间或同类关系的多次 episode。',
      sourceReaders: ['services/authoritativeRelationshipService.ts:removeAffinityPair / synchronizeRelationEdgesFromCharacters (world.initialize bootstrap only) / synchronizeChangedAffinityEdgesFromCharacters (runtime changed directions only)', 'services/characterLifecycle.ts:purgeCharacterCompletely / pruneOrphanedRelationEdgesAfterCharacterRemoval'],
    },
  ] satisfies readonly RelationshipCardinalityEvidenceRow[],
  protectedGameplay: [
    'Story / Interaction / Cruise 双模式分派及共享 affinity 不变。',
    '婚姻规则保持男性可多妻、女性限一夫；同一 pair 可以更新/确认现有婚姻。',
    '主角专属清理仍只针对被保护的女性 NPC 与非主角男性 NPC 的既有规则范围。',
    'quick gift 仍要求 met 与双向 affinity row presence；goodwill 仍是 item.transaction 的接收者对赠礼者方向副作用。',
    'skill teaching 仍按 partner tag 或教师对接收者方向的 affinity 阈值判断。',
  ],
});

export const RELATIONSHIP_TYPE_PREDICATE_INVENTORY: readonly RelationshipTypePredicateEvidence[] = deepFreeze([
  {
    id: 'MARRIAGE_EXCLUSIVITY',
    source: 'domain/relationshipBonusRules.ts:isMarriageRelationshipType/getMarriageExclusivityError',
    predicate: '/夫妻|配偶|妻子|丈夫|婚姻|结婚|正妻|夫君/u; substring RegExp.test',
    normalization: '该 predicate 对单个 type 使用 String(value || "").normalize("NFKC").trim()；标签本身不被改写。',
    meaning: '命中婚姻标签后检查异性婚姻资格及女性角色是否已与其他男性角色结婚。',
    policy: '男性可有多位妻子；女性至多一位男性配偶；同一对可更新/确认；非男女组合返回不允许。',
    evidenceLimit: '不是封闭 relationType enum；自由字符串包含匹配词即可命中，当前不记录婚姻实例的方向/期限。',
  },
  {
    id: 'ROMANTIC_INITIAL_AFFINITY_BONUS',
    source: 'domain/relationshipBonusRules.ts:getInitialAffinityBonusFromRelationTypes',
    predicate: '/男女朋友|男朋友|女朋友|情侣|恋人|情人|情爱关系|恋爱关系|性伴侣|性爱关系|性关系|床伴|炮友|性奴/u',
    normalization: 'NFKC + trim 后，将非空标签连接为字符串，再执行 substring RegExp.test。',
    meaning: '浪漫/性关系标签提供初始好感类别加成 +10。',
    policy: '婚姻 +20 优先；浪漫/性关系 +10；亲属 +10；普通社会关系 +0；类别不叠加求和。',
    evidenceLimit: '这只是初始好感类别规则，不是浪漫关系唯一性或有效期规则。',
  },
  {
    id: 'KINSHIP_INITIAL_AFFINITY_BONUS',
    source: 'domain/relationshipBonusRules.ts:getInitialAffinityBonusFromRelationTypes',
    predicate: '/亲属|亲戚|家属|家人|亲人|母亲|母子|母女|母|父亲|父子|父女|父|儿子|女儿|子女|兄弟|姐妹|哥哥|姐姐|弟弟|妹妹|兄|弟|姐|妹|叔叔|伯伯|舅舅|姑姑|姨妈|侄子|侄女|外甥|外甥女|养父|养母|养子|养女|继父|继母|继子|继女/u',
    normalization: 'NFKC + trim 后，将非空标签连接为字符串，再执行 substring RegExp.test。',
    meaning: '亲属标签提供初始好感类别加成 +10。',
    policy: '不改变现有标签，也不从该 bonus 推导婚姻/恋爱/好友权限。',
    evidenceLimit: '此规则不是亲属图谱验证器，也不定义亲属方向、禁婚范围或世代约束。',
  },
  {
    id: 'ABILITY_TEACHING_PARTNER_GATE',
    source: 'services/abilityService.ts:teachAbility',
    predicate: '/夫妻|配偶|伴侣|情人|男友|女友/u over RelationEdge.tags',
    normalization: '当前调用点直接对 edge.tags 中原始字符串执行 RegExp.test；未先执行 NFKC。',
    meaning: '命中配偶/伴侣标签时可通过此社交门槛；否则要求教师→接收者 directed affinity >= 60。',
    policy: '提交事务内重新检查同一条件；不以该标签自动提升好感数值。',
    evidenceLimit: '没有发现该门槛把 met、好友标签或亲属标签作为替代条件。',
  },
  {
    id: 'FRIENDSHIP_LABEL',
    source: 'components/CharacterScreen.tsx / services/authoritativeRelationshipService.ts',
    predicate: '用户或 AI 可提供任意非空关系类型字符串；未发现独立的 FRIENDSHIP enum/predicate。',
    normalization: '正式 sync trim + exact-string Set 去重；Character 面板显示原始非空文本。',
    meaning: '“朋友”等普通社会关系可作为标签保存/显示；初始好感类别 bonus 为 0。',
    policy: '未发现独立好友排他、数量、方向或生命周期裁决。',
    evidenceLimit: '没有发现专用谓词不等于玩家文本中不存在其他社会语义；不可将自由字符串封闭化。',
  },
  {
    id: 'TEMPLATE_RELATION_TEXT_HEURISTIC',
    source: 'services/templateApplier.ts:isProtagonistRelationText',
    predicate: '对模板 relationToProtagonist 自然语言做关键词排除/命中，并允许短文本长度 <= 12 作为候选。',
    normalization: 'trim 后执行普通正则子串匹配；不是受控 relationType canonicalizer。',
    meaning: '判断模板中的关系描述是否明显指向主角，避免把母女、姐妹、成员、弟子等纯 NPC 间/组织身份错误写成主角关系。',
    policy: '这是模板内容导入启发式，不是实时婚姻、恋爱、亲属或好友领域裁决。',
    evidenceLimit: '关键词命中只决定模板候选写入范围，不证明世界中已成立关系，也不建立独立关系实例身份。',
  },
  {
    id: 'AI_RELATION_TYPE_FREE_STRING_SCHEMA',
    source: 'services/geminiProvider.ts / services/openAICompatibleProvider.ts Character schema and prompt',
    predicate: 'relationships[].type is a string; examples include 夫妻、情人、养母; no closed enum observed.',
    normalization: 'Provider output is candidate payload; downstream domain service applies its own rules and writes.',
    meaning: 'AI can propose free-form relationship labels and contextual relationship rows.',
    policy: 'AI schema/prompt does not authorize a relation or bypass Character policy, marriage exclusivity, transaction and readback.',
    evidenceLimit: 'Examples and prompt instructions are not domain rule registry entries or proof that every generated label is semantically valid.',
  },
]);

export interface LegacyRelationEdgeDirectionInput {
  readonly a: string;
  readonly b: string;
  readonly aToB: number;
  readonly bToA: number;
}

export interface StableCharacterNameIdentity {
  readonly name: string;
  readonly characterId: string;
}

export type LegacyDirectionMappingStatus = 'MAPPED_BY_CHARACTER_ID' | 'UNKNOWN' | 'CONFLICT';

export interface LegacyDirectionMappingAssessment {
  readonly status: LegacyDirectionMappingStatus;
  readonly canonicalEndpointCharacterIds?: readonly [string, string];
  readonly firstIdToSecondIdAffinity?: number;
  readonly secondIdToFirstIdAffinity?: number;
  readonly worldScope: 'NOT_RESOLVED';
  readonly relationIdMintAllowed: false;
  readonly productionWriteAllowed: false;
  readonly reasons: readonly string[];
}

/**
 * Candidate-only mapping of legacy name-oriented values onto stable CharacterIds.
 * Uses exact endpoint-name observations and locale-independent ID ordering.
 * It does not create a pair ID / RelationId or alter a persisted edge.
 */
export function mapLegacyDirectedAffinityByCharacterId(
  edge: LegacyRelationEdgeDirectionInput,
  characters: readonly StableCharacterNameIdentity[],
): LegacyDirectionMappingAssessment {
  if (!edge || typeof edge.a !== 'string' || !edge.a.trim()
    || typeof edge.b !== 'string' || !edge.b.trim()
    || edge.a === edge.b) {
    return mappingResult('UNKNOWN', ['旧边缺少两个不同的非空端点名称。']);
  }
  if (edge.a.includes('::') || edge.b.includes('::')) {
    return mappingResult('CONFLICT', ['端点含旧键保留分隔符“::”；当前姓名键不能无歧义表示此 pair。']);
  }
  if (!Number.isFinite(edge.aToB) || !Number.isFinite(edge.bToA)
    || edge.aToB < -100 || edge.aToB > 100 || edge.bToA < -100 || edge.bToA > 100) {
    return mappingResult('CONFLICT', ['旧边方向数值不是 -100 至 100 内的有限数值。']);
  }

  const aMatches = characters.filter(row => row?.name === edge.a);
  const bMatches = characters.filter(row => row?.name === edge.b);
  if (aMatches.length > 1 || bMatches.length > 1) {
    return mappingResult('CONFLICT', ['旧端点名称在输入身份快照中不唯一；禁止按首条或末条选取角色。']);
  }
  if (aMatches.length !== 1 || bMatches.length !== 1) {
    return mappingResult('UNKNOWN', ['旧端点名称未能分别解析为唯一 Character 身份。']);
  }
  const aId = String(aMatches[0].characterId || '').trim();
  const bId = String(bMatches[0].characterId || '').trim();
  if (!aId || !bId) return mappingResult('UNKNOWN', ['至少一个端点没有稳定 CharacterId。']);
  if (aId === bId) return mappingResult('CONFLICT', ['两个不同显示名称解析到同一 CharacterId；端点身份发生冲突。']);

  const firstIsA = compareStableIds(aId, bId) < 0;
  return deepFreeze({
    status: 'MAPPED_BY_CHARACTER_ID',
    canonicalEndpointCharacterIds: firstIsA ? [aId, bId] as const : [bId, aId] as const,
    firstIdToSecondIdAffinity: firstIsA ? edge.aToB : edge.bToA,
    secondIdToFirstIdAffinity: firstIsA ? edge.bToA : edge.aToB,
    worldScope: 'NOT_RESOLVED',
    relationIdMintAllowed: false,
    productionWriteAllowed: false,
    reasons: [
      '两个旧名称均精确映射到唯一稳定 CharacterId；方向值已按 CharacterId 字典序重排，而不是沿用旧 a/b 槽位。',
      'WorldId/ResetEpoch 尚未确立；该映射不能构成持久化 PairId 或 RelationId，也不能授权生产改写。',
    ],
  });
}

function compareStableIds(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

function mappingResult(status: LegacyDirectionMappingStatus, reasons: readonly string[]): LegacyDirectionMappingAssessment {
  return deepFreeze({
    status,
    worldScope: 'NOT_RESOLVED',
    relationIdMintAllowed: false,
    productionWriteAllowed: false,
    reasons: [...reasons],
  });
}

function deepFreeze<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value as Record<string, unknown>)) deepFreeze(child);
  }
  return value;
}
