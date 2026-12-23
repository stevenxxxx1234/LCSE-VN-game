/**
 * V20.65.70 — bridge the real profession.hire read-only adapter capture into the
 * shared, trusted domain-operation calculation kernel. This module only translates
 * frozen evidence and scope metadata; it never executes a hire or writes a Store.
 */
import type { GoalVerdict } from '../goalContract';
import type { ProfessionHireAdapterShadowCapture, ProfessionHireShadowEvaluation } from './professionHireShadow';
import { PROFESSION_HIRE_DOMAIN_OPERATION_CONTRACT } from './domainOperationRegistry';
import { evaluateTrustedDomainOperationShadow, type DomainOperationShadowReport } from './domainOperationKernel';
import type { StructuralComputationInput, StructuralDimension, StructuralOperationContract } from './structuralComputation';
import type { MetaLogicContext, MetaLogicDimension, MetaLogicObligation } from './metaLogic';
import type { DomainOperationObligationEvidence } from './domainOperationKernel';

export interface ProfessionHireUnifiedDomainShadow {
  readonly report: DomainOperationShadowReport;
  readonly captureFingerprint: string;
  readonly sourceFingerprint: string;
  readonly mappedPId: number;
  readonly mappedPExec: number;
  readonly deferredPTask: readonly string[];
  readonly relationEvidence: readonly string[];
  readonly noMutation: true;
}

const ALL_STRUCTURAL_DIMENSIONS: readonly StructuralDimension[] = [
  'IDENTITY', 'CORE_ELEMENTS', 'ATTRIBUTES', 'RELATIONS', 'TEMPORAL', 'ENVIRONMENT',
];
const ALL_META_DIMENSIONS: readonly MetaLogicDimension[] = [
  'IDENTITY', 'RELATION', 'CONSTRAINT', 'EVIDENCE', 'TARGET', 'RESULT_CORRESPONDENCE',
];

function conjunction(values: readonly GoalVerdict[]): GoalVerdict {
  if (values.includes('CONFLICT')) return 'CONFLICT';
  if (values.includes('FALSE')) return 'FALSE';
  if (values.includes('UNKNOWN')) return 'UNKNOWN';
  return 'TRUE';
}

function unique(values: readonly string[]): string[] {
  return [...new Set(values)];
}

function evidenceForPredicate(capture: ProfessionHireAdapterShadowCapture, predicateRef: string): string[] {
  return capture.prepared.evidenceGraph.nodes
    .filter(node => node.predicateRefId === predicateRef && node.resolvesPredicate === true
      && (node.trust === 'AUTHORITATIVE' || node.trust === 'DETERMINISTIC_DERIVED'))
    .map(node => node.evidenceId);
}

function identityVerdictFor(
  capture: ProfessionHireAdapterShadowCapture,
  evaluation: ProfessionHireShadowEvaluation,
  obligationRef: string,
): { verdict: GoalVerdict; evidenceRefs: string[] } {
  const observation = evaluation.predicateObservations.find(row => row.predicateId === obligationRef && row.group === 'P_ID');
  const evidenceRefs = evidenceForPredicate(capture, obligationRef);
  if (!observation || observation.status !== 'EVALUATED' || evidenceRefs.length === 0) {
    return { verdict: 'UNKNOWN', evidenceRefs: [] };
  }
  return { verdict: observation.satisfactionVerdict, evidenceRefs };
}

function executionVerdictFor(
  capture: ProfessionHireAdapterShadowCapture,
  evaluation: ProfessionHireShadowEvaluation,
  obligationRef: string,
): { verdict: GoalVerdict; evidenceRefs: string[] } {
  const observation = evaluation.predicateObservations.find(row => row.predicateId === obligationRef && row.group === 'P_EXEC');
  const evidenceRefs = evidenceForPredicate(capture, obligationRef);
  if (!observation || observation.status !== 'EVALUATED' || evidenceRefs.length === 0) {
    return { verdict: 'UNKNOWN', evidenceRefs: [] };
  }
  return { verdict: observation.satisfactionVerdict, evidenceRefs };
}

