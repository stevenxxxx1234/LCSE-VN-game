import React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { FactionAdmissionPanel } from '../../components/FactionAdmissionPanel';
import { FactionAdmissionReviewPanel } from '../../components/FactionAdmissionReviewPanel';
import { createCharacterId } from '../../domain/characterIdentity';
import { fingerprintPlayerJobInterviewSourceV1 } from '../../domain/factionAdmissionRules';
import { createDefaultFactionMembershipPolicy } from '../../domain/factionMembershipRules';
import { createDefaultFactionPositionPolicy } from '../../domain/factionPositionRules';
import { allWorldFactions, mapWorldFactions } from '../../domain/worldTerritory';
import { ecsManager } from '../../services/ecsManager';
import { useCharacterStore } from '../../stores/useCharacterStore';
import { useGameStore } from '../../stores/useGameStore';
import { useWorldStore } from '../../stores/useWorldStore';
import { GamePhase, SkillType } from '../../types';
import { getEPForTier } from '../../domain/numericCalculationRules';
import { gameCommandExecutor } from '../../domain/gameCommand';
import { hasActiveTurnTransaction } from '../../services/turnTransaction';

const FIXTURE = {
  applicantId: 'u06d-applicant',
  governmentId: 'faction:u06d:government',
  memberId: 'faction:u06d:member-org',
  venueId: 'faction:u06d:bar-venue',
  countryId: 'country:u06d:territory',
  skillId: 'skill:u06d:operations',
} as const;

function makeCharacter(name: string, gender: string, skills: any[] = [], cultivationTier = 1) {
  const characterId = createCharacterId();
  return {
    characterId, entityVersion: 1, name, gender, age: 30, ageInDays: 30 * 365, lifespanDays: 100 * 365,
    lifeStatus: 'alive', description: 'PRE-FIX-U06D three-archetype admission browser fixture',
    height: '170', bodyType: 'standard', location: { city: 'U06D 测试城' },
    personalityTraitsText: '', motivation: '', charm: 50, stats: [], attributes: [],
    assets: { currency: 100000 }, skills, professions: [],
    combatStats: {
      cultivationLevel: { tier: cultivationTier, subTier: 1 }, spirit: { tier: 1, subTier: 1 },
      enlightenment: { tier: 1, subTier: 1 }, cultivationEP: getEPForTier(cultivationTier, 1), spiritEP: 0,
      cultivationAptitude: { tier: 3 }, spiritAptitude: { tier: 1 },
    },
    combatResources: { currentExternalHealth: 100, currentInternalHealth: 100 },
    combatStatus: 'active',
    affinities: [], preferences: { text: '', isLocked: false }, relationships: [],
    equipment: {}, isFollowed: true, preventDeath: false, protagonistExclusive: false,
  };
}

let root: Root | null = null;
let rootNode: HTMLDivElement | null = null;
let fixtureCharacterIds: string[] = [];
let fixtureApplicantCharacterId: string | null = null;
let reviewerByFaction: Record<string, string> = {};

function makeOpening(id: string, title: string, salary: number) {
  return {
    id, title, description: '负责组织运营、行政协调、档案管理与合规事务。',
    requiredSkillCategory: 'life_profession', requiredSkillSubCategory: '经营与管理',
    minimumSkillTier: 3, positionTier: 4, annualSalary: salary, openingsRemaining: 1,
    active: true, source: 'manual' as const,
    organizationPositionRoleKind: 'custom' as const, organizationPositionTier: 1,
  };
}

