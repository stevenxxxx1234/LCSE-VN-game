import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const rules = require('../.test-build/domain/npcWorkRules.js');
const abilityService = readFileSync(new URL('../services/abilityService.ts', import.meta.url), 'utf8');
const actionHandler = readFileSync(new URL('../services/actionHandler.ts', import.meta.url), 'utf8');
const gameCommand = readFileSync(new URL('../domain/gameCommand.ts', import.meta.url), 'utf8');
const commands = require('../.test-build/domain/gameCommand.js');

const character = {
  characterId: 'npc_attendance_1', name: '到岗测试者', lifeStatus: 'alive',
  location: { countryName: '东洲', cityName: '临江城' },
  combatStats: { cultivationLevel: { tier: 0, subTier: 1 } },
  skills: [{ id: 'skill_tailor_1', name: '裁缝', type: '生活', tier: 1, subTier: 1, currentEP: 0,
    category: 'life_profession', subCategory: '服装制作' }],
  professions: [{ id: 'contract_1', name: '裁缝师', tier: 1, annualSalary: 1200, employerFactionId: 'faction_1',
    jobOpeningId: 'opening_1', linkedSkillId: 'skill_tailor_1', linkedSkillCategory: 'life_profession',
    linkedSkillSubCategory: '服装制作', contractStatus: 'active',
    schedule: { blocks: [{ daysOfWeek: [0], startHour: 9, endHour: 17, activity: '工作',
      location: { countryName: '东洲', cityName: '临江城' } }] } }],
};
const contract = rules.resolveNpcWorkShiftContract(character, 10);
assert.ok(contract);
assert.equal(rules.validateNpcWorkShiftContract(character, contract, 10).ok, true);
const identity = rules.createNpcWorkShiftCommandIdentity(contract);
assert.match(abilityService, /executeNpcWorkShiftDuringWorldTick/);
assert.match(abilityService, /commandType: 'npc\.work\.execute'/);
assert.match(abilityService, /outcome: 'shift_attended'/);
assert.match(abilityService, /appendRecordedCharacterEvent/);
assert.match(abilityService, /memory:npc-work-shift:/);
assert.match(abilityService, /NPC_WORK_SHIFT_POST_COMMAND_READBACK_MISMATCH/);
assert.match(abilityService, /matches.length !== 1 \|\| !matches\[0\]\.characterId/, 'duplicate or missing actor identity is rejected before execution');
const commandStart = abilityService.indexOf('parameters: { taskId: identity.taskId, contractId: contract.contractId,');
const commandEnd = abilityService.indexOf('mutate: execute,', commandStart);
assert.ok(commandStart >= 0 && commandEnd > commandStart, 'attendance command parameters are present');
assert.doesNotMatch(abilityService.slice(commandStart, commandEnd), /attendedAtWorldHours/, 'per-Tick timestamp must not change the semantic command fingerprint');

// A stable command ID is reused for the same shift. Different parent transaction
// attempts have distinct event IDs and changing world/entity versions, but the
// semantic command remains byte-for-byte equivalent and replays its first receipt.
const executor = new commands.GameCommandExecutor();
const makeAttendanceCommand = (eventId, worldVersion, entityVersion) => commands.createGameCommand({
  commandType: 'npc.work.execute', actorId: contract.actorCharacterId, targetId: contract.actorCharacterId,
  expectedWorldVersion: worldVersion, expectedEntityVersion: entityVersion,
  origin: 'npc:work-shift-attendance', commandId: identity.commandId, eventId,
  parameters: { taskId: identity.taskId, contractId: contract.contractId, professionId: contract.professionId,
    employerFactionId: contract.employerFactionId, jobOpeningId: contract.jobOpeningId, linkedSkillId: contract.linkedSkillId,
    shiftStartWorldHours: contract.shiftStartWorldHours, shiftEndWorldHours: contract.shiftEndWorldHours,
    outcome: 'shift_attended', snapshotFingerprint: contract.snapshotFingerprint, location: contract.location },
});
const firstCommand = makeAttendanceCommand('attempt-1', 10, 2);
const firstReceipt = executor.execute(firstCommand, {
  getWorldVersion: () => 10, getEntityVersion: () => 2, incrementWorldVersion: () => {},
}, () => ({ attendedAtWorldHours: 10, outcome: 'shift_attended' }));
const laterTickCommand = makeAttendanceCommand('attempt-2', 11, 3);
assert.equal(commands.fingerprintGameCommand(firstCommand), commands.fingerprintGameCommand(laterTickCommand));
assert.deepEqual(executor.getCompletedResult(laterTickCommand), { found: true, result: firstReceipt },
  'later Tick in the same shift replays the first attendance receipt rather than conflicting');
assert.match(actionHandler, /resolveNpcWorkShiftContract\(character, gameNow\.gameTimeInHours\)/);
assert.match(actionHandler, /await executeNpcWorkShiftDuringWorldTick/);
assert.match(actionHandler, /selectNpcWorkShiftCandidates\(workCandidates, gameNow\.gameTimeInHours\)/);
assert.match(gameCommand, /'npc\.work\.execute'/);
assert.doesNotMatch(abilityService, /work_output_created|productionQuantity|consumedMaterialIds|salaryLedger/,
  'attendance executor must not invent production or wage settlement');
console.log('V20.71 NPC work attendance: deterministic shift identity, command/event, timeline + memory readback, world-tick integration, no fabricated output/payroll — PASS');