function buildOperationInputs(
  capture: ProfessionHireAdapterShadowCapture,
  evaluation: ProfessionHireShadowEvaluation,
): {
  structuralInput: StructuralComputationInput;
    operatorContracts: StructuralOperationContract[];
  metaLogicContext: MetaLogicContext;
  metaLogicObligations: MetaLogicObligation[];
  obligationEvidence: DomainOperationObligationEvidence[];
  mappedPId: number;
  mappedPExec: number;
  deferredPTask: string[];
  relationEvidence: string[];
} {
  const contract = PROFESSION_HIRE_DOMAIN_OPERATION_CONTRACT;
  const snapshot = capture.prepared.snapshot;
  const snapshotById = new Map(snapshot.structures.map(row => [row.structureId, row]));
  const evidenceRefs = unique(capture.prepared.evidenceGraph.nodes
    .filter(row => row.trust === 'AUTHORITATIVE' || row.trust === 'DETERMINISTIC_DERIVED')
    .map(row => row.evidenceId));

  const pIdEvidence = contract.obligations.pId.map(row => ({
    obligationRef: row.obligationRef,
    ...identityVerdictFor(capture, evaluation, row.obligationRef),
  }));
  const pExecEvidence = contract.obligations.pExec.map(row => ({
    obligationRef: row.obligationRef,
    ...executionVerdictFor(capture, evaluation, row.obligationRef),
  }));
  const pTaskEvidence = contract.obligations.pTask.map(row => {
    const observation = evaluation.predicateObservations.find(item => item.predicateId === row.obligationRef && item.group === 'P_TASK');
    // P_TASK is deliberately deferred until authoritative post-commit readback exists.
    return {
      obligationRef: row.obligationRef,
      verdict: observation?.status === 'EVALUATED' ? observation.satisfactionVerdict : 'UNKNOWN' as GoalVerdict,
      evidenceRefs: observation?.status === 'EVALUATED' ? evidenceForPredicate(capture, row.obligationRef) : [],
    };
  });
  const obligationEvidence: DomainOperationObligationEvidence[] = [...pIdEvidence, ...pExecEvidence, ...pTaskEvidence];
  const pId = conjunction(pIdEvidence.map(row => row.verdict));
  const pExec = conjunction(pExecEvidence.map(row => row.verdict));
  const pTask = conjunction(pTaskEvidence.map(row => row.verdict));

  const targetRefs = capture.prepared.goalContract.intent.targetRefs;
  const targetIds = unique(targetRefs.map(row => row.id));
  const targetAnchors = targetRefs.map(target => {
    const structure = snapshotById.get(target.id);
    const identityContract = contract.structures.identityContracts.find(row => row.structureType === target.kind);
    if (!structure || !identityContract) return null;
    return {
      targetRef: structure.structureId,
      structureType: structure.structureType,
      anchorKind: 'KNOWN_SEMANTIC' as const,
      sourceRef: structure.sourceRef,
      semanticBaseRef: identityContract.identityContractRef,
      isProofPremise: false as const,
    };
  }).filter((row): row is NonNullable<typeof row> => row !== null);

  const factionId = capture.source.faction.id;
  const openingId = capture.source.opening.id;
  const factionStructure = snapshotById.get(factionId);
  const openingStructure = snapshotById.get(openingId);
  const relationDescriptor = contract.relations.find(row => row.relationType === 'opens-position');
  const relationEvidence: string[] = [];
  const relations = [] as StructuralComputationInput['relations'][number][];
  if (relationDescriptor && factionStructure?.structureType === relationDescriptor.sourceStructureType
    && openingStructure?.structureType === relationDescriptor.targetStructureType
    && openingStructure.sourceRef === `world-store:job-opening:${factionId}:${openingId}`) {
    relationEvidence.push(openingStructure.sourceRef);
    relations.push({
      relationId: `relation:opens-position:${factionId}:${openingId}`,
      relationType: relationDescriptor.relationType,
      fromRef: factionId,
      toRef: openingId,
      sourceRef: openingStructure.sourceRef,
      verdict: 'TRUE',
    });
  }
  const relationVerdict: GoalVerdict = relations.length ? 'TRUE' : 'UNKNOWN';

  const preconditionRows = evaluation.predicateObservations.filter(row => row.group === 'PRECONDITION');
  const forbiddenRows = evaluation.predicateObservations.filter(row => row.group === 'FORBIDDEN_OUTCOME');
  const preconditionAndForbiddenVerdict = conjunction([...preconditionRows, ...forbiddenRows].map(row => row.satisfactionVerdict));
  const constraintVerdict = conjunction([pExec, pTask, preconditionAndForbiddenVerdict]);
  const evidenceVerdict = capture.prepared.evidenceGraph.closureVerdict;
  const targetVerdict: GoalVerdict = targetIds.length > 0 && targetIds.every(id => snapshotById.has(id)) ? 'TRUE' : 'UNKNOWN';

  const scope = {
    schemaVersion: 1 as const,
    computationId: `computation:${capture.prepared.transitionSpecification.transitionId}`,
    computationVersion: 1,
    logicLevel: 'OPERATION' as const,
    semanticScope: {
      scopeId: contract.scope.scopeId,
      version: contract.descriptorVersion,
      description: '有限、封闭且仅覆盖当前 profession.hire 操作输入的结构计算范围；不代表整个世界闭合。',
    },
    precision: contract.scope.precision,
    mode: contract.scope.mode,
    targetAnchors,
    includedStructureRefs: snapshot.structures.map(row => row.structureId),
    excludedStructureRefs: [],
    unknownBoundaryRefs: [...contract.scope.unknownBoundaryRefs],
    dimensions: [...ALL_STRUCTURAL_DIMENSIONS],
    temporalBoundary: { from: snapshot.worldTime, to: snapshot.worldTime, timeModel: 'game.world-time.v1' },
    spatialBoundary: { mode: 'LOCAL' as const, regionRefs: [] },
    invalidatedBy: [...contract.scope.invalidatedBy],
    budget: {
      maxStructures: Math.max(1, snapshot.structures.length),
      maxRelations: Math.max(8, contract.relations.length),
      maxCandidateEvaluations: ALL_STRUCTURAL_DIMENSIONS.length,
    },
    nonPromotionRule: 'LOCAL_RESULT_NEVER_IMPLIES_GLOBAL_COMPLETENESS' as const,
  };

  const pIdRefs = pIdEvidence.flatMap(row => row.evidenceRefs);
  const pExecRefs = pExecEvidence.flatMap(row => row.evidenceRefs);
  const structuralCandidates: StructuralComputationInput['candidates'][number][] = [
    { candidateId: 'candidate.identity', description: '身份契约与结构身份候选；尚未完成必要性/替代性/冗余性收敛。', dimension: 'IDENTITY', evidenceRefs: unique(pIdRefs), applicability: pId, necessity: 'UNRESOLVED', alternativeCheck: 'UNRESOLVED', redundancy: 'UNRESOLVED' },
    { candidateId: 'candidate.core-elements', description: '操作核心要件候选；领域适配器尚未提供可复核的完整最小核心要件集。', dimension: 'CORE_ELEMENTS', evidenceRefs: [], applicability: 'UNKNOWN', necessity: 'UNRESOLVED', alternativeCheck: 'UNRESOLVED', redundancy: 'UNRESOLVED' },
    { candidateId: 'candidate.attributes', description: '属性候选；当前映射只包含本操作所需字段，不宣称全领域属性完备。', dimension: 'ATTRIBUTES', evidenceRefs: [], applicability: 'UNKNOWN', necessity: 'UNRESOLVED', alternativeCheck: 'UNRESOLVED', redundancy: 'UNRESOLVED' },
    { candidateId: 'candidate.relations', description: '来源中明确绑定的 faction-to-opening 关系；其他关系不由缺失推断。', dimension: 'RELATIONS', evidenceRefs: [], applicability: relationVerdict, necessity: 'UNRESOLVED', alternativeCheck: 'UNRESOLVED', redundancy: 'UNRESOLVED' },
    { candidateId: 'candidate.temporal', description: '当前世界时间与版本边界；仅约束本次快照。', dimension: 'TEMPORAL', evidenceRefs: [], applicability: Number.isFinite(snapshot.worldTime) && Number.isSafeInteger(snapshot.worldVersion) ? 'TRUE' : 'UNKNOWN', necessity: 'UNRESOLVED', alternativeCheck: 'UNRESOLVED', redundancy: 'UNRESOLVED' },
    { candidateId: 'candidate.environment', description: '职业资格、名额、薪资与排班等环境执行约束。', dimension: 'ENVIRONMENT', evidenceRefs: unique(pExecRefs), applicability: pExec, necessity: 'UNRESOLVED', alternativeCheck: 'UNRESOLVED', redundancy: 'UNRESOLVED' },
  ];
  const structuralInput: StructuralComputationInput = {
    scope,
    snapshot,
    relations,
    candidates: structuralCandidates,
    candidateSetSufficiency: 'UNKNOWN',
    minimalityChecked: false,
    targetIdentityChecked: pId === 'TRUE',
    categoryBoundaryChecked: snapshot.structures.every(row => contract.scope.includedStructureTypes.includes(row.structureType)
      && !contract.scope.excludedStructureTypes.includes(row.structureType)),
    // A pre-commit shadow cannot claim postcondition/result correspondence.
    resultCorrespondenceChecked: false,
    evidenceClosure: evidenceVerdict,
  };

  const versionRefs = snapshot.structures.map(row => ({
    structureRef: row.structureId,
    structureType: row.structureType,
    version: row.entityVersion !== null ? `entity:${row.entityVersion}`
      : row.versionScope === 'WORLD' ? `world:${snapshot.worldVersion}` : 'version:none',
  }));
  const metaLogicContext: MetaLogicContext = {
    schemaVersion: 1,
    contextId: `meta:${capture.prepared.transitionSpecification.transitionId}`,
    contextVersion: 1,
    ruleSetRef: contract.operationType,
    ruleSetVersion: contract.evaluator.rulesetVersion,
    scopeId: contract.scope.scopeId,
    scopeVersion: contract.descriptorVersion,
    logicLevel: contract.calculation.logicLevel,
    precision: contract.scope.precision,
    dimensions: [...ALL_META_DIMENSIONS],
    identityPolicy: 'PRESERVE',
    constraintVerdicts: { pId, pExec, pTask },
    inputVersions: versionRefs,
    requiredOutputTypes: [...contract.structures.outputTypes],
    evidenceRefs,
    nonPromotionRule: 'LOCAL_RESULT_NEVER_IMPLIES_GLOBAL_COMPLETENESS',
  };
  const metaLogicObligations: MetaLogicObligation[] = [
    { obligationId: 'meta.identity', dimension: 'IDENTITY', description: 'P_id 对象身份与身份契约对应。', verdict: pId, evidenceRefs: unique(pIdRefs) },
    { obligationId: 'meta.relation', dimension: 'RELATION', description: '仅认可从权威来源路径明确绑定的关系。', verdict: relationVerdict, evidenceRefs: [] },
    { obligationId: 'meta.constraint', dimension: 'CONSTRAINT', description: '合并前置条件、P_exec、P_task 与禁止结果；未知不会降格为 FALSE。', verdict: constraintVerdict,
      evidenceRefs: unique([...pExecRefs, ...preconditionRows.flatMap(row => evidenceForPredicate(capture, row.predicateId)), ...forbiddenRows.flatMap(row => evidenceForPredicate(capture, row.predicateId))]) },
    { obligationId: 'meta.evidence', dimension: 'EVIDENCE', description: 'Evidence Graph 闭包判定。', verdict: evidenceVerdict, evidenceRefs },
    { obligationId: 'meta.target', dimension: 'TARGET', description: 'Goal 目标锚必须全部存在于本次 Canonical Snapshot。', verdict: targetVerdict, evidenceRefs: unique(pIdRefs) },
    { obligationId: 'meta.result-correspondence', dimension: 'RESULT_CORRESPONDENCE', description: '提交后结果与权威 Readback 尚未执行。', verdict: 'UNKNOWN', evidenceRefs: [] },
  ];
  const snapshotStructureTypes = unique(snapshot.structures.map(row => row.structureType));
  const pIdRefsForOperation = contract.obligations.pId.map(row => row.obligationRef);
  const pExecRefsForOperation = contract.obligations.pExec.map(row => row.obligationRef);
  const expectedFacts = [...contract.result.expectedFacts];
  const operatorContracts: StructuralOperationContract[] = [
    {
      operationId: 'profession.hire.identify', operator: 'IDENTIFY', operationVersion: contract.descriptorVersion,
      inputStructureTypes: snapshotStructureTypes, outputStructureTypes: [], preconditionRefs: [],
      postconditionRefs: pIdRefsForOperation, identityPolicy: 'PRESERVE', reversibility: 'READ_ONLY', sideEffect: 'READ_ONLY',
      domainEvaluatorRef: 'domain.lcse.professionHireShadow.identityResolution', deterministic: true,
      resourceBudget: { maxSteps: 32, maxDurationMs: 100 },
    },
    {
      operationId: 'profession.hire.relate-opening', operator: 'RELATE', operationVersion: contract.descriptorVersion,
      inputStructureTypes: ['faction', 'job-opening'], outputStructureTypes: [], preconditionRefs: [],
      postconditionRefs: ['hire.relation.opens-position'], identityPolicy: 'NOT_APPLICABLE', reversibility: 'READ_ONLY', sideEffect: 'READ_ONLY',
      domainEvaluatorRef: 'domain.lcse.professionHireShadow.openingRelation', deterministic: true,
      resourceBudget: { maxSteps: 16, maxDurationMs: 100 },
    },
    {
      operationId: 'profession.hire.constrain', operator: 'CONSTRAIN', operationVersion: contract.descriptorVersion,
      inputStructureTypes: snapshotStructureTypes, outputStructureTypes: [], preconditionRefs: [],
      postconditionRefs: pExecRefsForOperation, identityPolicy: 'NOT_APPLICABLE', reversibility: 'READ_ONLY', sideEffect: 'READ_ONLY',
      domainEvaluatorRef: 'domain.lcse.professionHireShadow.executionConstraints', deterministic: true,
      resourceBudget: { maxSteps: 64, maxDurationMs: 250 },
    },
    {
      operationId: 'profession.hire.transform-candidate', operator: 'TRANSFORM', operationVersion: contract.descriptorVersion,
      inputStructureTypes: ['character', 'faction', 'job-opening', 'ability'], outputStructureTypes: [...contract.structures.outputTypes],
      preconditionRefs: [...pIdRefsForOperation, ...pExecRefsForOperation], postconditionRefs: expectedFacts,
      identityPolicy: 'PRESERVE', reversibility: 'COMPENSATABLE', sideEffect: 'DOMAIN_WRITE',
      domainEvaluatorRef: 'services.professionalService.hireCharacterToFaction', deterministic: true,
      resourceBudget: { maxSteps: 128, maxDurationMs: 500 },
    },
    {
      operationId: 'profession.hire.verify-result', operator: 'VERIFY', operationVersion: contract.descriptorVersion,
      inputStructureTypes: [...contract.structures.outputTypes], outputStructureTypes: [], preconditionRefs: expectedFacts,
      postconditionRefs: expectedFacts, identityPolicy: 'NOT_APPLICABLE', reversibility: 'READ_ONLY', sideEffect: 'READ_ONLY',
      domainEvaluatorRef: 'domain.lcse.readback.validateCommittedReadback', deterministic: true,
      resourceBudget: { maxSteps: 64, maxDurationMs: 250 },
    },
  ];
  const deferredPTask = pTaskEvidence.filter(row => row.verdict === 'UNKNOWN').map(row => row.obligationRef);
  return {
    structuralInput,
    operatorContracts,
    metaLogicContext,
    metaLogicObligations,
    obligationEvidence,
    mappedPId: pIdEvidence.filter(row => row.verdict !== 'UNKNOWN').length,
    mappedPExec: pExecEvidence.filter(row => row.verdict !== 'UNKNOWN').length,
    deferredPTask,
    relationEvidence,
  };
}

