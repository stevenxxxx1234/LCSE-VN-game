import { normalizeCharacterDisplayName } from './characterIdentityRules';
import { isMarriageRelationshipType } from './relationshipBonusRules';
import { classifyRelationshipEvidence } from './relationshipEvidence';

/** Maximum active relationship labels supported by the current pair writer. */
export const MAX_RELATIONSHIP_TYPES_PER_PAIR = 32;

/**
 * Presentation-only relationship descriptors used by the current Character
 * projection. They do not create a new relationship identity or lifecycle.
 */
export interface RelationshipPresentationInput {
  type: string;
  aIdentity?: string;
  bIdentity?: string;
  fullDescription?: string;
}


/** Normalize the existing pair-writer tag contract without silently truncating it. */
export function normalizeRelationshipTypeLabels(relationTypes: unknown): string[] {
  if (!Array.isArray(relationTypes)) throw new Error('关系类型必须为数组');
  const types = [...new Set(relationTypes.map(value => String(value || '').trim()).filter(Boolean))];
  if (types.length > MAX_RELATIONSHIP_TYPES_PER_PAIR) {
    throw new Error(`同一人物对最多支持${MAX_RELATIONSHIP_TYPES_PER_PAIR}种关系标签，当前提交${types.length}种；已拒绝整次写入。`);
  }
  return types;
}

export interface RelationshipProposalInput {
  source: string;
  target: string;
  type: string;
  sourceIdentity?: string;
  targetIdentity?: string;
  fullDescription?: string;
  evidence: string;
}

export interface NormalizedRelationshipProposal extends RelationshipProposalInput {}

export interface RelationshipProposalWritePlan {
  /** Pair orientation is fixed by the first proposal in this batch. */
  source: string;
  target: string;
  newProposals: NormalizedRelationshipProposal[];
  nextTypes: string[];
  details: RelationshipPresentationInput[];
  exceedsTypeLimit: boolean;
}

export interface RelationshipProposalMarriagePolicyFilter {
  acceptedProposals: NormalizedRelationshipProposal[];
  rejectedMarriageTypes: string[];
  /** Existing pair marriage already conflicts, so any update would fail the original pair writer guard. */
  rejectAllForExistingMarriageConflict: boolean;
}

/**
 * Preserve the original per-candidate marriage policy when candidates are
 * grouped into one pair write: a conflicting new marriage proposal is rejected
 * without blocking unrelated social labels, but an already-present conflicting
 * marriage still blocks any pair update just as the legacy writer did.
 */
export function filterRelationshipProposalBatchForMarriageConflict(
  proposals: readonly NormalizedRelationshipProposal[],
  existingTypes: readonly string[],
  hasMarriageConflict: boolean,
): RelationshipProposalMarriagePolicyFilter {
  if (!hasMarriageConflict) {
    return { acceptedProposals: [...proposals], rejectedMarriageTypes: [], rejectAllForExistingMarriageConflict: false };
  }
  if (existingTypes.some(isMarriageRelationshipType)) {
    return {
      acceptedProposals: [],
      rejectedMarriageTypes: proposals.map(proposal => proposal.type).filter(isMarriageRelationshipType),
      rejectAllForExistingMarriageConflict: true,
    };
  }
  const rejectedMarriageTypes = proposals.map(proposal => proposal.type).filter(isMarriageRelationshipType);
  return {
    acceptedProposals: proposals.filter(proposal => !isMarriageRelationshipType(proposal.type)),
    rejectedMarriageTypes,
    rejectAllForExistingMarriageConflict: false,
  };
}

/** Group all candidate types for one unordered name pair without delimiter collisions. */
export function groupRelationshipProposalsByPair(
  proposals: readonly NormalizedRelationshipProposal[],
): NormalizedRelationshipProposal[][] {
  const groups = new Map<string, NormalizedRelationshipProposal[]>();
  for (const proposal of proposals) {
    const [a, b] = [proposal.source, proposal.target].sort();
    const key = JSON.stringify([a, b]);
    const group = groups.get(key) || [];
    group.push(proposal);
    groups.set(key, group);
  }
  return [...groups.values()];
}

