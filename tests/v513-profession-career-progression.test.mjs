import assert from 'node:assert/strict';
import {
  PROFESSION_DEFINITION_CATALOG_V1,
  validateProfessionDefinitionV1,
} from '../.test-build/domain/professionDefinitionCatalog.js';
import {
  createProfessionCareerProgressionV1,
  evaluateProfessionCareerPromotionEligibilityV1,
  fingerprintProfessionCareerEvidenceV1,
  promoteProfessionCareerProgressionV1,
  resolveCharacterProfessionCareerProgressionV1,
  validateCharacterProfessionCareerProgressionLedgerV1,
  validateProfessionCareerProgressionForDefinitionV1,
} from '../.test-build/domain/professionCareerProgressionRules.js';

const base = PROFESSION_DEFINITION_CATALOG_V1.find(row => row.careerTrack === 'life'
  && row.careerGrades.some(grade => grade.tier === 2)
  && row.skillTree.nodes.some(node => node.prerequisiteNodeIds.length === 0));
assert.ok(base, 'a canonical life-profession seed supplies the versioned career-grade schema');
const node = base.skillTree.nodes.find(row => row.prerequisiteNodeIds.length === 0);
const profession = {
  ...structuredClone(base),
  definitionVersion: base.definitionVersion + 1,
  lifecycle: 'active',
  promotionRules: [{
    fromTier: 1, toTier: 2,
    requiredSkillNodeIds: [node.nodeId],
    requiredQualificationIds: [],
  }],
};
assert.deepEqual(validateProfessionDefinitionV1(profession), []);

const characterId = 'character.career.v513';
const character = {
  characterId, lifeStatus: 'alive',
  skills: [{
    id: 'skill.career.v513',
    category: node.skillCategory,
    subCategory: node.skillSubCategory,
    tier: Math.max(node.minimumSkillTier, 9),
    ...(node.abilityDefinitionId ? { definitionId: node.abilityDefinitionId } : {}),
  }],
  professionQualificationCredentials: [],
  professions: [{
    id: 'legacy-contract.v513', name: 'Legacy contract', description: 'Separate legacy contract tier',
    type: 'profession', tier: 12, annualSalary: 0, employerName: 'Employer', employerFactionId: 'faction.v513',
    contractStatus: 'active',
  }],
};
const progression = createProfessionCareerProgressionV1({
  characterId, profession, startedAtWorldHours: 0, entryEvidenceFingerprint: 'a1b2c3d4',
});
assert.equal(progression.currentCareerGrade, 1);
assert.equal(progression.initialCareerGrade, 1);
assert.equal(progression.professionDefinitionVersion, profession.definitionVersion);
assert.equal(progression.promotionReceipts.length, 0);
assert.equal(validateProfessionCareerProgressionForDefinitionV1({
  progression, profession, nowWorldHours: 0,
}).length, 0);
assert.equal(validateCharacterProfessionCareerProgressionLedgerV1({
  characterId, progressions: [progression], nowWorldHours: 0,
}).ok, true);
assert.equal(resolveCharacterProfessionCareerProgressionV1({
  ...character, professionCareerProgressions: [progression],
}, profession.id, profession.definitionVersion).currentCareerGrade, 1);
assert.equal(progression.currentCareerGrade, 1,
  'Profession.tier=12 is not reinterpreted as Profession career grade');

const eligibility = evaluateProfessionCareerPromotionEligibilityV1({
  character, progression, profession, nowWorldHours: 1,
});
assert.equal(eligibility.status, 'ELIGIBLE');
const promoted = promoteProfessionCareerProgressionV1({
  character, progression, profession, nowWorldHours: 1,
  requestId: 'career.request.v513',
  sourceEventId: 'event.career.v513',
});
assert.equal(promoted.currentCareerGrade, 2);
assert.equal(promoted.promotionReceipts.length, 1);
assert.equal(promoted.promotionReceipts[0].fromGrade, 1);
assert.equal(promoted.promotionReceipts[0].toGrade, 2);
assert.match(promoted.promotionReceipts[0].evidenceFingerprint, /^[a-f0-9]{8}$/);
assert.equal(validateProfessionCareerProgressionForDefinitionV1({
  progression: promoted, profession, nowWorldHours: 1,
}).length, 0);
assert.deepEqual(promoteProfessionCareerProgressionV1({
  character, progression: promoted, profession, nowWorldHours: 1,
  requestId: 'career.request.v513',
  sourceEventId: 'event.career.v513',
}), promoted, 'replaying the same promotion request is idempotent');
assert.throws(() => promoteProfessionCareerProgressionV1({
  character, progression: promoted, profession, nowWorldHours: 2,
  requestId: 'career.request.v513',
  sourceEventId: 'event.changed.v513',
}), /PROMOTION_REQUEST_CONFLICT/);
assert.equal(evaluateProfessionCareerPromotionEligibilityV1({
  character, progression: promoted, profession, nowWorldHours: 2,
}).status, 'BLOCKED', 'no next-grade rule does not silently invent a promotion');

