import React from 'react';
import { createRoot } from 'react-dom/client';
import { FactionAdmissionPanel } from '../../components/FactionAdmissionPanel';
import { createDefaultFactionAdmissionPolicy } from '../../domain/factionAcademyRules';
import { createFactionAdmissionCustomProfessionSnapshotV1, fingerprintPlayerJobInterviewSourceV1 } from '../../domain/factionAdmissionRules';
import { getProfessionDefinitionByIdV1 } from '../../domain/professionDefinitionCatalog';
import { activateProfessionDefinitionV1, createEmptyProfessionDefinitionLibraryStateV1, createProfessionDefinitionV1, resolveCurrentProfessionDefinitionCatalogV1 } from '../../domain/professionDefinitionLibrary';
import { allWorldFactions } from '../../domain/worldTerritory';
import { approveFactionAdmissionDimension } from '../../services/factionAdmissionService';
import { ecsManager } from '../../services/ecsManager';
import { useCharacterStore } from '../../stores/useCharacterStore';
import { useGameStore } from '../../stores/useGameStore';
import { useWorldStore } from '../../stores/useWorldStore';
import { createCharacterId } from '../../domain/characterIdentity';
import { GamePhase, SkillType } from '../../types';

function makeCharacter(name: string, gender: string, skills: any[] = []) {
  const characterId = createCharacterId();
  return {
    characterId, name, gender, age: 30, ageInDays: 30 * 365, lifespanDays: 100 * 365,
    lifeStatus: 'alive', description: 'PRE-10 custom profession browser acceptance fixture', height: '170', bodyType: 'standard',
    location: { city: 'V588 测试城' }, personalityTraitsText: '', motivation: '', charm: 50,
    stats: [], attributes: [], assets: { currency: 100000 }, skills, professions: [],
    combatStats: {
      cultivationLevel: { tier: 1, subTier: 1 }, spirit: { tier: 1, subTier: 1 },
      enlightenment: { tier: 1, subTier: 1 }, cultivationEP: 2, spiritEP: 0,
      cultivationAptitude: { tier: 3 }, spiritAptitude: { tier: 1 },
    },
    affinities: [], preferences: { text: '', isLocked: false }, relationships: [],
    equipment: {}, isFollowed: true, preventDeath: false, protagonistExclusive: false,
  };
}

let root: ReturnType<typeof createRoot> | null = null;
let rootNode: HTMLDivElement | null = null;
let fixtureCharacterIds: string[] = [];
let fixtureMeta: { factionId: string; applicantCharacterId: string; reviewerCharacterId: string; professionDefinitionId: string; professionLibraryRevision: number } | null = null;

