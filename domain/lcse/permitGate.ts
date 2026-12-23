import { fingerprintLcseJson, validatePreparedLcseOperation, type LcseAuthorizationRequest, type LcseIndependentCheck, type LcsePreparedOperation } from '../lcseRuntime';

export interface LcsePermit {
  readonly permitId: string;
  readonly bindingFingerprint: string;
  readonly issuedAt: number;
  readonly expiresAt: number;
  readonly oneShot: true;
}

export interface LcsePermitDecision {
  allowed: boolean;
  blockers: readonly string[];
  permit?: LcsePermit;
}

interface PermitRecord {
  fingerprint: string;
  consumed: boolean;
  expiresAt: number;
}

/**
 * Local one-shot capability gate for the browser game runtime. This is a
 * deterministic policy boundary, not cryptographic identity, online account
 * security, or a substitute for the production LCSE Middleware Permit service.
 */
export class LcsePermitGate {
  private readonly issued = new WeakMap<object, PermitRecord>();

  issue(prepared: LcsePreparedOperation, independent: LcseIndependentCheck, now = Date.now(), ttlMs = 30_000): LcsePermitDecision {
    const blockers: string[] = [];
    const auth = prepared.authorization;
    if (auth.principalKind === 'PLAYER' && auth.principalId !== auth.activePrincipalId) blockers.push('PRINCIPAL_NOT_ACTIVE');
    const preparedValidation = validatePreparedLcseOperation(prepared);
    if (!preparedValidation.valid) blockers.push(...preparedValidation.blockers.map(item => `PREPARED_INVALID:${item}`));
    if (auth.policyVerdict !== 'TRUE') blockers.push('POLICY_NOT_TRUE');
    if (auth.evidenceVerdict !== 'TRUE') blockers.push('EVIDENCE_NOT_TRUE');
    if (!auth.snapshotFresh) blockers.push('SNAPSHOT_STALE');
    if (!Number.isSafeInteger(now) || now < 0 || !Number.isSafeInteger(ttlMs) || ttlMs < 1 || ttlMs > 60_000) blockers.push('PERMIT_TIME_INVALID');
    if (independent.verdict !== 'TRUE' || independent.independentlyReRead !== true) blockers.push('INDEPENDENT_CHECK_NOT_TRUE');
    const requiredPredicates = new Set(prepared.ruleProtocol.rules.map(row => row.predicateRefId));
    const checkedPredicates = new Set(independent.checkedPredicateRefs || []);
    for (const predicateRef of requiredPredicates) if (!checkedPredicates.has(predicateRef)) blockers.push(`INDEPENDENT_PREDICATE_NOT_CHECKED:${predicateRef}`);
    if (prepared.authorization.actorId !== prepared.sirProgram.operations[0]?.actorId) blockers.push('PERMIT_ACTOR_BINDING_MISMATCH');
    if (independent.snapshotId !== auth.snapshotId || independent.worldVersion !== auth.worldVersion) blockers.push('INDEPENDENT_CHECK_SNAPSHOT_MISMATCH');
    if (blockers.length) return { allowed: false, blockers };
    const bindingFingerprint = fingerprintLcseJson({ authorization: auth, independent, sirProgram: prepared.sirProgram });
    const permit: LcsePermit = Object.freeze({
      permitId: `local-permit:${auth.operationType}:${auth.idempotencyKey}`,
      bindingFingerprint,
      issuedAt: now,
      expiresAt: now + ttlMs,
      oneShot: true,
    });
    this.issued.set(permit as object, { fingerprint: bindingFingerprint, consumed: false, expiresAt: now + ttlMs });
    return { allowed: true, blockers: [], permit };
  }

  consume(permit: LcsePermit, prepared: LcsePreparedOperation, independent: LcseIndependentCheck, now = Date.now()): { allowed: boolean; blockers: readonly string[] } {
    const record = permit && typeof permit === 'object' ? this.issued.get(permit as object) : undefined;
    if (!record) return { allowed: false, blockers: ['PERMIT_NOT_ISSUED_BY_THIS_GATE'] };
    const preparedValidation = validatePreparedLcseOperation(prepared);
    if (!preparedValidation.valid) return { allowed: false, blockers: preparedValidation.blockers.map(item => `PREPARED_INVALID:${item}`) };
    if (record.consumed) return { allowed: false, blockers: ['PERMIT_ALREADY_CONSUMED'] };
    if (!Number.isSafeInteger(now) || now < permit.issuedAt || now > record.expiresAt || now > permit.expiresAt) return { allowed: false, blockers: ['PERMIT_EXPIRED_OR_CLOCK_INVALID'] };
    const expected = fingerprintLcseJson({ authorization: prepared.authorization, independent, sirProgram: prepared.sirProgram });
    if (expected !== record.fingerprint || expected !== permit.bindingFingerprint) {
      return { allowed: false, blockers: ['PERMIT_BINDING_MISMATCH'] };
    }
    record.consumed = true;
    return { allowed: true, blockers: [] };
  }
}

export const defaultLcsePermitGate = new LcsePermitGate();
