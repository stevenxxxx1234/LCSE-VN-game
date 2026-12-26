import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const characterStore = read('../stores/useCharacterStore.ts');
const professionalService = read('../services/professionalService.ts');
const promotionService = read('../services/professionCareerProgressionService.ts');
const candidateEligibility = read('../domain/professionJobProfileCandidateEligibility.ts');
const careerRules = read('../domain/professionCareerProgressionRules.ts');
const commands = read('../domain/gameCommand.ts');

assert.match(characterStore, /validateCharacterProfessionCareerProgressionLedgerV1/);
assert.match(characterStore, /rawCareerProgressions/);
assert.match(characterStore, /职业生涯等级记录不能通过通用 upsert 导入或覆盖/);
assert.match(characterStore, /职业生涯等级记录不能通过主角初始化注入/);
assert.match(characterStore, /profession-career:progression-ledger:store/);
assert.match(characterStore, /profession:hire-contract/);
assert.match(characterStore, /after\.promotionReceipts\.length !== before\.promotionReceipts\.length \+ 1/);

assert.match(professionalService, /createProfessionCareerProgressionV1/);
assert.match(professionalService, /fingerprintProfessionCareerEvidenceV1/);
assert.match(professionalService, /latestProfileEligibility\?\.status === 'ELIGIBLE'/);
assert.match(professionalService, /professionCareerProgressions/);
assert.match(professionalService, /PROFESSION_CAREER_DEFINITION_VERSION_MIGRATION_REQUIRED/);
assert.match(professionalService, /origin: 'profession:hire-contract'/);

assert.match(candidateEligibility, /resolveCharacterProfessionCareerProgressionV1/);
assert.match(candidateEligibility, /PROFESSION_CAREER_DEFINITION_VERSION_MIGRATION_REQUIRED/);
assert.match(candidateEligibility, /PROFESSION_CAREER_GRADE_INSUFFICIENT/);
assert.match(candidateEligibility, /Profession\.tier/);

assert.match(promotionService, /executeAuthoritativeMutation/);
assert.match(promotionService, /character\.profession-career\.progress/);
assert.match(promotionService, /profession-career:progression-ledger:store/);
assert.doesNotMatch(promotionService, /verifiedServiceHours\\s*:/, 'service-hour evidence is not caller-supplied');
assert.match(promotionService, /PROFESSION_CAREER_PROMOTION_READBACK_FAILED/);
assert.doesNotMatch(promotionService, /organizationPositionTier\s*=/);
assert.doesNotMatch(promotionService, /annualSalary\s*=/);

assert.match(careerRules, /currentCareerGrade/);
assert.match(careerRules, /minimumServiceHours/);
assert.match(careerRules, /PROFESSION_CAREER_SERVICE_HOURS_NOT_MATERIALIZED/);
assert.doesNotMatch(careerRules, /organizationPositionTier/);
assert.doesNotMatch(careerRules, /profession\.tier/);
assert.match(commands, /character\.profession-career\.progress/);

console.log('V513 profession career store integration guards passed');
