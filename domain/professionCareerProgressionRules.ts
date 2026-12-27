import type { Character } from '../types';
import '../domain/v493ModelExtensions';
import type { ProfessionDefinitionV1, ProfessionPromotionRuleV1, ProfessionSkillNodeV1 } from './professionDefinitionCatalog';
import { validateProfessionDefinitionV1 } from './professionDefinitionCatalog';
import { resolveProfessionQualificationCredentialStatusV1 } from './professionQualificationRules';
import { validateCharacterProfessionCredentialLedgerV1 } from './professionQualificationCharacterLedger';

export interface ProfessionCareerPromotionSkillEvidenceV1 {
  nodeId: string;
  skillId: string;
  skillTier: number;
  abilityDefinitionId?: string;
}

export interface ProfessionCareerPromotionReceiptV1 {
  schemaVersion: 1;
  receiptId: string;
  requestId: string;
  sourceEventId: string;
  characterId: string;
  professionDefinitionId: string;
  professionDefinitionVersion: number;
  fromGrade: number;
  toGrade: number;
  promotedAtWorldHours: number;
  skillEvidence: ProfessionCareerPromotionSkillEvidenceV1[];
  qualificationCredentialIds: string[];
  verifiedServiceHours?: number;
  evidenceFingerprint: string;
}

export interface ProfessionCareerProgressionV1 {
  schemaVersion: 1;
  progressionId: string;
  characterId: string;
  professionDefinitionId: string;
  professionDefinitionVersion: number;
  careerTrack: ProfessionDefinitionV1['careerTrack'];
  initialCareerGrade: 1;
  currentCareerGrade: number;
  startedAtWorldHours: number;
  updatedAtWorldHours: number;
  entryEvidenceFingerprint: string;
  promotionReceipts: ProfessionCareerPromotionReceiptV1[];
}

export type ProfessionCareerPromotionEligibilityV1 =
  | { status: 'ELIGIBLE'; reasons: []; rule: ProfessionPromotionRuleV1; skillEvidence: ProfessionCareerPromotionSkillEvidenceV1[]; qualificationCredentialIds: string[]; verifiedServiceHours?: number; }
  | { status: 'BLOCKED'; reasons: string[]; }
  | { status: 'UNKNOWN'; reasons: string[]; };

export const PROFESSION_CAREER_PROGRESSION_RULESET_V1 = {
  schemaVersion: 1 as const,
  maximumProgressionsPerCharacter: 128,
  maximumPromotionReceiptsPerProgression: 256,
  maximumSkillEvidencePerPromotion: 128,
  maximumQualificationEvidencePerPromotion: 64,
};

const ID_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._:-]{2,159}$/u;
const FINGERPRINT_PATTERN = /^[a-f0-9]{8}$/u;
const isRecord = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);
const validId = (value: unknown): value is string => typeof value === 'string' && ID_PATTERN.test(value);
const validHour = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0;
const careerTierCap = (track: ProfessionDefinitionV1['careerTrack']): number => track === 'life' ? 5 : 12;

function stableJson(value: unknown): string {
  if (Array.isArray(value)) return '[' + value.map(stableJson).join(',') + ']';
  if (isRecord(value)) return '{' + Object.keys(value).sort().map(key => JSON.stringify(key) + ':' + stableJson(value[key])).join(',') + '}';
  return JSON.stringify(value) ?? 'null';
}

