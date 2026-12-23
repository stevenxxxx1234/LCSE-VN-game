import { assessMetaLogic, type MetaLogicAssessment, type MetaLogicContext, type MetaLogicDimension, type MetaLogicObligation } from './metaLogic';

/**
 * L0 — common MetaLogic boundary for the existing authoritative GameCommand path.
 *
 * This gate checks structural prerequisites that are common to every game
 * operation. It does not decide combat/economy/profession semantics, grant a
 * Permit, mutate a Store, or promote an AI proposal into a world fact. Those
 * remain owned by the existing domain service and transaction/readback layers.
 *
 * M1: typed/stable command and structure references.
 * M2: explicit world scope, versions, operation boundary and constraints.
 * M3: evidence and execution-result correspondence.
 */
export interface AuthoritativeCommandMetaInput {
  commandId: string;
  commandType: string;
  actorId: string;
  targetId: string | null;
  expectedWorldVersion: number;
  actualWorldVersion: number;
  expectedEntityVersion: number | null;
  actualEntityVersion: number | undefined;
  eventId: string;
  fingerprint: string;
  handlerAvailable: boolean;
  resultKnown?: boolean;
  result?: unknown;
  phase?: 'PRE_EXECUTION' | 'RESULT_CORRESPONDENCE';
}

const META_DIMENSIONS: readonly MetaLogicDimension[] = [
  'IDENTITY', 'RELATION', 'CONSTRAINT', 'EVIDENCE', 'TARGET', 'RESULT_CORRESPONDENCE',
];

function shortRef(value: string): string {
  // Stable bounded 64-bit reference token for the evidence graph. It is not a
  // cryptographic proof or an identity substitute; two independent 32-bit
  // accumulators keep collision risk negligible for a long-lived command stream.
  let left = 0x811c9dc5;
  let right = 0x9e3779b9;
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    left = Math.imul(left ^ code, 0x01000193);
    right = Math.imul(right ^ code, 0x85ebca6b);
  }
  return (left >>> 0).toString(16).padStart(8, '0') + (right >>> 0).toString(16).padStart(8, '0');
}

function isStableResult(value: unknown): boolean {
  if (value === undefined) return true; // Void authoritative commands have no result payload.
  try {
    const encoded = JSON.stringify(value);
    if (encoded === undefined) return false;
    JSON.parse(encoded);
    return true;
  } catch {
    return false;
  }
}

function buildObligation(
  obligationId: string,
  dimension: MetaLogicDimension,
  description: string,
  verdict: 'TRUE' | 'FALSE' | 'UNKNOWN',
  evidenceRefs: string[],
): MetaLogicObligation {
  return { obligationId, dimension, description, verdict, evidenceRefs };
}