/**
 * Plan one pair-level candidate batch. Existing labels are retained, new labels
 * are capacity-checked as a group, and reverse-oriented descriptors are
 * mirrored into the first proposal's source/target orientation for one writer call.
 */
export function buildRelationshipProposalWritePlan(
  proposals: readonly NormalizedRelationshipProposal[],
  existingTypes: readonly string[],
  maximumTypes = MAX_RELATIONSHIP_TYPES_PER_PAIR,
): RelationshipProposalWritePlan | null {
  if (!proposals.length) return null;
  const source = proposals[0].source;
  const target = proposals[0].target;
  const pairKey = (left: string, right: string) => JSON.stringify([left, right].sort());
  const expectedPairKey = pairKey(source, target);
  if (proposals.some(item => pairKey(item.source, item.target) !== expectedPairKey)) return null;

  const nextTypes = [...new Set(existingTypes.map(value => String(value || '').trim()).filter(Boolean))];
  const active = new Set(nextTypes);
  const newProposals: NormalizedRelationshipProposal[] = [];
  for (const proposal of proposals) {
    const type = proposal.type.trim();
    if (!type || active.has(type)) continue;
    active.add(type);
    nextTypes.push(type);
    newProposals.push(proposal);
  }
  const details = newProposals.map(proposal => ({
    type: proposal.type,
    aIdentity: proposal.source === source ? proposal.sourceIdentity : proposal.targetIdentity,
    bIdentity: proposal.source === source ? proposal.targetIdentity : proposal.sourceIdentity,
    fullDescription: proposal.fullDescription,
  }));
  return {
    source, target, newProposals, nextTypes, details,
    exceedsTypeLimit: nextTypes.length > maximumTypes,
  };
}

function boundedText(value: unknown, field: string, maxLength: number, optional = true): string | undefined {
  if (value === undefined || value === null) {
    if (optional) return undefined;
    throw new Error(`${field}不能为空`);
  }
  if (typeof value !== 'string') throw new Error(`${field}必须是文本`);
  const normalized = value.trim();
  if (!normalized && !optional) throw new Error(`${field}不能为空`);
  if (normalized.length > maxLength) throw new Error(`${field}不能超过${maxLength}个字符`);
  return normalized;
}

/** Strictly normalize the editable descriptors without changing relation tags. */
export function normalizeRelationshipPresentations(
  activeTypes: readonly string[],
  input?: readonly RelationshipPresentationInput[],
): Map<string, RelationshipPresentationInput> {
  const active = new Set(activeTypes);
  const result = new Map<string, RelationshipPresentationInput>();
  if (input === undefined) return result;
  if (!Array.isArray(input)) throw new Error('关系身份描述必须为数组');
  for (const raw of input) {
    if (!raw || typeof raw !== 'object') throw new Error('关系身份描述格式无效');
    const type = boundedText(raw.type, '关系简称', 64, false)!;
    if (!active.has(type)) throw new Error(`关系简称“${type}”不在本次有效关系集合中`);
    if (result.has(type)) throw new Error(`关系简称“${type}”存在重复描述`);
    result.set(type, {
      type,
      aIdentity: boundedText(raw.aIdentity, '人物A身份称谓', 80),
      bIdentity: boundedText(raw.bIdentity, '人物B身份称谓', 80),
      fullDescription: boundedText(raw.fullDescription, '完整关系说明', 600),
    });
  }
  return result;
}

export interface MirroredRelationshipPresentationRecord {
  type: string;
  selfIdentity?: string;
  otherIdentity?: string;
  fullDescription?: string;
}

export type RelationshipPresentationOrientation = 'A_TO_B' | 'B_TO_A';
export type RelationshipPresentationFields = Pick<MirroredRelationshipPresentationRecord,
  'selfIdentity' | 'otherIdentity' | 'fullDescription'>;

/**
 * Merge one explicit relationship edit into one endpoint's prior projection.
 * Undefined means "not supplied" and preserves old text; an explicit empty
 * string means the player deliberately cleared that field.
 */
