import type { GoalVerdict } from '../goalContract';

/**
 * V20.65.20 — shared meta-logic contract.
 * This module validates the *shape and correspondence* of a computation's
 * structural obligations. It deliberately does not decide domain semantics.
 */
export const META_LOGIC_SCHEMA_VERSION = 1 as const;

export type MetaLogicDimension = 'IDENTITY' | 'RELATION' | 'CONSTRAINT' | 'EVIDENCE' | 'TARGET' | 'RESULT_CORRESPONDENCE';
export type MetaLogicVerdict = GoalVerdict;

export interface StructureVersionRef {
  structureRef: string;
  structureType: string;
  version: string;
}

export interface MetaLogicConstraintVerdicts {
  /** Structural identity continuity (P_id). */
  pId: MetaLogicVerdict;
  /** Operational admissibility in the current environment (P_exec). */
  pExec: MetaLogicVerdict;
  /** Compatibility with the declared goal/task (P_task). */
  pTask: MetaLogicVerdict;
}

export interface MetaLogicContext {
  schemaVersion: typeof META_LOGIC_SCHEMA_VERSION;
  contextId: string;
  contextVersion: number;
  ruleSetRef: string;
  ruleSetVersion: string;
  scopeId: string;
  scopeVersion: string;
  logicLevel: 'TYPE' | 'INSTANCE' | 'RELATION' | 'OPERATION' | 'TASK' | 'WORLD';
  precision: 'BASIC' | 'FUNCTIONAL' | 'HIGH_ASSURANCE';
  dimensions: readonly MetaLogicDimension[];
  identityPolicy: 'PRESERVE' | 'NEW_INSTANCE' | 'NEW_IDENTITY_VERSION' | 'NOT_APPLICABLE';
  /** Kept separate: identity, execution legality and task fit are not interchangeable. */
  constraintVerdicts: MetaLogicConstraintVerdicts;
  inputVersions: readonly StructureVersionRef[];
  requiredOutputTypes: readonly string[];
  evidenceRefs: readonly string[];
  /** Local/open-domain conclusions may never imply global completeness. */
  nonPromotionRule: 'LOCAL_RESULT_NEVER_IMPLIES_GLOBAL_COMPLETENESS';
}

export interface MetaLogicObligation {
  obligationId: string;
  dimension: MetaLogicDimension;
  description: string;
  verdict: MetaLogicVerdict;
  evidenceRefs: readonly string[];
}

export interface MetaLogicAssessment {
  verdict: MetaLogicVerdict;
  dimensionVerdicts: Readonly<Record<MetaLogicDimension, MetaLogicVerdict>>;
  constraintVerdicts: MetaLogicConstraintVerdicts;
  unresolvedObligationIds: readonly string[];
  conflictingObligationIds: readonly string[];
  failedObligationIds: readonly string[];
  issues: readonly string[];
}

const ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,255}$/;
const DIMENSIONS: readonly MetaLogicDimension[] = ['IDENTITY', 'RELATION', 'CONSTRAINT', 'EVIDENCE', 'TARGET', 'RESULT_CORRESPONDENCE'];

/** Four-valued evidence join (Belnap-style): UNKNOWN is absence of support, not FALSE. */
export function mergeMetaLogicVerdicts(verdicts: readonly MetaLogicVerdict[]): MetaLogicVerdict {
  let supportsTrue = false;
  let supportsFalse = false;
  for (const verdict of verdicts) {
    if (verdict === 'TRUE' || verdict === 'CONFLICT') supportsTrue = true;
    if (verdict === 'FALSE' || verdict === 'CONFLICT') supportsFalse = true;
  }
  if (supportsTrue && supportsFalse) return 'CONFLICT';
  if (supportsTrue) return 'TRUE';
  if (supportsFalse) return 'FALSE';
  return 'UNKNOWN';
}

