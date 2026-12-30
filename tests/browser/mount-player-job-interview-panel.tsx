import * as React from 'react';
import { createRoot } from 'react-dom/client';
import { FactionAdmissionInterviewPanel } from '../../components/FactionAdmissionInterviewPanel';
import { createCharacterId } from '../../domain/characterIdentity';
import { fingerprintPlayerJobInterviewSourceV1 } from '../../domain/factionAdmissionRules';
import { allWorldFactions } from '../../domain/worldTerritory';
import { ecsManager } from '../../services/ecsManager';
import { useCharacterStore } from '../../stores/useCharacterStore';
import { useGameStore } from '../../stores/useGameStore';
import { useWorldStore } from '../../stores/useWorldStore';
import { GamePhase, SkillType } from '../../types';

function makeCharacter(name: string, gender: string, skills: any[] = []) {
  const characterId = createCharacterId();
  return {
    characterId, name, gender, age: 30, ageInDays: 30 * 365, lifespanDays: 100 * 365,
    lifeStatus: 'alive', description: 'PRE-10 browser acceptance fixture', height: '170', bodyType: 'standard',
    location: { city: 'V540 测试城' }, personalityTraitsText: '', motivation: '', charm: 50,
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

function InterviewHarness({ factionId, applicationId, applicantCharacterId }: { factionId: string; applicationId: string; applicantCharacterId: string }) {
  const countries = useWorldStore(state => state.countries);
  const faction = allWorldFactions(countries || []).find(row => row.id === factionId);
  const application = faction?.factionAdmissionApplications?.find(row => row.applicationId === applicationId);
  if (!application) return React.createElement('div', { 'data-testid': 'v540-application-missing' }, 'application missing');
  return React.createElement(FactionAdmissionInterviewPanel, { factionId, applicantCharacterId, application });
}

let root: ReturnType<typeof createRoot> | null = null;
let rootNode: HTMLDivElement | null = null;
let fixtureCharacterIds: string[] = [];
let fixtureMeta: { factionId: string; applicationId: string; applicantCharacterId: string; openingId: string; baseSalary: number; expectedQuote: number; beforeWorldVersion: number; beforeTime: number } | null = null;

export function mountPlayerJobInterviewSalaryAcceptanceFixture() {
  if (root) throw new Error('V540 fixture is already mounted.');
  const skillId = 'skill_v540_legal_services';
  const openingId = 'opening_v540_legal_services';
  const factionId = 'faction_v540_player_interview';
  const applicationId = 'faction-admission:request-v540-player-interview';
  const applicant = makeCharacter('V540 测试应聘者', '女性', [{
    id: skillId, name: '法律服务', type: SkillType.LIFE, category: 'life_profession',
    subCategory: '法律服务', tier: 3, proficiency: 70,
  }]);
  const interviewer = makeCharacter('V540 测试面试官', '男性');
  fixtureCharacterIds = [applicant.characterId, interviewer.characterId];
  ecsManager.addEntity({ id: applicant.characterId, components: { character: applicant as any } });
  ecsManager.addEntity({ id: interviewer.characterId, components: { character: interviewer as any } });
  useCharacterStore.setState({ protagonistId: applicant.characterId });
  useGameStore.setState({ gameTimeInHours: 480.5, worldVersion: 10, gamePhase: GamePhase.PLAYING });

  const opening = {
    id: openingId, title: '法务岗位', description: '负责合同审阅与合规事务。',
    requiredSkillCategory: 'life_profession' as const, requiredSkillSubCategory: '法律服务',
    minimumSkillTier: 2, positionTier: 2, annualSalary: 12000, openingsRemaining: 1, active: true, source: 'manual' as const,
  };
  const selectedJobOptions = [{
    optionId: 'option_v540_legal_services', dimension: 'C' as const, jobOpeningId: openingId,
    title: opening.title, skillTier: 3, gradeMode: 'legacy-ungraded' as const, openingsRemaining: 1,
    eligibleSkills: [{ skillId, skillName: '法律服务', tier: 3 }],
  }];
  const selection = {
    territorialOptionIds: [], requestMembership: false, jobOpeningIds: [openingId],
    jobSkillIdByOpeningId: { [openingId]: skillId },
    retainExistingTerritorialAffiliationIds: [], endExistingTerritorialAffiliationIds: [],
    interviewerPreferenceText: '重视专业判断、证据核验与职业伦理。',
  };
  const application: any = {
    schemaVersion: 1, applicationId, requestId: 'request-v540-player-interview', factionId,
    factionNameSnapshot: 'V540 测试组织', applicantCharacterId: applicant.characterId,
    submittedAtWorldHours: 480.5, sourceEventId: 'event-v540-player-interview', status: 'pending',
    selectedDimensions: ['C'], selection, dimensionStatuses: { A: 'pending', B: 'pending', C: 'pending' },
    decisionHistory: [], selectedTerritorialOptions: [], selectedJobOptions,
  };
  const faction: any = {
    id: factionId, name: 'V540 测试组织', tier: 1, description: 'PRE-10 salary acceptance browser fixture',
    leader: '组织负责人', members: [], assets: { currency: 100000 }, diplomacy: [],
    jobOpenings: [opening], factionAdmissionApplications: [],
    memberCohorts: [], unitTemplates: [], unitCohorts: [],
  };
  const country: any = {
    id: 'country_v540_player_interview', name: 'V540 测试国', description: '',
    cities: [{ id: 'city_v540_player_interview', name: 'V540 测试城', description: '', population: 100, factions: [faction] }],
  };
  const countries = [country];
  const sourceFingerprint = fingerprintPlayerJobInterviewSourceV1({
    applicationId, factionId, factionName: faction.name, factionDescription: faction.description,
    organizationType: faction.organizationType || null, cDimensionStatus: application.dimensionStatuses?.C ?? 'pending',
    cSelection: {
      jobOpeningIds: [...selection.jobOpeningIds], jobSkillIdByOpeningId: { ...selection.jobSkillIdByOpeningId },
      interviewerPreferenceText: selection.interviewerPreferenceText || '',
    },
    selectedJobOptions, openings: [{ id: opening.id, annualSalary: opening.annualSalary }],
    applicant: { characterId: applicant.characterId, name: applicant.name, lifeStatus: applicant.lifeStatus },
  });
  const result = {
    roundNumber: 2, outcome: 'passed', requestFingerprint: 'result-v540-round-2',
    threshold: { finalOutcome: true, roundOutcome: 'passed', compositeScore: 75, signal: 'direct-threshold',
      averageInterviewerToApplicantAffinity: 75, compositeThreshold: 60 },
    reviewers: [{ characterId: interviewer.characterId, name: interviewer.name,
      interviewerToApplicantAffinity: 75, applicantToInterviewerAffinity: 60, thresholdSelected: true }],
    professionFit: { overallScore: 90, jobs: [{ jobOpeningId: openingId, title: opening.title,
      skillName: '法律服务', skillTier: 3, positionTier: 2, matchScore: 90 }] },
    aiThoughts: { thoughts: [] },
  };
  const roundProgress = {
    schemaVersion: 1, status: 'passed', currentRound: 2, maximumRounds: 7,
    rounds: [{ roundNumber: 1 }, { roundNumber: 2, result }], revision: 2, updatedAtWorldHours: 480.5,
    decisions: [{ schemaVersion: 1, roundNumber: 2, decision: 'finish-now', requestId: 'decision-v540-round-2',
      requestFingerprint: 'decision-v540-round-2', sourceFingerprint, resultRequestFingerprint: result.requestFingerprint,
      decidedAtWorldHours: 480.5 }], completedAtWorldHours: 480.5,
  };
  const { characterId: _interviewerId, ...interviewerSnapshot } = interviewer;
  application.playerInterview = {
    schemaVersion: 1, status: 'completed', generationRequestId: 'player-interview-v540',
    preparedAtWorldHours: 480.5, sourceWorldVersion: useGameStore.getState().worldVersion,
    sourceFingerprint, preferenceSnapshot: selection.interviewerPreferenceText,
    candidates: [{ candidateId: 'candidate-v540-interviewer', ordinal: 1, interviewRole: '岗位面试官',
      departmentPerspective: '专业能力与职业伦理', selectionRationale: '覆盖岗位核心专业能力与合规判断。',
      character: interviewerSnapshot, materializedCharacterId: interviewer.characterId }],
    selectedCandidateIds: ['candidate-v540-interviewer'], revision: 3, roundProgress,
  };
  faction.factionAdmissionApplications = [application];
  useWorldStore.setState({ countries });

  const beforeWorldVersion = useGameStore.getState().worldVersion;
  const beforeTime = useGameStore.getState().gameTimeInHours;
  fixtureMeta = { factionId, applicationId, applicantCharacterId: applicant.characterId, openingId,
    baseSalary: opening.annualSalary, expectedQuote: 13200, beforeWorldVersion, beforeTime };
  rootNode = document.createElement('div');
  rootNode.id = 'v540-player-job-interview-salary-root';
  // The fixture is mounted beside the application root, so give it an explicit
  // top-level test layer above the application's decorative background.
  rootNode.style.position = 'fixed';
  rootNode.style.inset = '12px';
  rootNode.style.zIndex = '2147483647';
  rootNode.style.overflow = 'auto';
  rootNode.style.pointerEvents = 'auto';
  rootNode.style.background = 'rgba(15, 23, 42, 0.98)';
  rootNode.style.padding = '16px';
  rootNode.style.borderRadius = '12px';
  document.body.appendChild(rootNode);
  root = createRoot(rootNode);
  root.render(React.createElement(InterviewHarness, { factionId, applicationId, applicantCharacterId: applicant.characterId }));
  return fixtureMeta;
}

export function readPlayerJobInterviewSalaryAcceptanceFixtureState() {
  if (!fixtureMeta) throw new Error('V540 fixture is not mounted.');
  const faction = allWorldFactions(useWorldStore.getState().countries || []).find(row => row.id === fixtureMeta!.factionId) as any;
  const application = faction?.factionAdmissionApplications?.find((row: any) => row.applicationId === fixtureMeta!.applicationId);
  const applicant = useCharacterStore.getState().getAllCharacters().find(row => row.characterId === fixtureMeta!.applicantCharacterId);
  const opening = faction?.jobOpenings?.find((row: any) => row.id === fixtureMeta!.openingId);
  return {
    salaryAcceptance: application?.playerInterview?.salaryAcceptance ?? null,
    applicationStatus: application?.status, dimensionCStatus: application?.dimensionStatuses?.C,
    factionMembers: faction?.members || [], factionCurrency: faction?.assets?.currency,
    openingRemaining: opening?.openingsRemaining, applicantProfessions: applicant?.professions || [],
    applicantCurrency: applicant?.assets?.currency, gameTimeInHours: useGameStore.getState().gameTimeInHours,
    worldVersion: useGameStore.getState().worldVersion,
  };
}

export function cleanupPlayerJobInterviewSalaryAcceptanceFixture() {
  root?.unmount(); root = null; rootNode?.remove(); rootNode = null;
  for (const characterId of fixtureCharacterIds) ecsManager.removeEntity(characterId);
  fixtureCharacterIds = []; fixtureMeta = null;
}