export function mountFactionAdmissionArchetypeFixture() {
  if (root) throw new Error('U06D fixture is already mounted.');
  const applicant = makeCharacter('U06D 玩家主角', '女性', [{
    id: FIXTURE.skillId, name: '组织运营与管理', type: SkillType.LIFE,
    category: 'life_profession', subCategory: '经营与管理', tier: 4, proficiency: 80,
  }], 5);
  const governmentReviewer = makeCharacter('U06D 政务审核负责人', '男性');
  const memberReviewer = makeCharacter('U06D 协会审核负责人', '男性');
  const venueReviewer = makeCharacter('U06D 酒馆经营负责人', '男性');
  const reviewers = [
    [FIXTURE.governmentId, governmentReviewer],
    [FIXTURE.memberId, memberReviewer],
    [FIXTURE.venueId, venueReviewer],
  ] as const;
  fixtureCharacterIds = [applicant.characterId, ...reviewers.map(([, row]) => row.characterId)];
  fixtureApplicantCharacterId = applicant.characterId;
  reviewerByFaction = Object.fromEntries(reviewers.map(([factionId, character]) => [factionId, character.characterId]));
  useCharacterStore.setState({ protagonistId: applicant.characterId });
  useGameStore.setState({ gameTimeInHours: 720, worldVersion: 40, gamePhase: GamePhase.PLAYING });

  const government = {
    id: FIXTURE.governmentId, name: 'U06D 北境政务机关', tier: 5,
    description: '负责领地居民身份、组织成员与行政运营岗位。',
    organizationType: 'company', controllerCharacterId: governmentReviewer.characterId,
    leader: governmentReviewer.name, members: [], memberCharacterIds: [], membershipRecords: [],
    membershipPolicy: createDefaultFactionMembershipPolicy({ organizationType: 'company', programKind: 'commercial-subscriber' }),
    positionPolicy: createDefaultFactionPositionPolicy(),
    assets: { currency: 2_000_000 }, diplomacy: [], jobOpenings: [makeOpening('job:u06d:government', '政务运营专员', 12000)],
    factionAdmissionApplications: [], territorialAffiliations: [], enrollments: [],
  };
  const memberOrganization = {
    id: FIXTURE.memberId, name: 'U06D 北境行业协会', tier: 5,
    description: '提供正式会员计划与协会运营岗位。',
    organizationType: 'association', controllerCharacterId: memberReviewer.characterId,
    leader: memberReviewer.name, members: [], memberCharacterIds: [], membershipRecords: [],
    membershipPolicy: createDefaultFactionMembershipPolicy({ programKind: 'association-member' }),
    positionPolicy: createDefaultFactionPositionPolicy(),
    assets: { currency: 2_000_000 }, diplomacy: [], jobOpenings: [makeOpening('job:u06d:member', '协会运营专员', 10000)],
    factionAdmissionApplications: [], territorialAffiliations: [], enrollments: [],
  };
  const venue = {
    id: FIXTURE.venueId, name: 'U06D 青石酒馆', tier: 5,
    description: '仅提供运营职位，不虚构领地身份或正式会员层。',
    organizationType: 'service', venueType: 'bar', controllerCharacterId: venueReviewer.characterId,
    leader: venueReviewer.name, members: [], assets: { currency: 2_000_000 }, diplomacy: [],
    positionPolicy: createDefaultFactionPositionPolicy(),
    jobOpenings: [makeOpening('job:u06d:venue', '酒馆运营专员', 9000)],
    factionAdmissionApplications: [], territorialAffiliations: [], enrollments: [],
  };
  const country: any = {
    id: FIXTURE.countryId, name: 'U06D 北境共和国', description: '',
    territorialAuthority: { schemaVersion: 1, residencyIssuerFactionId: FIXTURE.governmentId },
    factions: [government, memberOrganization, venue], cities: [],
  };
  useWorldStore.setState({ countries: [country] });
  // Normalize through the same canonical character projection used by the game before any authoritative A/B/C write.
  for (const character of [applicant, ...reviewers.map(([, row]) => row)]) {
    const canonical = useCharacterStore.getState().sanitizeAndCalculateStats(character as any, character as any);
    ecsManager.addEntity({
      id: character.characterId,
      components: { character: { ...canonical, entityVersion: 1 } as any },
    });
  }

  rootNode = document.createElement('div');
  rootNode.id = 'u06d-faction-admission-root';
  rootNode.style.position = 'fixed'; rootNode.style.inset = '12px';
  rootNode.style.zIndex = '2147483647'; rootNode.style.overflow = 'auto';
  rootNode.style.pointerEvents = 'auto'; rootNode.style.background = 'rgba(15, 23, 42, 0.98)';
  rootNode.style.padding = '16px'; rootNode.style.borderRadius = '12px';
  document.body.appendChild(rootNode);
  root = createRoot(rootNode);
  root.render(React.createElement(FactionAdmissionPanel, {
    key: FIXTURE.governmentId, factionId: FIXTURE.governmentId, applicantCharacterId: applicant.characterId,
  }));
  return {
    ...FIXTURE,
    reviewerByFaction,
    applicantCharacterId: applicant.characterId,
    openingIds: {
      [FIXTURE.governmentId]: 'job:u06d:government',
      [FIXTURE.memberId]: 'job:u06d:member',
      [FIXTURE.venueId]: 'job:u06d:venue',
    },
  };
}

export function mountFactionAdmissionPanel(factionId: string) {
  if (!root || !rootNode) throw new Error('U06D fixture is not mounted.');
  if (!fixtureApplicantCharacterId) throw new Error('U06D protagonist is missing.');
  root.render(React.createElement(FactionAdmissionPanel, {
    key: factionId, factionId, applicantCharacterId: fixtureApplicantCharacterId,
  }));
}