const missingSkill = { ...character, skills: [] };
assert.equal(evaluateProfessionCareerPromotionEligibilityV1({
  character: missingSkill, progression, profession, nowWorldHours: 1,
}).status, 'BLOCKED');
const ambiguousSkill = { ...character, skills: [...character.skills, { ...character.skills[0], id: 'skill.duplicate.v513' }] };
assert.equal(evaluateProfessionCareerPromotionEligibilityV1({
  character: ambiguousSkill, progression, profession, nowWorldHours: 1,
}).status, 'UNKNOWN', 'ambiguous skill evidence is not selected arbitrarily');

const qualificationId = 'qualification.career.v513';
const qualificationProfession = {
  ...profession,
  definitionVersion: profession.definitionVersion + 1,
  qualificationIds: [qualificationId],
  promotionRules: [{
    fromTier: 1, toTier: 2,
    requiredSkillNodeIds: [node.nodeId],
    requiredQualificationIds: [qualificationId],
  }],
};
assert.deepEqual(validateProfessionDefinitionV1(qualificationProfession), []);
const qualificationProgression = createProfessionCareerProgressionV1({
  characterId, profession: qualificationProfession, startedAtWorldHours: 0,
  entryEvidenceFingerprint: fingerprintProfessionCareerEvidenceV1(['entry', characterId, qualificationProfession.id]),
});
assert.equal(evaluateProfessionCareerPromotionEligibilityV1({
  character: { ...character, professionQualificationCredentials: undefined },
  progression: qualificationProgression, profession: qualificationProfession, nowWorldHours: 1,
}).status, 'UNKNOWN', 'missing credential ledger is unknown');
assert.equal(evaluateProfessionCareerPromotionEligibilityV1({
  character, progression: qualificationProgression, profession: qualificationProfession, nowWorldHours: 1,
}).status, 'BLOCKED', 'materialized ledger without the required credential is blocked');

const serviceHoursProfession = {
  ...profession,
  definitionVersion: qualificationProfession.definitionVersion + 1,
  promotionRules: [{
    fromTier: 1, toTier: 2,
    requiredSkillNodeIds: [node.nodeId],
    requiredQualificationIds: [],
    minimumServiceHours: 10,
  }],
};
assert.deepEqual(validateProfessionDefinitionV1(serviceHoursProfession), []);
const serviceHoursProgression = createProfessionCareerProgressionV1({
  characterId, profession: serviceHoursProfession, startedAtWorldHours: 0,
  entryEvidenceFingerprint: '0a1b2c3d',
});
assert.equal(evaluateProfessionCareerPromotionEligibilityV1({
  character, progression: serviceHoursProgression, profession: serviceHoursProfession, nowWorldHours: 1,
}).status, 'UNKNOWN', 'required service hours are not inferred from arrival attendance or contract tier');
assert.equal(evaluateProfessionCareerPromotionEligibilityV1({
  character, progression: serviceHoursProgression, profession: serviceHoursProfession,
  nowWorldHours: 1, verifiedServiceHours: 9,
}).status, 'BLOCKED');
assert.equal(evaluateProfessionCareerPromotionEligibilityV1({
  character, progression: serviceHoursProgression, profession: serviceHoursProfession,
  nowWorldHours: 1, verifiedServiceHours: 10,
}).status, 'ELIGIBLE');

assert.throws(() => createProfessionCareerProgressionV1({
  characterId, profession, startedAtWorldHours: 0, entryEvidenceFingerprint: 'not-a-hash',
}), /CAREER_START_INVALID/);
assert.ok(validateCharacterProfessionCareerProgressionLedgerV1({
  characterId, progressions: [{ ...progression, currentCareerGrade: 2 }], nowWorldHours: 0,
}).ok === false, 'career grade readback must match the append-only receipt chain');
assert.ok(validateCharacterProfessionCareerProgressionLedgerV1({
  characterId, progressions: [progression, progression], nowWorldHours: 0,
}).ok === false, 'one character cannot have duplicate career records for the same definition');
assert.ok(validateProfessionCareerProgressionForDefinitionV1({
  progression: { ...progression, professionDefinitionVersion: profession.definitionVersion + 1 },
  profession, nowWorldHours: 0,
}).length > 0, 'career progression remains pinned to the exact Profession Definition version');

console.log('V513 profession career progression rules passed');