export function validateMetaLogicContext(context: MetaLogicContext): string[] {
  const issues: string[] = [];
  if (!context || typeof context !== 'object') return ['META_CONTEXT_NOT_OBJECT'];
  if (context.schemaVersion !== 1 || !ID.test(context.contextId) || !Number.isSafeInteger(context.contextVersion) || context.contextVersion < 1) issues.push('META_CONTEXT_HEADER_INVALID');
  if (!ID.test(context.ruleSetRef) || typeof context.ruleSetVersion !== 'string' || !context.ruleSetVersion.trim() || !ID.test(context.scopeId) || typeof context.scopeVersion !== 'string' || !context.scopeVersion.trim()) issues.push('META_RULE_OR_SCOPE_VERSION_INVALID');
  if (!['TYPE', 'INSTANCE', 'RELATION', 'OPERATION', 'TASK', 'WORLD'].includes(context.logicLevel)) issues.push('META_LOGIC_LEVEL_INVALID');
  if (!['BASIC', 'FUNCTIONAL', 'HIGH_ASSURANCE'].includes(context.precision)) issues.push('META_PRECISION_INVALID');
  if (!Array.isArray(context.dimensions) || DIMENSIONS.some(required => !context.dimensions.includes(required)) || context.dimensions.some(d => !DIMENSIONS.includes(d)) || new Set(context.dimensions).size !== context.dimensions.length) issues.push('META_DIMENSIONS_INVALID');
  if (!['PRESERVE', 'NEW_INSTANCE', 'NEW_IDENTITY_VERSION', 'NOT_APPLICABLE'].includes(context.identityPolicy)) issues.push('META_IDENTITY_POLICY_INVALID');
  if (!context.constraintVerdicts || !['TRUE', 'FALSE', 'UNKNOWN', 'CONFLICT'].includes(context.constraintVerdicts.pId)
    || !['TRUE', 'FALSE', 'UNKNOWN', 'CONFLICT'].includes(context.constraintVerdicts.pExec)
    || !['TRUE', 'FALSE', 'UNKNOWN', 'CONFLICT'].includes(context.constraintVerdicts.pTask)) issues.push('META_P_ID_P_EXEC_P_TASK_INVALID');
  const inputs = Array.isArray(context.inputVersions) ? context.inputVersions : [];
  if (inputs.some(row => !row || !ID.test(row.structureRef) || !ID.test(row.structureType) || !row.version?.trim()) || new Set(inputs.map(row => row.structureRef)).size !== inputs.length) issues.push('META_INPUT_VERSION_REFS_INVALID');
  if (!Array.isArray(context.requiredOutputTypes) || context.requiredOutputTypes.some(v => !ID.test(v)) || new Set(context.requiredOutputTypes).size !== context.requiredOutputTypes.length) issues.push('META_OUTPUT_TYPES_INVALID');
  if (!Array.isArray(context.evidenceRefs) || context.evidenceRefs.some(v => !ID.test(v)) || new Set(context.evidenceRefs).size !== context.evidenceRefs.length) issues.push('META_EVIDENCE_REFS_INVALID');
  if (context.nonPromotionRule !== 'LOCAL_RESULT_NEVER_IMPLIES_GLOBAL_COMPLETENESS') issues.push('META_NON_PROMOTION_RULE_INVALID');
  return issues;
}

/** Validates that every declared meta-logic dimension has an explicit obligation. */
export function assessMetaLogic(context: MetaLogicContext, obligations: readonly MetaLogicObligation[]): MetaLogicAssessment {
  const issues = validateMetaLogicContext(context);
  const safeObligations: readonly MetaLogicObligation[] = Array.isArray(obligations) ? obligations : [];
  if (!Array.isArray(obligations)) issues.push('META_OBLIGATIONS_NOT_ARRAY');
  const ids = safeObligations.map(row => row?.obligationId);
  if (ids.some(id => typeof id !== 'string' || !ID.test(id)) || new Set(ids).size !== ids.length) issues.push('META_OBLIGATION_IDS_INVALID');
  const required = new Set(context?.dimensions ?? []);
  const byDimension = new Map<MetaLogicDimension, MetaLogicObligation[]>();
  for (const row of safeObligations) {
    if (!row || !DIMENSIONS.includes(row.dimension) || !['TRUE', 'FALSE', 'UNKNOWN', 'CONFLICT'].includes(row.verdict)
      || typeof row.description !== 'string' || !row.description.trim() || !Array.isArray(row.evidenceRefs)
      || row.evidenceRefs.some(ref => !ID.test(ref))) {
      issues.push('META_OBLIGATION_INVALID');
      continue;
    }
    const bucket = byDimension.get(row.dimension) ?? [];
    bucket.push(row);
    byDimension.set(row.dimension, bucket);
    if (row.evidenceRefs.some(ref => !(context?.evidenceRefs ?? []).includes(ref))) issues.push(`META_OBLIGATION_EVIDENCE_NOT_IN_CONTEXT:${row.obligationId}`);
  }
  for (const dimension of required) if (!byDimension.has(dimension)) issues.push(`META_DIMENSION_OBLIGATION_MISSING:${dimension}`);
  const dimensionVerdicts = Object.fromEntries(DIMENSIONS.map(d => [d, mergeMetaLogicVerdicts((byDimension.get(d) ?? []).map(row => row.verdict))])) as Record<MetaLogicDimension, MetaLogicVerdict>;
  const constraintVerdicts: MetaLogicConstraintVerdicts = context?.constraintVerdicts ?? { pId: 'UNKNOWN', pExec: 'UNKNOWN', pTask: 'UNKNOWN' };
  const all = [...required].map(d => dimensionVerdicts[d]);
  all.push(constraintVerdicts.pId, constraintVerdicts.pExec, constraintVerdicts.pTask);
  const unresolvedObligationIds = safeObligations.filter(row => row?.verdict === 'UNKNOWN').map(row => row.obligationId).sort();
  const conflictingObligationIds = safeObligations.filter(row => row?.verdict === 'CONFLICT').map(row => row.obligationId).sort();
  const failedObligationIds = safeObligations.filter(row => row?.verdict === 'FALSE').map(row => row.obligationId).sort();
  const verdict = issues.length ? 'UNKNOWN' : evaluateRequiredVerdicts(all);
  return { verdict, dimensionVerdicts, constraintVerdicts, unresolvedObligationIds, conflictingObligationIds, failedObligationIds, issues };
}

/** Conjunction of independent obligations: one known failure is FALSE, unresolved remains UNKNOWN, contradiction remains CONFLICT. */
function evaluateRequiredVerdicts(verdicts: readonly MetaLogicVerdict[]): MetaLogicVerdict {
  if (verdicts.includes('CONFLICT')) return 'CONFLICT';
  if (verdicts.includes('FALSE')) return 'FALSE';
  if (verdicts.includes('UNKNOWN')) return 'UNKNOWN';
  return 'TRUE';
}
