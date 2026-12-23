import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const work = require('../.test-build/domain/npcWorkRules.js');

const base = {
  characterId: 'char_work_npc_0001', name: '工作测试 NPC', lifeStatus: 'alive',
  location: { countryName: '东洲', cityName: '临江城' },
  combatStats: { cultivationLevel: { tier: 0, subTier: 1 } },
  skills: [{ id: 'skill_tailor_1', name: '裁缝', type: '生活', tier: 1, subTier: 1, currentEP: 0,
    category: 'life_profession', subCategory: '服装制作' }],
  professions: [{ id: 'contract_tailor_1', name: '裁缝师', description: '服装制作岗位', type: '生活', tier: 1,
    annualSalary: 1200, employerName: '临江商会', employerFactionId: 'faction_trade_1', jobOpeningId: 'opening_tailor_1',
    linkedSkillId: 'skill_tailor_1', linkedSkillCategory: 'life_profession', linkedSkillSubCategory: '服装制作', contractStatus: 'active',
    schedule: { blocks: [{ daysOfWeek: [0], startHour: 9, endHour: 17, activity: '工作', location: { countryName: '东洲', cityName: '临江城' } }] } }],
};

const contract = work.resolveNpcWorkShiftContract(base, 10);
assert.ok(contract, 'active, qualified contract + explicit work shift + known matching location yields a candidate');
assert.equal(contract.shiftStartWorldHours, 9);
assert.equal(contract.shiftEndWorldHours, 17);
assert.equal(work.validateNpcWorkShiftContract(base, contract, 10).ok, true);
const identity = work.createNpcWorkShiftCommandIdentity(contract);
assert.equal(identity.commandId, work.createNpcWorkShiftCommandIdentity(contract).commandId, 'semantic command identity is stable across attempts');
assert.equal(identity.taskId, `npc.work.shift:${contract.contractId}`);
assert.equal(work.validateNpcWorkShiftContract({ ...base, lifeStatus: 'deceased' }, contract, 10).ok, false);
assert.equal(work.validateNpcWorkShiftContract({ ...base, location: { countryName: '东洲', cityName: '别处' } }, contract, 10).ok, false);
assert.equal(work.validateNpcWorkShiftContract({ ...base, skills: [{ ...base.skills[0], tier: 0 }] }, contract, 10).ok, false);
assert.equal(work.validateNpcWorkShiftContract({ ...base, professions: [{ ...base.professions[0], annualSalary: 9999 }] }, contract, 10).ok, false,
  'changed contract terms invalidate the snapshot');
assert.equal(work.validateNpcWorkShiftContract(base, { ...contract, snapshotFingerprint: 'stale' }, 10).state, 'CONFLICT');
const editedSchedule = { ...base, professions: [{ ...base.professions[0], schedule: { blocks: [{ daysOfWeek: [0], startHour: 10, endHour: 18, activity: '工作', location: base.location }] } }] };
assert.equal(work.validateNpcWorkShiftContract(editedSchedule, contract, 10).state, 'CONFLICT', 'schedule edits invalidate a prepared shift contract');
assert.equal(work.resolveNpcWorkShiftContract(base, 8), null, 'outside scheduled hours is not work attendance');
assert.equal(work.resolveNpcWorkShiftContract({ ...base, professions: [{ ...base.professions[0], schedule: { blocks: [
  { daysOfWeek: [0], startHour: 9, endHour: 12, activity: '工作', location: base.location },
  { daysOfWeek: [0], startHour: 11, endHour: 17, activity: '工作', location: base.location },
] } }] }, 11), null, 'overlapping work shifts are ambiguous and fail closed');
const overnight = { ...base, professions: [{ ...base.professions[0], schedule: { blocks: [{ daysOfWeek: [6], startHour: 22, endHour: 2, activity: '工作', location: base.location }] } }] };
const overnightContract = work.resolveNpcWorkShiftContract(overnight, 169);
assert.ok(overnightContract, 'overnight shift continues across the week boundary when its explicit location matches');
assert.equal(overnightContract.shiftStartWorldHours, 166);
assert.equal(overnightContract.shiftEndWorldHours, 170);
assert.equal(work.resolveNpcWorkShiftContract({ ...base, location: undefined }, 10), null, 'unknown location cannot prove attendance');
assert.equal(work.resolveNpcWorkShiftContract({ ...base, professions: [base.professions[0], { ...base.professions[0], id: 'contract_2' }] }, 10), null,
  'multiple active contracts require explicit arbitration and are not guessed');
assert.equal(work.resolveNpcWorkShiftContract({ ...base, professions: [{ ...base.professions[0], contractStatus: 'terminated' }] }, 10), null);
assert.equal(work.resolveNpcWorkShiftContract({ ...base, professions: [{ ...base.professions[0], schedule: { blocks: [{ daysOfWeek: [0], startHour: 9, endHour: 17, activity: '自由活动', location: base.location }] } }] }, 10), null,
  'generic schedule activity is not reinterpreted as work');
assert.equal(work.resolveNpcWorkShiftContract({ ...base, professions: [{ ...base.professions[0], schedule: { blocks: [{ daysOfWeek: [0], startHour: 9, endHour: 17, activity: '工作' }] } }] }, 10), null,
  'a work label without an explicit location is not enough to prove attendance');
const candidates = Array.from({ length: 40 }, (_, index) => ({ contract: { actorCharacterId: `npc_${index}` } }));
const admitted = new Set();
for (let tick = 0; tick < 9; tick += 1) {
  const selected = work.selectNpcWorkShiftCandidates(candidates, tick);
  assert.equal(selected.length, 32, 'bounded admission never exceeds the per-Tick action budget');
  for (const row of selected) admitted.add(row.contract.actorCharacterId);
}
assert.equal(admitted.size, 40, 'rotating admission serves every eligible NPC within nine consecutive hourly Ticks');
assert.deepEqual(work.selectNpcWorkShiftCandidates(candidates, 0.5).map(row => row.contract.actorCharacterId),
  work.selectNpcWorkShiftCandidates(candidates, 0).map(row => row.contract.actorCharacterId),
  'sub-hour world-time checkpoints remain deterministic');
console.log('V20.71 NPC work-shift contract: employment identity, qualification, exact schedule, location, stale evidence and fail-closed ambiguity — PASS');