export function mergeRelationshipPresentationFields(
  prior: RelationshipPresentationFields | null | undefined,
  detail: RelationshipPresentationInput,
  orientation: RelationshipPresentationOrientation,
): RelationshipPresentationFields {
  const selfIdentity = orientation === 'A_TO_B' ? detail.aIdentity : detail.bIdentity;
  const otherIdentity = orientation === 'A_TO_B' ? detail.bIdentity : detail.aIdentity;
  return {
    selfIdentity: selfIdentity ?? prior?.selfIdentity ?? '',
    otherIdentity: otherIdentity ?? prior?.otherIdentity ?? '',
    fullDescription: detail.fullDescription ?? prior?.fullDescription ?? '',
  };
}

/**
 * Compare the same relationship as seen from both endpoint perspectives.
 * Missing/blank legacy fields are incomplete evidence, not a conflict. More
 * than one distinct non-empty value for a directional field is a conflict.
 */
function collectCanonicalRelationshipPresentationValues(
  localRows: readonly MirroredRelationshipPresentationRecord[] | null | undefined,
  reverseRows: readonly MirroredRelationshipPresentationRecord[] | null | undefined,
  type: string,
): { aIdentity: Set<string>; bIdentity: Set<string>; fullDescription: Set<string> } {
  const canonical = {
    aIdentity: new Set<string>(),
    bIdentity: new Set<string>(),
    fullDescription: new Set<string>(),
  };
  const add = (set: Set<string>, value: unknown) => {
    if (typeof value !== 'string') return;
    const normalized = value.trim();
    if (normalized) set.add(normalized);
  };
  for (const row of localRows || []) {
    if (!row || row.type !== type) continue;
    add(canonical.aIdentity, row.selfIdentity);
    add(canonical.bIdentity, row.otherIdentity);
    add(canonical.fullDescription, row.fullDescription);
  }
  for (const row of reverseRows || []) {
    if (!row || row.type !== type) continue;
    // Reverse projection: its self is canonical B and its other is canonical A.
    add(canonical.aIdentity, row.otherIdentity);
    add(canonical.bIdentity, row.selfIdentity);
    add(canonical.fullDescription, row.fullDescription);
  }
  return canonical;
}

/**
 * Stable, side-aware snapshot token for stale-editor and stale-confirmation
 * detection. Unlike conflict adjudication, this preserves which endpoint row
 * carried each value, blank/missing mirrors, and duplicate row counts.
 */
export function fingerprintMirroredRelationshipPresentation(
  localRows: readonly MirroredRelationshipPresentationRecord[] | null | undefined,
  reverseRows: readonly MirroredRelationshipPresentationRecord[] | null | undefined,
  type: string,
): string {
  const normalize = (value: unknown): string => typeof value === 'string' ? value.trim() : '';
  const sideSnapshot = (
    rows: readonly MirroredRelationshipPresentationRecord[] | null | undefined,
    reverse: boolean,
  ) => (rows || [])
    .filter(row => !!row && row.type === type)
    .map(row => ({
      aIdentity: normalize(reverse ? row.otherIdentity : row.selfIdentity),
      bIdentity: normalize(reverse ? row.selfIdentity : row.otherIdentity),
      fullDescription: normalize(row.fullDescription),
    }))
    .sort((left, right) => JSON.stringify(left).localeCompare(JSON.stringify(right)));
  return JSON.stringify({
    local: sideSnapshot(localRows, false),
    reverse: sideSnapshot(reverseRows, true),
  });
}

export function findMirroredRelationshipPresentationConflicts(
  localRows: readonly MirroredRelationshipPresentationRecord[] | null | undefined,
  reverseRows: readonly MirroredRelationshipPresentationRecord[] | null | undefined,
  type: string,
): string[] {
  const canonical = collectCanonicalRelationshipPresentationValues(localRows, reverseRows, type);
  const conflicts: string[] = [];
  if (canonical.aIdentity.size > 1) conflicts.push('人物A身份称谓');
  if (canonical.bIdentity.size > 1) conflicts.push('人物B身份称谓');
  if (canonical.fullDescription.size > 1) conflicts.push('完整关系说明');
  return conflicts;
}