export function mountCustomProfessionAdmissionFixture() {
  if (root) throw new Error('V588 fixture is already mounted.');
  const seed = getProfessionDefinitionByIdV1('profession.life.legal-services');
  if (!seed) throw new Error('V588 salary reference seed is missing.');
  const reviewer = makeCharacter('V588 势力负责人', '男性');
  const templateDefinition = {
    ...structuredClone(seed), id: 'profession.custom.v588.salary-reference', displayName: 'V588 固定薪资参考职业',
    definitionVersion: 1, lifecycle: 'template' as const,
    salaryPolicy: { kind: 'fixed-range' as const, currencyId: 'copper', minimumAnnualSalary: 80000, referenceAnnualSalary: 100000, maximumAnnualSalary: 120000 },
  };
  let professionLibrary = createEmptyProfessionDefinitionLibraryStateV1();
  professionLibrary = createProfessionDefinitionV1(professionLibrary, { definition: templateDefinition, source: 'manual', createdAtWorldHours: 500 });
  professionLibrary = activateProfessionDefinitionV1({ state: professionLibrary, definitionId: templateDefinition.id, expectedVersion: 1, actorCharacterId: reviewer.characterId, activatedAtWorldHours: 501 });
  const activeDefinition = resolveCurrentProfessionDefinitionCatalogV1(professionLibrary).find(row => row.id === templateDefinition.id);
  if (!activeDefinition || activeDefinition.lifecycle !== 'active') throw new Error('V588 active salary reference failed to hydrate.');
  const node = activeDefinition.skillTree.nodes[0];
  const applicant = makeCharacter('V588 玩家主角', '女性', [{
    id: 'skill.custom.v588.reference', name: '法律档案管理', type: SkillType.LIFE,
    category: node.skillCategory, subCategory: node.skillSubCategory, tier: 3, proficiency: 70,
  }]);
  fixtureCharacterIds = [applicant.characterId, reviewer.characterId];
  ecsManager.addEntity({ id: applicant.characterId, components: { character: applicant as any } });
  ecsManager.addEntity({ id: reviewer.characterId, components: { character: reviewer as any } });
  useCharacterStore.setState({ protagonistId: applicant.characterId });
  useGameStore.setState({ gameTimeInHours: 501, worldVersion: 20, gamePhase: GamePhase.PLAYING });
  const factionId = 'faction.custom.v588.employer';
  const faction: any = {
    id: factionId, name: 'V588 测试势力', tier: 3, description: '提供专业岗位并接受玩家破格职业申请。',
    organizationType: 'sect', controllerCharacterId: reviewer.characterId, leader: reviewer.name,
    members: [], assets: { currency: 1000000 }, diplomacy: [], jobOpenings: [], factionAdmissionApplications: [],
    admissionPolicy: createDefaultFactionAdmissionPolicy({ organizationType: 'sect', factionName: 'V588 测试势力', tier: 3, administrativeLevel: 3 }),
    memberCohorts: [], unitTemplates: [], unitCohorts: [], territorialAffiliations: [], membershipRecords: [],
  };
  const countries: any[] = [{ id: 'country.custom.v588', name: 'V588 测试国', description: '', cities: [{
    id: 'city.custom.v588', name: 'V588 测试城', description: '', population: 100, factions: [faction],
  }] }];
  useWorldStore.setState({ countries, professionDefinitionLibrary: professionLibrary });
  fixtureMeta = { factionId, applicantCharacterId: applicant.characterId, reviewerCharacterId: reviewer.characterId,
    professionDefinitionId: activeDefinition.id, professionLibraryRevision: professionLibrary.revision };
  rootNode = document.createElement('div');
  rootNode.id = 'v588-custom-profession-admission-root';
  rootNode.style.position = 'fixed'; rootNode.style.inset = '12px'; rootNode.style.zIndex = '2147483647';
  rootNode.style.overflow = 'auto'; rootNode.style.pointerEvents = 'auto'; rootNode.style.background = 'rgba(15, 23, 42, 0.98)';
  rootNode.style.padding = '16px'; rootNode.style.borderRadius = '12px';
  document.body.appendChild(rootNode);
  root = createRoot(rootNode);
  root.render(React.createElement(FactionAdmissionPanel, { factionId, applicantCharacterId: applicant.characterId }));
  return { ...fixtureMeta };
}

export function readCustomProfessionAdmissionState() {
  if (!fixtureMeta) throw new Error('V588 fixture is not mounted.');
  const faction = allWorldFactions(useWorldStore.getState().countries || []).find(row => row.id === fixtureMeta!.factionId) as any;
  const application = faction?.factionAdmissionApplications?.find((row: any) => row.applicantCharacterId === fixtureMeta!.applicantCharacterId);
  const applicant = useCharacterStore.getState().getAllCharacters().find(row => row.characterId === fixtureMeta!.applicantCharacterId);
  const library = useWorldStore.getState().professionDefinitionLibrary;
  return {
    application: application ? structuredClone(application) : null,
    jobOpenings: (faction?.jobOpenings || []).map((row: any) => ({ id: row.id, title: row.title, active: row.active, openingsRemaining: row.openingsRemaining, annualSalary: row.annualSalary })),
    applicantProfessions: (applicant?.professions || []).map((row: any) => structuredClone(row)),
    factionCurrency: faction?.assets?.currency ?? null,
    professionLibraryRevision: library.revision,
    professionLibraryRecordCount: library.records.length,
    professionDefinitionCount: resolveCurrentProfessionDefinitionCatalogV1(library).length,
  };
}

