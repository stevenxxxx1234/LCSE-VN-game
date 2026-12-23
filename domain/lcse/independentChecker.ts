import type { GoalVerdict } from '../goalContract';
import type { LcseIndependentCheck, LcsePreparedOperation } from '../lcseRuntime';
import { fingerprintLcseJson, validateEvidenceGraph, validateRuleProtocol } from '../lcseRuntime';

export interface IndependentCheckEvidence {
  /** A fresh read from authoritative stores, not the adapter's cached prepare object. */
  snapshotId: string;
  worldVersion: number;
  structuresFingerprint: string;
  ruleProtocol: LcsePreparedOperation['ruleProtocol'];
  evidenceGraph: LcsePreparedOperation['evidenceGraph'];
}

/** Recomputes closure against a second store read and pins it to the prepared version. */
export function buildIndependentCheck(
  prepared: LcsePreparedOperation,
  fresh: IndependentCheckEvidence,
  checkedAt = Date.now(),
): LcseIndependentCheck {
  const protocol = validateRuleProtocol(fresh.ruleProtocol);
  const evidence = validateEvidenceGraph(fresh.evidenceGraph, fresh.ruleProtocol);
  const sameSnapshot = fresh.snapshotId === prepared.snapshot.snapshotId
    && fresh.worldVersion === prepared.snapshot.worldVersion
    && fresh.structuresFingerprint === fingerprintLcseJson(prepared.snapshot.structures);
  const verdict: GoalVerdict = !sameSnapshot ? 'UNKNOWN'
    : !protocol.valid || !evidence.valid ? 'UNKNOWN'
    : protocol.verdict !== 'TRUE' ? protocol.verdict
    : evidence.verdict;
  return {
    checkerRef: 'game-lcse-second-read-consistency-check.v1',
    checkedAt,
    snapshotId: fresh.snapshotId,
    worldVersion: fresh.worldVersion,
    verdict,
    independentlyReRead: true,
    checkedPredicateRefs: fresh.ruleProtocol.rules.map(row => row.predicateRefId).sort(),
    evidenceRefs: fresh.evidenceGraph.nodes.filter(row => row.resolvesPredicate).map(row => row.evidenceId).sort(),
    limitations: [
      '本检查器在游戏进程内独立重读 Store，但复用同一版本的协议/证据校验实现；属于二次读取一致性检查，不等同于独立实现的 V5 Checker 服务或密码学签名。',
      '证明范围仅限本次操作快照声明的有限结构集合，不对开放世界穷尽性作出主张。',
    ],
  };
}