/**
 * Accept a generated relationship only when both endpoints are known and the
 * exact evidence text occurs in the accepted source narrative. Reverse or
 * repeated candidates are coalesced only when their canonical descriptors
 * agree; conflicting descriptions reject the entire pair/type candidate.
 */
export function validateRelationshipProposals(
  proposals: unknown,
  evidenceText: string,
  allowedNames: readonly string[],
): NormalizedRelationshipProposal[] {
  if (!Array.isArray(proposals) || proposals.length > 64 || !evidenceText || !allowedNames.length) return [];
  const allowed = new Set(allowedNames);
  const normalizedNameCounts = new Map<string, number>();
  for (const name of allowedNames) {
    const normalized = normalizeCharacterDisplayName(name);
    if (normalized) normalizedNameCounts.set(normalized, (normalizedNameCounts.get(normalized) || 0) + 1);
  }
  const groups = new Map<string, {
    first: NormalizedRelationshipProposal;
    sourceIsA: boolean;
    aIdentities: Set<string>;
    bIdentities: Set<string>;
    descriptions: Set<string>;
    conflicted: boolean;
  }>();
  for (const raw of proposals) {
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as Record<string, unknown>;
    try {
      const source = boundedText(item.source, '关系来源人物', 80, false)!;
      const target = boundedText(item.target, '关系目标人物', 80, false)!;
      const type = boundedText(item.type, '关系简称', 64, false)!;
      const evidence = boundedText(item.evidence, '关系证据原文', 240, false)!;
      if (source === target || !allowed.has(source) || !allowed.has(target)) continue;
      // A legacy NFKC/case/whitespace collision makes display-name resolution ambiguous.
      if (normalizedNameCounts.get(normalizeCharacterDisplayName(source)) !== 1
          || normalizedNameCounts.get(normalizeCharacterDisplayName(target)) !== 1) continue;
      const evidenceDecision = classifyRelationshipEvidence({ evidenceText, evidence, source, target, type });
      if (evidenceDecision.status !== 'NO_KNOWN_AMBIGUITY') continue;
      const sourceIdentity = boundedText(item.sourceIdentity, '来源人物身份称谓', 80);
      const targetIdentity = boundedText(item.targetIdentity, '目标人物身份称谓', 80);
      const fullDescription = boundedText(item.fullDescription, '完整关系说明', 600);
      const [endpointA, endpointB] = [source, target].sort();
      const key = JSON.stringify([endpointA, endpointB, type]);
      const sourceIsA = source === endpointA;
      let group = groups.get(key);
      if (!group) {
        const first: NormalizedRelationshipProposal = {
          source, target, type, sourceIdentity, targetIdentity, fullDescription, evidence,
        };
        group = {
          first, sourceIsA,
          aIdentities: new Set<string>(), bIdentities: new Set<string>(),
          descriptions: new Set<string>(), conflicted: false,
        };
        groups.set(key, group);
      }
      const canonicalA = sourceIsA ? sourceIdentity : targetIdentity;
      const canonicalB = sourceIsA ? targetIdentity : sourceIdentity;
      if (canonicalA) group.aIdentities.add(canonicalA);
      if (canonicalB) group.bIdentities.add(canonicalB);
      if (fullDescription) group.descriptions.add(fullDescription);
      if (group.aIdentities.size > 1 || group.bIdentities.size > 1 || group.descriptions.size > 1) {
        group.conflicted = true;
      }
    } catch {
      // Invalid candidate records are rejected individually; they never block
      // the surrounding narrative or valid independent candidates.
    }
  }
  const result: NormalizedRelationshipProposal[] = [];
  for (const group of groups.values()) {
    if (group.conflicted) continue;
    const aIdentity = [...group.aIdentities][0];
    const bIdentity = [...group.bIdentities][0];
    result.push({
      ...group.first,
      sourceIdentity: group.sourceIsA ? aIdentity : bIdentity,
      targetIdentity: group.sourceIsA ? bIdentity : aIdentity,
      fullDescription: [...group.descriptions][0],
    });
  }
  return result;
}