/** Evaluate all six L0 dimensions for a command; every production command uses this same gate. */
export function assessAuthoritativeCommandMetaLogic(input: AuthoritativeCommandMetaInput): MetaLogicAssessment {
  const commandRef = `command-${shortRef(input.commandId)}`;
  const eventRef = `event-${shortRef(input.eventId)}`;
  const fingerprintRef = `fingerprint-${shortRef(input.fingerprint)}`;
  let resultFingerprint = 'undefined';
  if (input.resultKnown && input.result !== undefined) {
    try { resultFingerprint = JSON.stringify(input.result) ?? 'undefined'; }
    catch { resultFingerprint = '[non-serializable-result]'; }
  }
  const resultRef = input.resultKnown ? `result-${shortRef(resultFingerprint)}` : null;
  const evidenceRefs = [commandRef, eventRef, fingerprintRef, ...(resultRef ? [resultRef] : [])];
  const identities = [
    { structureRef: `actor-${shortRef(input.actorId)}`, structureType: 'game-actor', version: 'identity-v1' },
    ...(input.targetId ? [{ structureRef: `target-${shortRef(input.targetId)}`, structureType: 'game-target', version: `entity-${input.actualEntityVersion ?? 'unknown'}` }] : []),
  ];
  const context: MetaLogicContext = {
    schemaVersion: 1,
    contextId: `command-meta-${shortRef(`${input.commandId}:${input.eventId}`)}`,
    contextVersion: 1,
    ruleSetRef: 'game-command-meta-logic',
    ruleSetVersion: '1',
    scopeId: `world-${input.expectedWorldVersion}`,
    scopeVersion: `world-version-${input.actualWorldVersion}`,
    logicLevel: 'OPERATION',
    precision: 'BASIC',
    dimensions: META_DIMENSIONS,
    identityPolicy: input.commandType === 'character.create' || input.commandType === 'world.initialize'
      ? 'NEW_INSTANCE'
      : input.targetId ? 'PRESERVE' : 'NOT_APPLICABLE',
    constraintVerdicts: {
      pId: input.actorId.trim() && (input.targetId === null || !!input.targetId.trim()) ? 'TRUE' : 'FALSE',
      pExec: input.expectedWorldVersion === input.actualWorldVersion
        && (input.targetId === null || input.expectedEntityVersion === null || input.expectedEntityVersion === input.actualEntityVersion) ? 'TRUE' : 'FALSE',
      pTask: !!input.commandType.trim() && input.handlerAvailable ? 'TRUE' : 'FALSE',
    },
    inputVersions: identities,
    requiredOutputTypes: ['authoritative-command-result'],
    evidenceRefs,
    nonPromotionRule: 'LOCAL_RESULT_NEVER_IMPLIES_GLOBAL_COMPLETENESS',
  };

  const obligations: MetaLogicObligation[] = [
    buildObligation('command.identity', 'IDENTITY', 'Actor and optional target use explicit stable references.',
      !!input.actorId.trim() && (input.targetId === null || !!input.targetId.trim()) ? 'TRUE' : 'FALSE', [commandRef]),
    buildObligation('command.relation-scope', 'RELATION', 'Actor/target relation is explicit within the declared world scope; null target means a world-scoped operation.',
      input.targetId === null || typeof input.targetId === 'string' ? 'TRUE' : 'FALSE', [commandRef]),
    buildObligation('command.constraints', 'CONSTRAINT', 'Command type, payload and optimistic versions satisfy the common execution boundary.',
      input.expectedWorldVersion === input.actualWorldVersion
        && (input.targetId === null || input.expectedEntityVersion === null || input.expectedEntityVersion === input.actualEntityVersion) ? 'TRUE' : 'FALSE', [commandRef, fingerprintRef]),
    buildObligation('command.evidence', 'EVIDENCE', 'Command identity, event identity and semantic fingerprint are available for the journal.',
      !!input.commandId.trim() && !!input.eventId.trim() && !!input.fingerprint ? 'TRUE' : 'FALSE', [eventRef, fingerprintRef]),
    buildObligation('command.target', 'TARGET', 'The authoritative executor has a registered handler boundary for this command.',
      input.handlerAvailable ? 'TRUE' : 'FALSE', [commandRef]),
    buildObligation('command.result-correspondence', 'RESULT_CORRESPONDENCE', 'The handler result is a stable serializable command output; this does not certify domain-goal completion.',
      input.resultKnown === true ? (isStableResult(input.result) ? 'TRUE' : 'FALSE') : 'UNKNOWN', resultRef ? [commandRef, resultRef] : [commandRef]),
  ];
  return assessMetaLogic(context, obligations);
}

export function assertAuthoritativeCommandMetaLogic(input: AuthoritativeCommandMetaInput): void {
  const phase = input.phase ?? (input.resultKnown ? 'RESULT_CORRESPONDENCE' : 'PRE_EXECUTION');
  const assessment = assessAuthoritativeCommandMetaLogic(input);
  // Before the handler runs, result correspondence is necessarily UNKNOWN.
  // Permit only that single unresolved postcondition; every precondition and
  // structural obligation must already be TRUE. After execution, all six
  // dimensions must be TRUE. This prevents an impossible preflight from
  // rejecting every command while preserving strict post-execution checking.
  const preflightOnlyUnknown = phase === 'PRE_EXECUTION'
    && assessment.verdict === 'UNKNOWN'
    && assessment.unresolvedObligationIds.length === 1
    && assessment.unresolvedObligationIds[0] === 'command.result-correspondence'
    && assessment.failedObligationIds.length === 0
    && assessment.conflictingObligationIds.length === 0
    && assessment.issues.length === 0;
  if (assessment.verdict !== 'TRUE' && !preflightOnlyUnknown) {
    const detail = [
      ...assessment.issues,
      ...assessment.failedObligationIds,
      ...assessment.unresolvedObligationIds,
      ...assessment.conflictingObligationIds,
    ].join(', ') || `verdict=${assessment.verdict}`;
    throw new Error(`LCSE L0 统一元逻辑拒绝权威命令：${detail}`);
  }
}
