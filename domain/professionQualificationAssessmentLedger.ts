import type { Character, Country } from '../types';
import { isValidCharacterId } from './characterIdentity';
import { assertWorldTextAllowed } from './worldContentPolicy';
import {
  deriveFactionRosterLayers,
  normalizeLegacyFactionLeadership,
} from './factionIdentityRules';
import { findWorldFactionLocations } from './worldTerritory';
import {
  resolveCurrentProfessionDefinitionCatalogV1,
  type ProfessionDefinitionLibraryStateV1,
} from './professionDefinitionLibrary';
import {
  resolveCurrentProfessionQualificationCatalogV1,
  type ProfessionQualificationLibraryStateV1,
} from './professionQualificationLibrary';
import type {
  ProfessionQualificationAssessmentEvidenceV1,
  ProfessionQualificationAssessmentKindV1,
  ProfessionQualificationDefinitionV1,
  ProfessionQualificationIssuerKindV1,
} from './professionQualificationRules';
import {
  resolveCurrentProfessionQualificationIssuerRegistryV1,
  resolveProfessionQualificationIssuerSnapshotV1,
  validateProfessionQualificationIssuerRegistryStateV1,
  type ProfessionQualificationIssuerRegistryStateV1,
} from './professionQualificationIssuerRegistry';

export interface ProfessionQualificationAssessmentReviewerAuthorityV1 {
  reviewerCharacterId: string;
  issuerFactionId: string;
  roleKinds: Array<'controller' | 'owner' | 'manager' | 'supervisor' | 'executive'>;
  positionTiers: number[];
}

export interface ProfessionQualificationAssessmentPolicySnapshotV1 {
  allowedAssessmentKinds: ProfessionQualificationAssessmentKindV1[];
  minimumScore: number;
  minimumReviewerCount: 1 | 2 | 3;
}

export interface ProfessionQualificationAssessmentEventV1 {
  schemaVersion: 1;
  assessmentId: string;
  revision: number;
  candidateCharacterId: string;
  qualificationId: string;
  qualificationDefinitionVersion: number;
  professionDefinitionId: string;
  professionDefinitionVersion: number;
  issuerId: string;
  issuerKind: ProfessionQualificationIssuerKindV1;
  issuerVersion: number;
  issuerRegistryRevision: number;
  issuerStatus: 'registered' | 'accredited';
  assessmentKind: ProfessionQualificationAssessmentKindV1;
  score: number;
  minimumScore: number;
  outcome: 'passed' | 'failed';
  assessedAtWorldHours: number;
  actorCharacterId: string;
  reviewerCharacterIds: string[];
  reviewerAuthority: ProfessionQualificationAssessmentReviewerAuthorityV1[];
  evidenceReferenceIds: string[];
  requestId: string;
}

export interface ProfessionQualificationAssessmentLedgerStateV1 {
  schemaVersion: 1;
  revision: number;
  records: ProfessionQualificationAssessmentEventV1[];
}

export interface ProfessionQualificationAssessmentLedgerContextV1 {
  countries: readonly Country[];
  characters: readonly Character[];
  professionDefinitionLibrary: ProfessionDefinitionLibraryStateV1;
  professionQualificationLibrary: ProfessionQualificationLibraryStateV1;
  professionQualificationIssuerRegistry: ProfessionQualificationIssuerRegistryStateV1;
}

export interface AppendProfessionQualificationAssessmentInputV1 {
  assessmentId: string;
  candidateCharacterId: string;
  qualificationId: string;
  expectedQualificationDefinitionVersion: number;
  expectedProfessionDefinitionVersion: number;
  issuerId: string;
  assessmentKind: ProfessionQualificationAssessmentKindV1;
  score: number;
  assessedAtWorldHours: number;
  nowWorldHours: number;
  actorCharacterId: string;
  reviewerCharacterIds: string[];
  evidenceReferenceIds: string[];
  expectedRevision: number;
  requestId: string;
}

const ID_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._:-]{2,119}$/u;
const REQUEST_ID_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._:-]{5,159}$/u;
const ASSESSMENT_KINDS = new Set<ProfessionQualificationAssessmentKindV1>([
  'written-exam', 'practical-exam', 'portfolio-review', 'competency-review',
]);
const REVIEWER_ROLES = new Set(['controller', 'owner', 'manager', 'supervisor', 'executive']);
const MAX_ASSESSMENT_REVIEWERS = 8;
const MAX_ASSESSMENT_EVIDENCE_REFERENCES = 32;