export function seedPassedSevenRoundCustomProfessionInterview(applicationId: string) {
  if (!fixtureMeta) throw new Error('V588 fixture is not mounted.');
  const countries = useWorldStore.getState().countries || [];
  const faction = allWorldFactions(countries).find(row => row.id === fixtureMeta!.factionId) as any;
  const application = faction?.factionAdmissionApplications?.find((row: any) => row.applicationId === applicationId);
  const applicant = useCharacterStore.getState().getAllCharacters().find(row => row.characterId === fixtureMeta!.applicantCharacterId);
  if (!faction || !application || !applicant || !application.selection.customProfessionRequest) throw new Error('V588 submitted custom profession application not found.');
  const professionDefinitions = resolveCurrentProfessionDefinitionCatalogV1(useWorldStore.getState().professionDefinitionLibrary);
  const snapshot = createFactionAdmissionCustomProfessionSnapshotV1({ faction, applicant, request: application.selection.customProfessionRequest,
    applicationId, professionDefinitions });
  const interviewer = makeCharacter('V588 专业面试官', '男性');
  fixtureCharacterIds.push(interviewer.characterId);
  ecsManager.addEntity({ id: interviewer.characterId, components: { character: interviewer as any } });
  const cSelection = { jobOpeningIds: [snapshot.jobOption.jobOpeningId], jobSkillIdByOpeningId: { [snapshot.jobOption.jobOpeningId]: application.selection.customProfessionRequest.skillId },
    ...(application.selection.interviewerPreferenceText !== undefined ? { interviewerPreferenceText: application.selection.interviewerPreferenceText } : {}) };
  const sourceFingerprint = fingerprintPlayerJobInterviewSourceV1({
    applicationId, factionId: faction.id, factionName: faction.name, factionDescription: faction.description,
    organizationType: faction.organizationType || null, cDimensionStatus: application.dimensionStatuses?.C ?? 'pending',
    cSelection, selectedJobOptions: application.selectedJobOptions, customProfessionRequest: application.selection.customProfessionRequest,
    openings: [snapshot.opening], applicant: { characterId: applicant.characterId, name: applicant.name, lifeStatus: applicant.lifeStatus },
  });
  const rounds = Array.from({ length: 7 }, (_, index) => {
    const roundNumber = index + 1;
    const result = {
      roundNumber, outcome: 'passed', requestFingerprint: 'v588-result-round-' + roundNumber,
      threshold: { finalOutcome: roundNumber === 7, roundOutcome: 'passed', compositeScore: roundNumber === 7 ? 78 : 65 + roundNumber,
        signal: 'direct-threshold', averageInterviewerToApplicantAffinity: 75, compositeThreshold: 60 },
      reviewers: [{ characterId: interviewer.characterId, name: interviewer.name, interviewerToApplicantAffinity: 75,
        applicantToInterviewerAffinity: 65, thresholdSelected: true }],
      professionFit: { overallScore: 90, jobs: [{ jobOpeningId: snapshot.jobOption.jobOpeningId, title: snapshot.jobOption.title,
        skillName: snapshot.skill.name, skillTier: snapshot.skill.tier, positionTier: snapshot.opening.positionTier, matchScore: 90 }] },
      aiThoughts: { thoughts: [] },
    };
    return { roundNumber, result };
  });
  const finalResult = rounds[6].result;
  const roundProgress = {
    schemaVersion: 1, status: 'passed', currentRound: 7, maximumRounds: 7, rounds, revision: 7, updatedAtWorldHours: 501,
    decisions: [{ schemaVersion: 1, roundNumber: 7, decision: 'finish-now', requestId: 'v588-decision-round-7',
      requestFingerprint: 'v588-decision-round-7', sourceFingerprint, resultRequestFingerprint: finalResult.requestFingerprint, decidedAtWorldHours: 501 }],
    completedAtWorldHours: 501,
  };
  const { characterId: _interviewerCharacterId, ...interviewerSnapshot } = interviewer;
  const playerInterview = {
    schemaVersion: 1, status: 'completed', generationRequestId: 'v588-player-interview-generation', preparedAtWorldHours: 501,
    sourceWorldVersion: useGameStore.getState().worldVersion, sourceFingerprint, preferenceSnapshot: application.selection.interviewerPreferenceText || '',
    candidates: [{ candidateId: 'candidate-v588-interviewer', ordinal: 1, interviewRole: '岗位面试官', departmentPerspective: '专业能力与职业伦理',
      selectionRationale: '评估申请人相关技能、岗位职责与职业背景。', character: interviewerSnapshot, materializedCharacterId: interviewer.characterId }],
    selectedCandidateIds: ['candidate-v588-interviewer'], revision: 7, roundProgress,
  };
  const updatedCountries = countries.map((country: any) => ({ ...country, cities: (country.cities || []).map((city: any) => ({
    ...city, factions: (city.factions || []).map((row: any) => row.id === faction.id ? {
      ...row, factionAdmissionApplications: (row.factionAdmissionApplications || []).map((entry: any) => entry.applicationId === applicationId
        ? { ...entry, playerInterview } : entry),
    } : row),
  })) }));
  useWorldStore.setState({ countries: updatedCountries });
  return { sourceFingerprint, jobOpeningId: snapshot.jobOption.jobOpeningId, baseAnnualSalary: snapshot.opening.annualSalary };
}

export async function attemptCustomProfessionApproval(applicationId: string, requestId: string) {
  if (!fixtureMeta) throw new Error('V588 fixture is not mounted.');
  try {
    await approveFactionAdmissionDimension({ factionId: fixtureMeta.factionId, applicationId, dimension: 'C',
      reviewerCharacterId: fixtureMeta.reviewerCharacterId, requestId, expectedWorldVersion: useGameStore.getState().worldVersion });
    return { ok: true, error: '' };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

export function cleanupCustomProfessionAdmissionFixture() {
  root?.unmount(); root = null;
  rootNode?.remove(); rootNode = null;
  for (const characterId of fixtureCharacterIds) ecsManager.removeEntity(characterId);
  fixtureCharacterIds = []; fixtureMeta = null;
}