export function mountFactionAdmissionReviewPanel(factionId: string) {
  if (!root || !rootNode) throw new Error('U06D fixture is not mounted.');
  const reviewerCharacterId = reviewerByFaction[factionId];
  if (!reviewerCharacterId) throw new Error('U06D reviewer is missing.');
  root.render(React.createElement(FactionAdmissionReviewPanel, {
    key: 'review:' + factionId, factionId, reviewerCharacterId,
  }));
}


export function setFactionAdmissionArchetypeOpeningActive(factionId: string, openingId: string, active: boolean) {
  const countries = useWorldStore.getState().countries || [];
  const factions = allWorldFactions(countries).filter(row => row.id === factionId);
  if (factions.length !== 1) throw new Error('U06E faction missing or ambiguous.');
  const openings = (factions[0].jobOpenings || []).filter(row => row.id === openingId);
  if (openings.length !== 1) throw new Error('U06E job opening missing or ambiguous.');
  const updated = mapWorldFactions(countries, faction => faction.id === factionId
    ? { ...faction, jobOpenings: (faction.jobOpenings || []).map(row => row.id === openingId ? { ...row, active } : row) }
    : faction);
  useWorldStore.setState({ countries: updated });
}

export function readFactionAdmissionExecutionDiagnostics(factionId: string) {
  const state = readFactionAdmissionArchetypeState(factionId);
  const inFlight = (gameCommandExecutor as any).inFlight as Map<string, unknown> | undefined;
  return {
    applicationStatus: state.application?.status ?? null,
    dimensionStatuses: state.application?.dimensionStatuses ?? null,
    worldVersion: useGameStore.getState().worldVersion,
    activeTurnTransaction: hasActiveTurnTransaction(),
    inFlightCommandIds: inFlight ? [...inFlight.keys()] : [],
  };
}

export function readFactionAdmissionArchetypeState(factionId: string) {
  const countries = useWorldStore.getState().countries || [];
  const faction = allWorldFactions(countries).find(row => row.id === factionId) as any;
  const applicant = fixtureApplicantCharacterId
    ? useCharacterStore.getState().getAllCharacters().find(row => row.characterId === fixtureApplicantCharacterId)
    : undefined;
  const application = faction?.factionAdmissionApplications?.find((row: any) => row.applicantCharacterId === applicant?.characterId);
  return {
    application: application ? structuredClone(application) : null,
    territorialAffiliations: structuredClone(applicant?.territorialAffiliations || []),
    professions: structuredClone(applicant?.professions || []),
    membershipRecords: structuredClone(faction?.membershipRecords || []),
    memberCharacterIds: [...(faction?.memberCharacterIds || [])],
    enrollments: structuredClone(faction?.enrollments || []),
    factionAssets: structuredClone(faction?.assets || {}),
    jobOpenings: (faction?.jobOpenings || []).map((row: any) => ({
      id: row.id, title: row.title, openingsRemaining: row.openingsRemaining, active: row.active,
    })),
  };
}