function clone<T>(value: T): T {
  return structuredClone(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

export function createEmptyProfessionQualificationAssessmentLedgerV1(): ProfessionQualificationAssessmentLedgerStateV1 {
  return { schemaVersion: 1, revision: 0, records: [] };
}

function resolveQualificationContext(
  context: ProfessionQualificationAssessmentLedgerContextV1,
  qualificationId: string,
): { definition: ProfessionQualificationDefinitionV1; profession: ReturnType<typeof resolveCurrentProfessionDefinitionCatalogV1>[number] } {
  const professions = resolveCurrentProfessionDefinitionCatalogV1(context.professionDefinitionLibrary);
  const definitions = resolveCurrentProfessionQualificationCatalogV1(
    context.professionQualificationLibrary, professions,
  );
  const definition = definitions.find(row => row.id === qualificationId);
  if (!definition) throw new Error('PROFESSION_QUALIFICATION_ASSESSMENT_QUALIFICATION_NOT_FOUND');
  const profession = professions.find(row => row.id === definition.professionDefinitionId);
  if (!profession) throw new Error('PROFESSION_QUALIFICATION_ASSESSMENT_PROFESSION_NOT_FOUND');
  if (definition.lifecycle !== 'active' || profession.lifecycle !== 'active') {
    throw new Error('PROFESSION_QUALIFICATION_ASSESSMENT_DEFINITION_NOT_ACTIVE');
  }
  return { definition, profession };
}

function resolveReviewerAuthority(
  issuerFaction: ReturnType<typeof findWorldFactionLocations>[number]['faction'],
  reviewerIds: readonly string[],
  candidateId: string,
  characters: readonly Character[],
): ProfessionQualificationAssessmentReviewerAuthorityV1[] {
  const normalizedFaction = normalizeLegacyFactionLeadership(issuerFaction);
  const layers = deriveFactionRosterLayers(normalizedFaction, characters);
  const liveCharacters = new Map(characters.map(row => [row.characterId, row]));
  const assignments = Array.isArray(normalizedFaction.roleAssignments) ? normalizedFaction.roleAssignments : [];
  const result: ProfessionQualificationAssessmentReviewerAuthorityV1[] = [];
  for (const reviewerId of reviewerIds) {
    if (reviewerId === candidateId) {
      throw new Error('PROFESSION_QUALIFICATION_ASSESSMENT_CANDIDATE_CANNOT_REVIEW');
    }
    if (!isValidCharacterId(reviewerId)) {
      throw new Error('PROFESSION_QUALIFICATION_ASSESSMENT_REVIEWER_ID_INVALID');
    }
    const reviewer = liveCharacters.get(reviewerId);
    if (!reviewer || reviewer.lifeStatus !== 'alive') {
      throw new Error('PROFESSION_QUALIFICATION_ASSESSMENT_REVIEWER_NOT_ALIVE');
    }
    const position = layers.positions.find(row => row.characterId === reviewerId);
    if (!position || position.unresolvedLegacy) {
      throw new Error('PROFESSION_QUALIFICATION_ASSESSMENT_REVIEWER_NOT_AUTHORIZED');
    }
    const roleKinds = new Set<string>();
    const positionTiers: number[] = [];
    for (const row of assignments) {
      if (row?.characterId !== reviewerId || !REVIEWER_ROLES.has(row.roleKind)) continue;
      if (['manager', 'supervisor', 'executive'].includes(row.roleKind)
        && (normalizedFaction.positionPolicy?.enabled !== true
          || typeof row.organizationPositionTier !== 'number'
          || !Number.isInteger(row.organizationPositionTier) || row.organizationPositionTier < 3)) {
        continue;
      }
      roleKinds.add(row.roleKind);
      if (typeof row.organizationPositionTier === 'number' && Number.isInteger(row.organizationPositionTier)) positionTiers.push(row.organizationPositionTier);
    }
    if (normalizedFaction.controllerCharacterId === reviewerId) roleKinds.add('controller');
    if (normalizedFaction.ownerCharacterId === reviewerId) roleKinds.add('owner');
    if (!roleKinds.size) throw new Error('PROFESSION_QUALIFICATION_ASSESSMENT_REVIEWER_ROLE_INSUFFICIENT');
    result.push({
      reviewerCharacterId: reviewerId,
      issuerFactionId: normalizedFaction.id,
      roleKinds: [...roleKinds].sort() as ProfessionQualificationAssessmentReviewerAuthorityV1['roleKinds'],
      positionTiers: [...new Set(positionTiers)].sort((a, b) => a - b),
    });
  }
  return result;
}

export interface ProfessionQualificationAssessmentReviewerOptionV1
  extends ProfessionQualificationAssessmentReviewerAuthorityV1 {
  characterName: string;
}

/** Lists only live Characters with a current qualifying organizational appointment in this issuer Faction. */
export function resolveProfessionQualificationAssessmentReviewerOptionsV1(
  countries: readonly Country[],
  characters: readonly Character[],
  issuerId: string,
  candidateCharacterId: string,
): ProfessionQualificationAssessmentReviewerOptionV1[] {
  const locations = findWorldFactionLocations(countries, issuerId);
  if (locations.length !== 1) {
    throw new Error(locations.length
      ? 'PROFESSION_QUALIFICATION_ASSESSMENT_ISSUER_AMBIGUOUS'
      : 'PROFESSION_QUALIFICATION_ASSESSMENT_ISSUER_NOT_FOUND');
  }
  const faction = locations[0].faction;
  const normalized = normalizeLegacyFactionLeadership(faction);
  const assignedIds = new Set<string>([
    normalized.controllerCharacterId || '',
    normalized.ownerCharacterId || '',
    ...(normalized.roleAssignments || [])
      .filter(row => REVIEWER_ROLES.has(row.roleKind))
      .map(row => row.characterId),
  ].filter(Boolean));
  const options: ProfessionQualificationAssessmentReviewerOptionV1[] = [];
  for (const character of characters) {
    if (!character.characterId || !assignedIds.has(character.characterId)
      || character.characterId === candidateCharacterId || character.lifeStatus !== 'alive') continue;
    try {
      const authority = resolveReviewerAuthority(
        faction, [character.characterId], candidateCharacterId, characters,
      )[0];
      options.push({ ...authority, characterName: character.name });
    } catch {
      // Invalid or insufficiently ranked appointments are intentionally not offered.
    }
  }
  return options.sort((a, b) => a.characterName.localeCompare(b.characterName, 'zh-Hans'));
}

function sameRequest(
  event: ProfessionQualificationAssessmentEventV1,
  input: AppendProfessionQualificationAssessmentInputV1,
): boolean {
  return event.assessmentId === input.assessmentId
    && event.candidateCharacterId === input.candidateCharacterId
    && event.qualificationId === input.qualificationId
    && event.qualificationDefinitionVersion === input.expectedQualificationDefinitionVersion
    && event.professionDefinitionVersion === input.expectedProfessionDefinitionVersion
    && event.issuerId === input.issuerId
    && event.assessmentKind === input.assessmentKind
    && event.score === input.score
    && event.assessedAtWorldHours === input.assessedAtWorldHours
    && event.actorCharacterId === input.actorCharacterId
    && JSON.stringify(event.reviewerCharacterIds) === JSON.stringify(input.reviewerCharacterIds)
    && JSON.stringify(event.evidenceReferenceIds) === JSON.stringify(input.evidenceReferenceIds)
    && event.requestId === input.requestId;
}

export function validateProfessionQualificationAssessmentLedgerV1(
  value: unknown,
  context: ProfessionQualificationAssessmentLedgerContextV1,
): string[] {
  const errors: string[] = [];
  if (!isRecord(value) || value.schemaVersion !== 1
    || typeof value.revision !== 'number' || !Number.isSafeInteger(value.revision) || value.revision < 0
    || !Array.isArray(value.records) || value.records.length > 20_000) {
    return ['PROFESSION_QUALIFICATION_ASSESSMENT_LEDGER_STATE_INVALID'];
  }
  if (Number(value.revision) !== value.records.length) errors.push('PROFESSION_QUALIFICATION_ASSESSMENT_LEDGER_REVISION_MISMATCH');
  const ids = new Set<string>();
  const requestIds = new Set<string>();
  let previousTime = -1;
  const issuerErrors = validateProfessionQualificationIssuerRegistryStateV1(
    context.professionQualificationIssuerRegistry, context.countries,
  );
  if (issuerErrors.length) errors.push('PROFESSION_QUALIFICATION_ASSESSMENT_ISSUER_REGISTRY_INVALID');
  const issuerRecords = Array.isArray(context.professionQualificationIssuerRegistry?.records)
    ? context.professionQualificationIssuerRegistry.records : [];
  let professions: ReturnType<typeof resolveCurrentProfessionDefinitionCatalogV1> = [];
  let qualifications: ProfessionQualificationDefinitionV1[] = [];
  try {
    professions = resolveCurrentProfessionDefinitionCatalogV1(context.professionDefinitionLibrary, { includeRetired: true });
    qualifications = resolveCurrentProfessionQualificationCatalogV1(
      context.professionQualificationLibrary, professions, { includeRetired: true },
    );
  } catch (error) {
    errors.push('PROFESSION_QUALIFICATION_ASSESSMENT_CATALOG_INVALID:'
      + (error instanceof Error ? error.message : String(error)));
  }
  for (let index = 0; index < value.records.length; index += 1) {
    const row = value.records[index] as ProfessionQualificationAssessmentEventV1;
    if (!isRecord(row) || row.schemaVersion !== 1 || typeof row.assessmentId !== 'string' || !ID_PATTERN.test(row.assessmentId)
      || !Number.isSafeInteger(row.revision) || row.revision !== index + 1
      || !isValidCharacterId(row.candidateCharacterId) || typeof row.qualificationId !== 'string' || !ID_PATTERN.test(row.qualificationId)
      || !Number.isSafeInteger(row.qualificationDefinitionVersion) || row.qualificationDefinitionVersion < 1
      || typeof row.professionDefinitionId !== 'string' || !ID_PATTERN.test(row.professionDefinitionId)
      || !Number.isSafeInteger(row.professionDefinitionVersion) || row.professionDefinitionVersion < 1
      || typeof row.issuerId !== 'string' || !ID_PATTERN.test(row.issuerId)
      || !['school', 'faction', 'government', 'independent-board'].includes(row.issuerKind)
      || !Number.isSafeInteger(row.issuerVersion) || row.issuerVersion < 1
      || !Number.isSafeInteger(row.issuerRegistryRevision) || row.issuerRegistryRevision < 1
      || !['registered', 'accredited'].includes(row.issuerStatus)
      || !ASSESSMENT_KINDS.has(row.assessmentKind)
      || !Number.isFinite(row.score) || row.score < 0 || row.score > 100
      || !Number.isFinite(row.minimumScore) || row.minimumScore < 0 || row.minimumScore > 100
      || row.outcome !== (row.score >= row.minimumScore ? 'passed' : 'failed')
      || !Number.isFinite(row.assessedAtWorldHours) || row.assessedAtWorldHours < 0
      || row.assessedAtWorldHours < previousTime
      || !isValidCharacterId(row.actorCharacterId)
      || !Array.isArray(row.reviewerCharacterIds) || row.reviewerCharacterIds.length < 1
      || row.reviewerCharacterIds.length > MAX_ASSESSMENT_REVIEWERS
      || new Set(row.reviewerCharacterIds).size !== row.reviewerCharacterIds.length
      || row.reviewerCharacterIds.some(id => !isValidCharacterId(id))
      || !row.reviewerCharacterIds.includes(row.actorCharacterId)
      || row.reviewerCharacterIds.includes(row.candidateCharacterId)
      || !Array.isArray(row.reviewerAuthority) || row.reviewerAuthority.length !== row.reviewerCharacterIds.length
      || !Array.isArray(row.evidenceReferenceIds) || row.evidenceReferenceIds.length < 1
      || row.evidenceReferenceIds.length > MAX_ASSESSMENT_EVIDENCE_REFERENCES
      || new Set(row.evidenceReferenceIds).size !== row.evidenceReferenceIds.length
      || row.evidenceReferenceIds.some(id => typeof id !== 'string' || !ID_PATTERN.test(id))
      || typeof row.requestId !== 'string' || !REQUEST_ID_PATTERN.test(row.requestId)) {
      errors.push('PROFESSION_QUALIFICATION_ASSESSMENT_RECORD_INVALID:' + index);
      continue;
    }
    for (const referenceId of row.evidenceReferenceIds) {
      try { assertWorldTextAllowed(referenceId, '职业资格考核材料引用 ID'); }
      catch { errors.push('PROFESSION_QUALIFICATION_ASSESSMENT_EVIDENCE_CONTENT_POLICY:' + row.assessmentId); }
    }
    previousTime = row.assessedAtWorldHours;
    if (ids.has(row.assessmentId)) errors.push('PROFESSION_QUALIFICATION_ASSESSMENT_ID_DUPLICATE:' + row.assessmentId);
    ids.add(row.assessmentId);
    if (requestIds.has(row.requestId)) errors.push('PROFESSION_QUALIFICATION_ASSESSMENT_REQUEST_DUPLICATE:' + row.requestId);
    requestIds.add(row.requestId);
    const definition = qualifications.find(item => item.id === row.qualificationId
      && item.definitionVersion === row.qualificationDefinitionVersion);
    const profession = professions.find(item => item.id === row.professionDefinitionId
      && item.definitionVersion === row.professionDefinitionVersion);
    if (!definition || !profession || definition.professionDefinitionId !== profession.id
      || !definition.assessmentPolicy.allowedAssessmentKinds.includes(row.assessmentKind)
      || definition.assessmentPolicy.minimumScore !== row.minimumScore
      || definition.assessmentPolicy.minimumReviewerCount > row.reviewerCharacterIds.length) {
      errors.push('PROFESSION_QUALIFICATION_ASSESSMENT_POLICY_REFERENCE_INVALID:' + row.assessmentId);
    }
    const pinnedRegistryEvent = issuerRecords[row.issuerRegistryRevision - 1];
    const issuerEvent = issuerRecords
      .filter(item => item.issuerId === row.issuerId && item.registryRevision <= row.issuerRegistryRevision)
      .at(-1);
    if (row.issuerRegistryRevision > (context.professionQualificationIssuerRegistry?.revision || 0)
      || !pinnedRegistryEvent || pinnedRegistryEvent.registryRevision !== row.issuerRegistryRevision
      || !issuerEvent || issuerEvent.version !== row.issuerVersion || issuerEvent.status !== row.issuerStatus
      || issuerEvent.issuerKind !== row.issuerKind) {
      errors.push('PROFESSION_QUALIFICATION_ASSESSMENT_ISSUER_REFERENCE_INVALID:' + row.assessmentId);
    }
    const authorityIds = new Set<string>();
    for (const authority of row.reviewerAuthority) {
      if (!isRecord(authority) || !isValidCharacterId(authority.reviewerCharacterId)
        || !row.reviewerCharacterIds.includes(authority.reviewerCharacterId)
        || authorityIds.has(authority.reviewerCharacterId) || authority.issuerFactionId !== row.issuerId
        || !Array.isArray(authority.roleKinds) || !authority.roleKinds.length
        || new Set(authority.roleKinds).size !== authority.roleKinds.length
        || authority.roleKinds.some(role => !REVIEWER_ROLES.has(role))
        || !Array.isArray(authority.positionTiers)
        || authority.positionTiers.some(tier => !Number.isInteger(tier) || tier < 1 || tier > 5)
        || authority.roleKinds.some(role => ['manager', 'supervisor', 'executive'].includes(role))
          && !authority.roleKinds.some(role => role === 'controller' || role === 'owner')
          && !authority.positionTiers.some(tier => tier >= 3)) {
        errors.push('PROFESSION_QUALIFICATION_ASSESSMENT_REVIEWER_AUTHORITY_INVALID:' + row.assessmentId);
        continue;
      }
      authorityIds.add(authority.reviewerCharacterId);
    }
    if (authorityIds.size !== row.reviewerCharacterIds.length) {
      errors.push('PROFESSION_QUALIFICATION_ASSESSMENT_REVIEWER_AUTHORITY_INCOMPLETE:' + row.assessmentId);
    }
  }
  return [...new Set(errors)];
}

export function appendProfessionQualificationAssessmentEventV1(
  state: ProfessionQualificationAssessmentLedgerStateV1,
  input: AppendProfessionQualificationAssessmentInputV1,
  context: ProfessionQualificationAssessmentLedgerContextV1,
): ProfessionQualificationAssessmentLedgerStateV1 {
  const currentErrors = validateProfessionQualificationAssessmentLedgerV1(state, context);
  if (currentErrors.length) throw new Error('PROFESSION_QUALIFICATION_ASSESSMENT_LEDGER_INVALID:' + currentErrors.join('|'));
  if (typeof input.assessmentId !== 'string' || !ID_PATTERN.test(input.assessmentId) || !isValidCharacterId(input.candidateCharacterId)
    || typeof input.qualificationId !== 'string' || !ID_PATTERN.test(input.qualificationId)
    || typeof input.issuerId !== 'string' || !ID_PATTERN.test(input.issuerId)
    || !isValidCharacterId(input.actorCharacterId) || typeof input.requestId !== 'string' || !REQUEST_ID_PATTERN.test(input.requestId)
    || !Number.isSafeInteger(input.expectedRevision) || input.expectedRevision < 0
    || !Number.isFinite(input.score) || input.score < 0 || input.score > 100
    || !Number.isFinite(input.assessedAtWorldHours) || input.assessedAtWorldHours < 0
    || !Number.isFinite(input.nowWorldHours) || input.nowWorldHours < input.assessedAtWorldHours
    || !Array.isArray(input.reviewerCharacterIds) || !Array.isArray(input.evidenceReferenceIds)
    || input.evidenceReferenceIds.length < 1
    || input.evidenceReferenceIds.length > MAX_ASSESSMENT_EVIDENCE_REFERENCES) {
    throw new Error('PROFESSION_QUALIFICATION_ASSESSMENT_INPUT_INVALID');
  }
  const prior = state.records.find(row => row.requestId === input.requestId);
  if (prior) {
    if (sameRequest(prior, input)) return clone(state);
    throw new Error('PROFESSION_QUALIFICATION_ASSESSMENT_REQUEST_ID_CONFLICT');
  }
  if (state.revision !== input.expectedRevision) {
    throw new Error('PROFESSION_QUALIFICATION_ASSESSMENT_REVISION_CONFLICT');
  }
  if (state.records.some(row => row.assessmentId === input.assessmentId)) {
    throw new Error('PROFESSION_QUALIFICATION_ASSESSMENT_ID_EXISTS');
  }
  const candidate = context.characters.find(row => row.characterId === input.candidateCharacterId);
  if (!candidate || candidate.lifeStatus !== 'alive') {
    throw new Error('PROFESSION_QUALIFICATION_ASSESSMENT_CANDIDATE_NOT_ALIVE');
  }
  const reviewers = input.reviewerCharacterIds;
  if (new Set(reviewers).size !== reviewers.length || reviewers.some(id => !isValidCharacterId(id))
    || reviewers.length < 1 || reviewers.length > MAX_ASSESSMENT_REVIEWERS
    || !reviewers.includes(input.actorCharacterId)) {
    throw new Error('PROFESSION_QUALIFICATION_ASSESSMENT_REVIEWERS_INVALID');
  }
  if (reviewers.some(id => id === input.candidateCharacterId)) {
    throw new Error('PROFESSION_QUALIFICATION_ASSESSMENT_CANDIDATE_CANNOT_REVIEW');
  }
  if (input.evidenceReferenceIds.length > MAX_ASSESSMENT_EVIDENCE_REFERENCES
    || new Set(input.evidenceReferenceIds).size !== input.evidenceReferenceIds.length
    || input.evidenceReferenceIds.some(id => typeof id !== 'string' || !ID_PATTERN.test(id))) {
    throw new Error('PROFESSION_QUALIFICATION_ASSESSMENT_EVIDENCE_REFERENCES_INVALID');
  }
  for (const referenceId of input.evidenceReferenceIds) {
    assertWorldTextAllowed(referenceId, '职业资格考核材料引用 ID');
  }
  const { definition, profession } = resolveQualificationContext(context, input.qualificationId);
  if (definition.definitionVersion !== input.expectedQualificationDefinitionVersion
    || profession.definitionVersion !== input.expectedProfessionDefinitionVersion) {
    throw new Error('PROFESSION_QUALIFICATION_ASSESSMENT_DEFINITION_VERSION_CONFLICT');
  }
  if (!ASSESSMENT_KINDS.has(input.assessmentKind)
    || !definition.assessmentPolicy.allowedAssessmentKinds.includes(input.assessmentKind)) {
    throw new Error('PROFESSION_QUALIFICATION_ASSESSMENT_KIND_NOT_ALLOWED');
  }
  const locations = findWorldFactionLocations(context.countries, input.issuerId);
  if (locations.length !== 1) {
    throw new Error(locations.length ? 'PROFESSION_QUALIFICATION_ASSESSMENT_ISSUER_AMBIGUOUS'
      : 'PROFESSION_QUALIFICATION_ASSESSMENT_ISSUER_NOT_FOUND');
  }
  const registryErrors = validateProfessionQualificationIssuerRegistryStateV1(
    context.professionQualificationIssuerRegistry, context.countries,
  );
  if (registryErrors.length) throw new Error('PROFESSION_QUALIFICATION_ASSESSMENT_ISSUER_REGISTRY_INVALID');
  const projection = resolveCurrentProfessionQualificationIssuerRegistryV1(
    context.professionQualificationIssuerRegistry, context.countries,
  ).find(row => row.issuerId === input.issuerId);
  if (!projection) throw new Error('PROFESSION_QUALIFICATION_ASSESSMENT_ISSUER_NOT_REGISTERED');
  if (definition.issuerPolicy.allowedIssuerKinds.includes(projection.issuerKind) === false
    || (definition.issuerPolicy.authorizedIssuerIds.length > 0
      && !definition.issuerPolicy.authorizedIssuerIds.includes(input.issuerId))
    || (definition.issuerPolicy.requiresAccreditedIssuer && !projection.accredited)) {
    throw new Error('PROFESSION_QUALIFICATION_ASSESSMENT_ISSUER_POLICY_REJECTED');
  }
  resolveProfessionQualificationIssuerSnapshotV1(
    context.professionQualificationIssuerRegistry, context.countries, input.issuerId, projection.issuerKind,
  );
  if (projection.status !== 'registered' && projection.status !== 'accredited') {
    throw new Error('PROFESSION_QUALIFICATION_ASSESSMENT_ISSUER_NOT_ACTIVE');
  }
  if (reviewers.length < definition.assessmentPolicy.minimumReviewerCount) {
    throw new Error('PROFESSION_QUALIFICATION_ASSESSMENT_REVIEWER_COUNT_INSUFFICIENT');
  }
  const reviewerAuthority = resolveReviewerAuthority(
    locations[0].faction, reviewers, input.candidateCharacterId, context.characters,
  );
  const event: ProfessionQualificationAssessmentEventV1 = {
    schemaVersion: 1,
    assessmentId: input.assessmentId,
    revision: state.revision + 1,
    candidateCharacterId: input.candidateCharacterId,
    qualificationId: definition.id,
    qualificationDefinitionVersion: definition.definitionVersion,
    professionDefinitionId: profession.id,
    professionDefinitionVersion: profession.definitionVersion,
    issuerId: input.issuerId,
    issuerKind: projection.issuerKind,
    issuerVersion: projection.version,
    issuerRegistryRevision: context.professionQualificationIssuerRegistry.revision,
    issuerStatus: projection.status,
    assessmentKind: input.assessmentKind,
    score: input.score,
    minimumScore: definition.assessmentPolicy.minimumScore,
    outcome: input.score >= definition.assessmentPolicy.minimumScore ? 'passed' : 'failed',
    assessedAtWorldHours: input.assessedAtWorldHours,
    actorCharacterId: input.actorCharacterId,
    reviewerCharacterIds: [...reviewers],
    reviewerAuthority,
    evidenceReferenceIds: [...input.evidenceReferenceIds],
    requestId: input.requestId,
  };
  const next = { schemaVersion: 1 as const, revision: state.revision + 1, records: [...state.records, event] };
  const errors = validateProfessionQualificationAssessmentLedgerV1(next, context);
  if (errors.length) throw new Error('PROFESSION_QUALIFICATION_ASSESSMENT_NEXT_STATE_INVALID:' + errors.join('|'));
  return next;
}

export function toProfessionQualificationAssessmentEvidenceV1(
  event: ProfessionQualificationAssessmentEventV1,
): ProfessionQualificationAssessmentEvidenceV1 {
  return {
    assessmentId: event.assessmentId,
    kind: event.assessmentKind,
    outcome: event.outcome,
    score: event.score,
    assessedAtWorldHours: event.assessedAtWorldHours,
    reviewerIds: [...event.reviewerCharacterIds],
  };
}