export function fingerprintProfessionCareerEvidenceV1(value: unknown): string {
  const source = stableJson(value);
  let hash = 2166136261;
  for (let index = 0; index < source.length; index += 1) {
    hash ^= source.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

function validatePromotionReceiptShape(
  receipt: unknown,
  progression: ProfessionCareerProgressionV1,
  previousGrade: number,
  previousAt: number,
  nowWorldHours: number,
): string[] {
  if (!isRecord(receipt)) return ['PROFESSION_CAREER_RECEIPT_NOT_OBJECT'];
  const errors: string[] = [];
  if (receipt.schemaVersion !== 1 || !validId(receipt.receiptId) || !validId(receipt.requestId)
    || !validId(receipt.sourceEventId) || receipt.characterId !== progression.characterId
    || receipt.professionDefinitionId !== progression.professionDefinitionId
    || receipt.professionDefinitionVersion !== progression.professionDefinitionVersion) {
    errors.push('PROFESSION_CAREER_RECEIPT_IDENTITY_INVALID');
  }
  if (receipt.fromGrade !== previousGrade || receipt.toGrade !== previousGrade + 1
    || !Number.isInteger(receipt.toGrade) || (receipt.toGrade as number) > careerTierCap(progression.careerTrack)) {
    errors.push('PROFESSION_CAREER_RECEIPT_GRADE_CHAIN_INVALID');
  }
  if (!validHour(receipt.promotedAtWorldHours) || (receipt.promotedAtWorldHours as number) < previousAt
    || (receipt.promotedAtWorldHours as number) > nowWorldHours) {
    errors.push('PROFESSION_CAREER_RECEIPT_TIME_INVALID');
  }
  if (!Array.isArray(receipt.skillEvidence) || receipt.skillEvidence.length > PROFESSION_CAREER_PROGRESSION_RULESET_V1.maximumSkillEvidencePerPromotion
    || !receipt.skillEvidence.every(row => isRecord(row) && validId(row.nodeId) && validId(row.skillId)
      && Number.isInteger(row.skillTier) && (row.skillTier as number) >= 1
      && (row.abilityDefinitionId === undefined || validId(row.abilityDefinitionId)))) {
    errors.push('PROFESSION_CAREER_RECEIPT_SKILL_EVIDENCE_INVALID');
  }
  if (Array.isArray(receipt.skillEvidence)
    && new Set(receipt.skillEvidence.filter(isRecord).map(row => row.nodeId)).size !== receipt.skillEvidence.length) {
    errors.push('PROFESSION_CAREER_RECEIPT_SKILL_NODE_DUPLICATE');
  }
  if (!Array.isArray(receipt.qualificationCredentialIds)
    || receipt.qualificationCredentialIds.length > PROFESSION_CAREER_PROGRESSION_RULESET_V1.maximumQualificationEvidencePerPromotion
    || !receipt.qualificationCredentialIds.every(validId)
    || new Set(receipt.qualificationCredentialIds).size !== receipt.qualificationCredentialIds.length) {
    errors.push('PROFESSION_CAREER_RECEIPT_QUALIFICATION_EVIDENCE_INVALID');
  }
  if (receipt.verifiedServiceHours !== undefined
    && (typeof receipt.verifiedServiceHours !== 'number' || !Number.isFinite(receipt.verifiedServiceHours) || receipt.verifiedServiceHours < 0)) {
    errors.push('PROFESSION_CAREER_RECEIPT_SERVICE_HOURS_INVALID');
  }
  if (!FINGERPRINT_PATTERN.test(String(receipt.evidenceFingerprint || ''))) errors.push('PROFESSION_CAREER_RECEIPT_FINGERPRINT_INVALID');
  return errors;
}

export function validateCharacterProfessionCareerProgressionLedgerV1(input: {
  characterId: string;
  progressions: unknown;
  nowWorldHours: number;
}): { ok: true; progressions: ProfessionCareerProgressionV1[] } | { ok: false; errors: string[] } {
  if (!validId(input?.characterId) || !validHour(input?.nowWorldHours) || !Array.isArray(input?.progressions)
    || input.progressions.length > PROFESSION_CAREER_PROGRESSION_RULESET_V1.maximumProgressionsPerCharacter) {
    return { ok: false, errors: ['PROFESSION_CAREER_LEDGER_INVALID'] };
  }
  const errors: string[] = [];
  const progressionIds = new Set<string>();
  const professionIds = new Set<string>();
  const validated: ProfessionCareerProgressionV1[] = [];
  for (const raw of input.progressions) {
    if (!isRecord(raw)) {
      errors.push('PROFESSION_CAREER_RECORD_NOT_OBJECT');
      continue;
    }
    const row = raw as unknown as ProfessionCareerProgressionV1;
    if (row.schemaVersion !== 1 || !validId(row.progressionId) || !validId(row.characterId)
      || row.characterId !== input.characterId || !validId(row.professionDefinitionId)
      || !Number.isSafeInteger(row.professionDefinitionVersion) || row.professionDefinitionVersion < 1
      || !['life', 'cultivation'].includes(row.careerTrack)
      || row.initialCareerGrade !== 1 || !Number.isInteger(row.currentCareerGrade)
      || row.currentCareerGrade < 1 || row.currentCareerGrade > careerTierCap(row.careerTrack)
      || !validHour(row.startedAtWorldHours) || !validHour(row.updatedAtWorldHours)
      || row.updatedAtWorldHours < row.startedAtWorldHours || row.updatedAtWorldHours > input.nowWorldHours
      || !FINGERPRINT_PATTERN.test(String(row.entryEvidenceFingerprint || ''))
      || !Array.isArray(row.promotionReceipts)
      || row.promotionReceipts.length > PROFESSION_CAREER_PROGRESSION_RULESET_V1.maximumPromotionReceiptsPerProgression) {
      errors.push('PROFESSION_CAREER_RECORD_INVALID');
      continue;
    }
    if (progressionIds.has(row.progressionId)) errors.push('PROFESSION_CAREER_PROGRESSION_ID_DUPLICATE');
    progressionIds.add(row.progressionId);
    if (professionIds.has(row.professionDefinitionId)) errors.push('PROFESSION_CAREER_DEFINITION_DUPLICATE');
    professionIds.add(row.professionDefinitionId);
    const receiptIds = new Set<string>(), requestIds = new Set<string>(), sourceIds = new Set<string>();
    let grade: number = row.initialCareerGrade, previousAt = row.startedAtWorldHours;
    for (const receipt of row.promotionReceipts) {
      errors.push(...validatePromotionReceiptShape(receipt, row, grade, previousAt, input.nowWorldHours));
      if (isRecord(receipt)) {
        if (typeof receipt.receiptId === 'string' && receiptIds.has(receipt.receiptId)) errors.push('PROFESSION_CAREER_RECEIPT_DUPLICATE');
        if (typeof receipt.requestId === 'string' && requestIds.has(receipt.requestId)) errors.push('PROFESSION_CAREER_REQUEST_DUPLICATE');
        if (typeof receipt.sourceEventId === 'string' && sourceIds.has(receipt.sourceEventId)) errors.push('PROFESSION_CAREER_SOURCE_DUPLICATE');
        if (typeof receipt.receiptId === 'string') receiptIds.add(receipt.receiptId);
        if (typeof receipt.requestId === 'string') requestIds.add(receipt.requestId);
        if (typeof receipt.sourceEventId === 'string') sourceIds.add(receipt.sourceEventId);
        if (Number.isInteger(receipt.toGrade)) grade = receipt.toGrade as number;
        if (validHour(receipt.promotedAtWorldHours)) previousAt = receipt.promotedAtWorldHours as number;
      }
    }
    if (row.currentCareerGrade !== grade || row.updatedAtWorldHours !== previousAt) errors.push('PROFESSION_CAREER_CURRENT_GRADE_READBACK_MISMATCH');
    validated.push(structuredClone(row));
  }
  return errors.length ? { ok: false, errors: [...new Set(errors)] } : { ok: true, progressions: validated };
}

export function validateProfessionCareerProgressionForDefinitionV1(input: {
  progression: ProfessionCareerProgressionV1;
  profession: ProfessionDefinitionV1;
  nowWorldHours: number;
}): string[] {
  const { progression, profession, nowWorldHours } = input;
  const errors = validateProfessionDefinitionV1(profession);
  if (errors.length) return [...new Set(errors)];
  if (progression.professionDefinitionId !== profession.id
    || progression.professionDefinitionVersion !== profession.definitionVersion
    || progression.careerTrack !== profession.careerTrack) errors.push('PROFESSION_CAREER_DEFINITION_BINDING_MISMATCH');
  if (!profession.careerGrades.some(row => row.tier === progression.currentCareerGrade)
    || progression.currentCareerGrade > profession.careerTierCap) errors.push('PROFESSION_CAREER_GRADE_OUT_OF_DEFINITION');
  const shape = validateCharacterProfessionCareerProgressionLedgerV1({
    characterId: progression.characterId, progressions: [progression], nowWorldHours,
  });
  if (!shape.ok) return [...new Set([...errors, ...shape.errors])];
  for (const receipt of progression.promotionReceipts || []) {
    const rule = profession.promotionRules.find(row => row.fromTier === receipt.fromGrade && row.toTier === receipt.toGrade);
    if (!rule) {
      errors.push('PROFESSION_CAREER_PROMOTION_RULE_NOT_FOUND');
      continue;
    }
    const requiredNodes = requiredSkillNodeClosure(profession, rule.requiredSkillNodeIds);
    const requiredSkillIds = new Set((requiredNodes || []).map(row => row.nodeId));
    const recordedSkillIds = new Set(receipt.skillEvidence.map(row => row.nodeId));
    if (!requiredNodes || requiredSkillIds.size !== recordedSkillIds.size
      || [...requiredSkillIds].some(id => !recordedSkillIds.has(id))) {
      errors.push('PROFESSION_CAREER_PROMOTION_SKILL_EVIDENCE_MISMATCH');
    }
    const requiredQualifications = new Set(rule.requiredQualificationIds);
    const recordedQualifications = new Set(receipt.qualificationCredentialIds);
    if (requiredQualifications.size !== recordedQualifications.size
      || [...requiredQualifications].some(id => !recordedQualifications.has(id))) {
      errors.push('PROFESSION_CAREER_PROMOTION_QUALIFICATION_EVIDENCE_MISMATCH');
    }
    if (rule.minimumServiceHours !== undefined && rule.minimumServiceHours > 0
      && (!validHour(receipt.verifiedServiceHours) || receipt.verifiedServiceHours < rule.minimumServiceHours)) {
      errors.push('PROFESSION_CAREER_PROMOTION_SERVICE_EVIDENCE_MISSING');
    }
    const evidence = {
      skillEvidence: receipt.skillEvidence,
      qualificationCredentialIds: receipt.qualificationCredentialIds,
      ...(receipt.verifiedServiceHours !== undefined ? { verifiedServiceHours: receipt.verifiedServiceHours } : {}),
    };
    if (fingerprintProfessionCareerEvidenceV1(evidence) !== receipt.evidenceFingerprint) {
      errors.push('PROFESSION_CAREER_PROMOTION_EVIDENCE_FINGERPRINT_MISMATCH');
    }
  }
  return [...new Set(errors)];
}

export function createProfessionCareerProgressionV1(input: {
  characterId: string;
  profession: ProfessionDefinitionV1;
  startedAtWorldHours: number;
  entryEvidenceFingerprint: string;
}): ProfessionCareerProgressionV1 {
  const errors = validateProfessionDefinitionV1(input.profession);
  if (!validId(input.characterId) || !validHour(input.startedAtWorldHours)
    || !FINGERPRINT_PATTERN.test(input.entryEvidenceFingerprint)
    || errors.length > 0
    || input.profession.lifecycle !== 'active'
    || !input.profession.careerGrades.some(row => row.tier === 1)) {
    throw new Error('PROFESSION_CAREER_START_INVALID:' + errors.join('|'));
  }
  return {
    schemaVersion: 1,
    progressionId: 'career:' + fingerprintProfessionCareerEvidenceV1([input.characterId, input.profession.id, input.profession.definitionVersion]),
    characterId: input.characterId,
    professionDefinitionId: input.profession.id,
    professionDefinitionVersion: input.profession.definitionVersion,
    careerTrack: input.profession.careerTrack,
    initialCareerGrade: 1,
    currentCareerGrade: 1,
    startedAtWorldHours: input.startedAtWorldHours,
    updatedAtWorldHours: input.startedAtWorldHours,
    entryEvidenceFingerprint: input.entryEvidenceFingerprint,
    promotionReceipts: [],
  };
}

function requiredSkillNodeClosure(profession: ProfessionDefinitionV1, requiredIds: readonly string[]): ProfessionSkillNodeV1[] | null {
  const byId = new Map(profession.skillTree.nodes.map(node => [node.nodeId, node]));
  const found = new Map<string, ProfessionSkillNodeV1>();
  const visit = (id: string): boolean => {
    if (found.has(id)) return true;
    const node = byId.get(id);
    if (!node) return false;
    found.set(id, node);
    return node.prerequisiteNodeIds.every(visit);
  };
  return requiredIds.every(visit) ? [...found.values()].sort((a, b) => a.nodeId.localeCompare(b.nodeId)) : null;
}

export function resolveProfessionSkillNodeEvidenceV1(
  character: Character,
  node: ProfessionSkillNodeV1,
): { status: 'ok'; evidence: ProfessionCareerPromotionSkillEvidenceV1 } | { status: 'blocked' } | { status: 'unknown' } {
  if (!Array.isArray(character.skills)) return { status: 'unknown' };
  const skills = character.skills as unknown as Array<Record<string, unknown>>;
  const categoryMatches = skills.filter(skill => skill.category === node.skillCategory && skill.subCategory === node.skillSubCategory);
  if (!categoryMatches.length) return { status: 'blocked' };
  const rankMatches = categoryMatches.filter(skill => Number.isInteger(skill.tier) && Number(skill.tier) >= node.minimumSkillTier);
  if (node.abilityDefinitionId) {
    const exact = rankMatches.filter(skill => skill.definitionId === node.abilityDefinitionId);
    if (exact.length === 1 && validId(exact[0].id)) return { status: 'ok', evidence: {
      nodeId: node.nodeId, skillId: String(exact[0].id), skillTier: Number(exact[0].tier), abilityDefinitionId: node.abilityDefinitionId,
    } };
    if (exact.length > 1 || (exact.length === 1 && !validId(exact[0].id))
      || categoryMatches.some(skill => skill.definitionId === undefined)) return { status: 'unknown' };
    return { status: 'blocked' };
  }
  if (rankMatches.length === 1 && validId(rankMatches[0].id)) return { status: 'ok', evidence: {
    nodeId: node.nodeId, skillId: String(rankMatches[0].id), skillTier: Number(rankMatches[0].tier),
  } };
  return rankMatches.length > 1 || (rankMatches.length === 1 && !validId(rankMatches[0].id))
    ? { status: 'unknown' } : { status: 'blocked' };
}

export function evaluateProfessionCareerPromotionEligibilityV1(input: {
  character: Character;
  progression: ProfessionCareerProgressionV1;
  profession: ProfessionDefinitionV1;
  nowWorldHours: number;
  verifiedServiceHours?: number;
}): ProfessionCareerPromotionEligibilityV1 {
  const { character, progression, profession, nowWorldHours } = input;
  const blocked: string[] = [], unknown: string[] = [];
  if (character.characterId !== progression.characterId || character.lifeStatus !== 'alive') blocked.push('PROFESSION_CAREER_CHARACTER_INVALID_OR_NOT_ALIVE');
  if (!validHour(nowWorldHours)) unknown.push('PROFESSION_CAREER_WORLD_HOUR_UNKNOWN');
  const errors = validateProfessionCareerProgressionForDefinitionV1({ progression, profession, nowWorldHours: validHour(nowWorldHours) ? nowWorldHours : 0 });
  if (errors.length || profession.lifecycle !== 'active') {
    unknown.push('PROFESSION_CAREER_SNAPSHOT_INVALID:' + errors.join('|'));
    return { status: 'UNKNOWN', reasons: [...new Set(unknown)] };
  }
  if (progression.currentCareerGrade >= profession.careerTierCap) blocked.push('PROFESSION_CAREER_AT_MAX_GRADE');
  const rules = profession.promotionRules.filter(row => row.fromTier === progression.currentCareerGrade);
  if (rules.length === 0) blocked.push('PROFESSION_CAREER_PROMOTION_RULE_NOT_DEFINED');
  if (rules.length > 1) unknown.push('PROFESSION_CAREER_PROMOTION_RULE_AMBIGUOUS');
  const rule = rules[0];
  let skillEvidence: ProfessionCareerPromotionSkillEvidenceV1[] = [];
  let qualificationCredentialIds: string[] = [];
  if (rule) {
    const nodes = requiredSkillNodeClosure(profession, rule.requiredSkillNodeIds);
    if (!nodes) unknown.push('PROFESSION_CAREER_SKILL_NODE_UNKNOWN');
    else for (const node of nodes) {
      const resolved = resolveProfessionSkillNodeEvidenceV1(character, node);
      if (resolved.status === 'blocked') blocked.push('PROFESSION_CAREER_SKILL_REQUIREMENT_NOT_MET:' + node.nodeId);
      else if (resolved.status === 'unknown') unknown.push('PROFESSION_CAREER_SKILL_EVIDENCE_AMBIGUOUS:' + node.nodeId);
      else skillEvidence.push(resolved.evidence);
    }
    if (rule.requiredQualificationIds.length) {
      const raw = (character as Character & { professionQualificationCredentials?: unknown }).professionQualificationCredentials;
      if (!Array.isArray(raw)) unknown.push('PROFESSION_CAREER_CREDENTIAL_LEDGER_NOT_MATERIALIZED');
      else {
        const ledger = validateCharacterProfessionCredentialLedgerV1({
          characterId: character.characterId!, credentials: raw,
          nowWorldHours: validHour(nowWorldHours) ? nowWorldHours : 0,
        });
        if (!ledger.ok) unknown.push('PROFESSION_CAREER_CREDENTIAL_LEDGER_INVALID:' + ledger.errors.join('|'));
        else for (const qualificationId of rule.requiredQualificationIds) {
          const matches = ledger.credentials.filter(row => row.qualificationId === qualificationId
            && row.professionDefinitionId === profession.id
            && row.professionDefinitionVersion === profession.definitionVersion
            && resolveProfessionQualificationCredentialStatusV1(row, nowWorldHours) === 'active');
          if (matches.length === 0) blocked.push('PROFESSION_CAREER_QUALIFICATION_NOT_HELD:' + qualificationId);
          else if (matches.length > 1) blocked.push('PROFESSION_CAREER_QUALIFICATION_NOT_UNIQUE:' + qualificationId);
          else qualificationCredentialIds.push(matches[0].credentialId);
        }
      }
    }
    if (rule.minimumServiceHours !== undefined && rule.minimumServiceHours > 0) {
      if (!validHour(input.verifiedServiceHours)) unknown.push('PROFESSION_CAREER_SERVICE_HOURS_NOT_MATERIALIZED');
      else if (input.verifiedServiceHours < rule.minimumServiceHours) blocked.push('PROFESSION_CAREER_SERVICE_HOURS_INSUFFICIENT');
    }
  }
  if (blocked.length) return { status: 'BLOCKED', reasons: [...new Set(blocked)] };
  if (unknown.length || !rule) return { status: 'UNKNOWN', reasons: [...new Set(unknown.length ? unknown : ['PROFESSION_CAREER_PROMOTION_UNKNOWN'])] };
  return { status: 'ELIGIBLE', reasons: [], rule, skillEvidence,
    qualificationCredentialIds, ...(input.verifiedServiceHours !== undefined ? { verifiedServiceHours: input.verifiedServiceHours } : {}) };
}

export function promoteProfessionCareerProgressionV1(input: {
  character: Character;
  progression: ProfessionCareerProgressionV1;
  profession: ProfessionDefinitionV1;
  nowWorldHours: number;
  requestId: string;
  sourceEventId: string;
  verifiedServiceHours?: number;
}): ProfessionCareerProgressionV1 {
  if (!validId(input.requestId) || !validId(input.sourceEventId) || !validHour(input.nowWorldHours)) {
    throw new Error('PROFESSION_CAREER_PROMOTION_IDENTITY_INVALID');
  }
  const prior = input.progression.promotionReceipts.find(row => row.requestId === input.requestId);
  if (prior) {
    if (prior.sourceEventId !== input.sourceEventId || prior.promotedAtWorldHours !== input.nowWorldHours) {
      throw new Error('PROFESSION_CAREER_PROMOTION_REQUEST_CONFLICT');
    }
    return structuredClone(input.progression);
  }
  if (input.progression.promotionReceipts.some(row => row.sourceEventId === input.sourceEventId)) {
    throw new Error('PROFESSION_CAREER_PROMOTION_SOURCE_CONFLICT');
  }
  const eligibility = evaluateProfessionCareerPromotionEligibilityV1(input);
  if (eligibility.status !== 'ELIGIBLE') throw new Error('PROFESSION_CAREER_PROMOTION_NOT_ELIGIBLE:' + eligibility.status + ':' + eligibility.reasons.join('|'));
  const receiptId = 'career-promotion:' + fingerprintProfessionCareerEvidenceV1([input.progression.progressionId, input.requestId]);
  const evidence = {
    skillEvidence: eligibility.skillEvidence,
    qualificationCredentialIds: eligibility.qualificationCredentialIds,
    ...(eligibility.verifiedServiceHours !== undefined ? { verifiedServiceHours: eligibility.verifiedServiceHours } : {}),
  };
  const receipt: ProfessionCareerPromotionReceiptV1 = {
    schemaVersion: 1, receiptId, requestId: input.requestId, sourceEventId: input.sourceEventId,
    characterId: input.character.characterId!, professionDefinitionId: input.profession.id,
    professionDefinitionVersion: input.profession.definitionVersion,
    fromGrade: eligibility.rule.fromTier, toGrade: eligibility.rule.toTier,
    promotedAtWorldHours: input.nowWorldHours, ...evidence,
    evidenceFingerprint: fingerprintProfessionCareerEvidenceV1(evidence),
  };
  const next: ProfessionCareerProgressionV1 = {
    ...structuredClone(input.progression), currentCareerGrade: receipt.toGrade,
    updatedAtWorldHours: input.nowWorldHours,
    promotionReceipts: [...input.progression.promotionReceipts, receipt],
  };
  const errors = validateProfessionCareerProgressionForDefinitionV1({ progression: next, profession: input.profession, nowWorldHours: input.nowWorldHours });
  if (errors.length) throw new Error('PROFESSION_CAREER_PROMOTION_POSTCONDITION_FAILED:' + errors.join('|'));
  return next;
}

export function resolveCharacterProfessionCareerProgressionV1(
  character: Character | undefined,
  professionDefinitionId: string,
  professionDefinitionVersion: number,
): ProfessionCareerProgressionV1 | null {
  if (!character || !Array.isArray((character as Character & { professionCareerProgressions?: unknown }).professionCareerProgressions)) return null;
  const matches = (character as Character & { professionCareerProgressions: ProfessionCareerProgressionV1[] })
    .professionCareerProgressions.filter(row => isRecord(row)
      && row.professionDefinitionId === professionDefinitionId
      && row.professionDefinitionVersion === professionDefinitionVersion);
  return matches.length === 1 ? structuredClone(matches[0]) : null;
}