export function seedPassedSevenRoundInterview(applicationId: string) {
  const countries = useWorldStore.getState().countries || [];
  const applicant = fixtureApplicantCharacterId
    ? useCharacterStore.getState().getAllCharacters().find(row => row.characterId === fixtureApplicantCharacterId)
    : undefined;
  if (!applicant?.characterId) throw new Error('U06D protagonist is missing.');
  const factions = allWorldFactions(countries) as any[];
  const matches = factions.flatMap(faction => (faction.factionAdmissionApplications || [])
    .filter((row: any) => row.applicationId === applicationId).map((application: any) => ({ faction, application })));
  if (matches.length !== 1) throw new Error('U06D application missing or ambiguous.');
  const { faction, application } = matches[0];
  const openingIds = [...application.selection.jobOpeningIds].sort();
  const openings = openingIds.map(id => {
    const rows = (faction.jobOpenings || []).filter((row: any) => row.id === id);
    if (rows.length !== 1) throw new Error('U06D selected opening missing or ambiguous.');
    return rows[0];
  });
  const cSelection = {
    jobOpeningIds: [...application.selection.jobOpeningIds],
    jobSkillIdByOpeningId: { ...application.selection.jobSkillIdByOpeningId },
    ...(application.selection.interviewerPreferenceText !== undefined
      ? { interviewerPreferenceText: application.selection.interviewerPreferenceText } : {}),
  };
  const sourceFingerprint = fingerprintPlayerJobInterviewSourceV1({
    applicationId, factionId: faction.id, factionName: faction.name, factionDescription: faction.description,
    organizationType: faction.organizationType || null, cDimensionStatus: application.dimensionStatuses?.C ?? 'pending',
    cSelection: {
      jobOpeningIds: [...cSelection.jobOpeningIds],
      jobSkillIdByOpeningId: { ...cSelection.jobSkillIdByOpeningId },
      interviewerPreferenceText: cSelection.interviewerPreferenceText || '',
    },
    selectedJobOptions: application.selectedJobOptions, customProfessionRequest: null,
    openings, applicant: { characterId: applicant.characterId, name: applicant.name, lifeStatus: applicant.lifeStatus },
  });
  const reviewerId = reviewerByFaction[faction.id];
  const reviewer = useCharacterStore.getState().getAllCharacters().find(row => row.characterId === reviewerId);
  if (!reviewer) throw new Error('U06D reviewer is missing.');
  const rounds = Array.from({ length: 7 }, (_, index) => {
    const roundNumber = index + 1;
    const result = {
      roundNumber, outcome: 'passed', requestFingerprint: 'u06d-result-' + applicationId + '-' + roundNumber,
      threshold: {
        finalOutcome: roundNumber === 7, roundOutcome: 'passed',
        compositeScore: roundNumber === 7 ? 78 : 65 + roundNumber,
        signal: 'direct-threshold', averageInterviewerToApplicantAffinity: 75, compositeThreshold: 60,
      },
      reviewers: [{
        characterId: reviewer.characterId, name: reviewer.name,
        interviewerToApplicantAffinity: 75, applicantToInterviewerAffinity: 65, thresholdSelected: true,
      }],
      professionFit: { overallScore: 90, jobs: openings.map(opening => {
        const option = application.selectedJobOptions.find((row: any) => row.jobOpeningId === opening.id);
        const skillId = application.selection.jobSkillIdByOpeningId[opening.id];
        const skill = (applicant.skills || []).find((row: any) => row.id === skillId);
        return {
          jobOpeningId: opening.id, title: opening.title, skillName: skill?.name || '组织运营与管理',
          skillTier: skill?.tier || 4, positionTier: opening.positionTier, matchScore: 90,
        };
      }) },
      aiThoughts: { thoughts: [] },
    };
    return { roundNumber, result };
  });
  const finalResult = rounds[6].result;
  const roundProgress = {
    schemaVersion: 1, status: 'passed', currentRound: 7, maximumRounds: 7, rounds, revision: 7,
    updatedAtWorldHours: useGameStore.getState().gameTimeInHours,
    decisions: [{
      schemaVersion: 1, roundNumber: 7, decision: 'finish-now',
      requestId: 'u06d-decision-' + applicationId, requestFingerprint: 'u06d-decision-' + applicationId,
      sourceFingerprint, resultRequestFingerprint: finalResult.requestFingerprint,
      decidedAtWorldHours: useGameStore.getState().gameTimeInHours,
    }],
    completedAtWorldHours: useGameStore.getState().gameTimeInHours,
  };
  const { characterId: _reviewerCharacterId, ...reviewerSnapshot } = reviewer as any;
  const playerInterview = {
    schemaVersion: 1, status: 'completed', generationRequestId: 'u06d-interview-' + applicationId,
    preparedAtWorldHours: useGameStore.getState().gameTimeInHours,
    sourceWorldVersion: useGameStore.getState().worldVersion, sourceFingerprint,
    preferenceSnapshot: application.selection.interviewerPreferenceText || '',
    candidates: [{
      candidateId: 'candidate-u06d-' + faction.id, ordinal: 1, interviewRole: '岗位面试官',
      departmentPerspective: '专业能力与职业伦理', selectionRationale: '评估岗位技能、职责边界与职业伦理。',
      character: reviewerSnapshot, materializedCharacterId: reviewer.characterId,
    }],
    selectedCandidateIds: ['candidate-u06d-' + faction.id], revision: 7, roundProgress,
  };
  const updated = countries.map((country: any) => ({
    ...country,
    factions: (country.factions || []).map((row: any) => row.id === faction.id ? {
      ...row,
      factionAdmissionApplications: (row.factionAdmissionApplications || []).map((entry: any) =>
        entry.applicationId === applicationId ? { ...entry, playerInterview } : entry),
    } : row),
    cities: (country.cities || []).map((city: any) => ({
      ...city,
      factions: (city.factions || []).map((row: any) => row.id === faction.id ? {
        ...row,
        factionAdmissionApplications: (row.factionAdmissionApplications || []).map((entry: any) =>
          entry.applicationId === applicationId ? { ...entry, playerInterview } : entry),
      } : row),
    })),
  }));
  useWorldStore.setState({ countries: updated });
  return { sourceFingerprint, applicationId, factionId: faction.id, openingIds };
}


export function cleanupFactionAdmissionArchetypeFixture() {
  root?.unmount(); root = null;
  rootNode?.remove(); rootNode = null;
  for (const characterId of fixtureCharacterIds) ecsManager.removeEntity(characterId);
  fixtureCharacterIds = []; fixtureApplicantCharacterId = null; reviewerByFaction = {};
}