/** Runtime read-only bridge. Any failure is converted to a fail-closed kernel report. */
export function evaluateProfessionHireUnifiedDomainShadow(
  capture: ProfessionHireAdapterShadowCapture,
  evaluation: ProfessionHireShadowEvaluation,
): ProfessionHireUnifiedDomainShadow {
  const built = buildOperationInputs(capture, evaluation);
  const report = evaluateTrustedDomainOperationShadow({
    operationType: capture.request.operationType,
    adapterVersion: capture.adapterVersion,
    policyVersion: PROFESSION_HIRE_DOMAIN_OPERATION_CONTRACT.policyVersion,
    descriptorVersion: PROFESSION_HIRE_DOMAIN_OPERATION_CONTRACT.descriptorVersion,
    structuralInput: built.structuralInput,
    operatorContracts: built.operatorContracts,
    metaLogicContext: built.metaLogicContext,
    metaLogicObligations: built.metaLogicObligations,
    obligationEvidence: built.obligationEvidence,
  });
  return Object.freeze({
    report,
    captureFingerprint: capture.captureFingerprint,
    sourceFingerprint: capture.sourceFingerprint,
    mappedPId: built.mappedPId,
    mappedPExec: built.mappedPExec,
    deferredPTask: Object.freeze(built.deferredPTask),
    relationEvidence: Object.freeze(built.relationEvidence),
    noMutation: true as const,
  });
}
