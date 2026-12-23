import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);

const identity = require('../.test-build/domain/characterIdentity.js');
const ecs = require('../.test-build/services/ecsManager.js').ecsManager;
const commands = require('../.test-build/domain/gameCommand.js');
const proposals = require('../.test-build/domain/actionProposal.js');
const equipment = require('../.test-build/domain/equipmentRules.js');
const scheduler = require('../.test-build/domain/worldScheduler.js');
const combat = require('../.test-build/services/combatCalculator.js');
const types = require('../.test-build/types.js');

// Stable identity: old saves get reproducible migration IDs; rename does not change identity.
const legacyA = identity.createLegacyCharacterId('林青', '林青');
assert.equal(legacyA, identity.createLegacyCharacterId('林青', '林青'));
assert.equal(identity.isValidCharacterId(identity.createCharacterId()), true);

// ECS indexes by stable ID but still accepts legacy display-name lookups and snapshots.
ecs.clear();
const character = {
  characterId: identity.createCharacterId(), entityVersion: 1, name: '林青', gender: '女性',
  location: { countryName: '天元国', cityName: '云城' }, isFollowed: true,
  portraitUrl: 'blob:temporary', fullBodyPortraitUrl: 'blob:temporary-full',
};
ecs.addEntity({ id: 'legacy-name', components: { character } });
assert.equal(ecs.getComponent(character.characterId, 'character').name, '林青');
assert.equal(ecs.getComponent('林青', 'character').characterId, character.characterId);
const saved = ecs.toJSON();
assert.equal(saved['林青'].id, '林青', 'old snapshot key remains name-based');
assert.equal(saved['林青'].components.character.characterId, character.characterId);
assert.equal(Object.hasOwn(saved['林青'].components.character, 'portraitUrl'), false);
ecs.updateComponent(character.characterId, 'character', { name: '林青岚' });
assert.equal(ecs.getComponent(character.characterId, 'character').name, '林青岚');
assert.equal(ecs.getComponent('林青', 'character'), undefined);
assert.equal(ecs.getComponent('林青岚', 'character').characterId, character.characterId);
ecs.fromJSON({ oldNpc: { id: 'oldNpc', components: { character: { name: '旧版 NPC', isFollowed: false } } } });
const migrated = ecs.getComponent('旧版 NPC', 'character');
assert.equal(migrated.characterId, identity.createLegacyCharacterId('oldNpc', '旧版 NPC'));
assert.equal(migrated.entityVersion, 0);
const beforeMalformedRestore = ecs.getAllEntitiesWithComponent('character').map(item => item.components.character.name);
assert.throws(() => ecs.fromJSON({
  a: { id: 'a', components: { character: { name: '同名' } } },
  b: { id: 'b', components: { character: { name: '同名' } } },
}), /重复姓名/);
assert.deepEqual(ecs.getAllEntitiesWithComponent('character').map(item => item.components.character.name), beforeMalformedRestore, 'invalid restore must be atomic and preserve the prior ECS');

// GameCommand: strict input, world/entity optimistic checks, and in-process idempotency.
const executor = new commands.GameCommandExecutor();
let worldVersion = 4;
let entityVersion = 2;
let writes = 0;
const context = {
  getWorldVersion: () => worldVersion,
  getEntityVersion: id => id === 'char_12345678' ? entityVersion : undefined,
  incrementWorldVersion: () => { worldVersion += 1; },
};
const command = commands.createGameCommand({
  commandType: 'character.update', targetId: 'char_12345678', expectedWorldVersion: 4,
  expectedEntityVersion: 2, origin: 'test', commandId: 'cmd-test-0001', eventId: 'evt-test-0001',
});
assert.equal(commands.validateGameCommand(command).ok, true);
assert.equal(executor.execute(command, context, () => { writes += 1; entityVersion += 1; return 'ok'; }), 'ok');
assert.equal(executor.execute(command, context, () => { writes += 1; return 'bad'; }), 'ok');
assert.equal(writes, 1, 'duplicate commands must not write twice');
assert.equal(executor.execute({ ...command, createdAt: command.createdAt + 10, eventId: 'evt-retry-different' }, context, () => { writes += 1; return 'not-written'; }), 'ok', 'delivery metadata may differ when a command is retried');
assert.throws(() => executor.execute({ ...command, parameters: { altered: true } }, context, () => { writes += 1; }), commands.GameCommandConflictError, 'same ID with a different payload must be rejected');
assert.equal(worldVersion, 5);
executor.clearProcessCache();
const retryAfterRollback = { ...command, commandId: 'cmd-after-rollback', expectedWorldVersion: 5, expectedEntityVersion: 3 };
assert.equal(executor.execute(retryAfterRollback, context, () => { writes += 1; entityVersion += 1; return 'retry-ok'; }), 'retry-ok');
assert.equal(worldVersion, 6, 'command cache can be cleared after rollback to permit a safe retry');
const stale = commands.createGameCommand({ commandType: 'character.update', targetId: 'char_12345678', expectedWorldVersion: 4, expectedEntityVersion: 3, origin: 'stale' });
assert.throws(() => executor.execute(stale, context, () => { writes += 1; }), commands.GameCommandConflictError);
assert.equal(writes, 2, 'stale command must not reach handler');

// ActionProposal is narrow: only narrative profile strings survive adaptation.
const proposal = proposals.createNarrativeActionProposal({
  requestId: 'req-1', mode: 'story', intent: '问候', narrativeDraft: '你好', targetCharacterId: character.characterId,
  legacyCharacterUpdate: {
    description: '新的背景描述', motivation: '寻找线索',
    assets: { currency: 999999 }, equipment: { weapon: { id: 'fake' } },
    affinities: [{ targetName: 'NPC', affinityValue: 100 }], combatStats: { strengthEP: 999999 },
  },
});
assert.equal(proposals.validateActionProposal(proposal, [character.characterId]).ok, true);
assert.deepEqual(Object.keys(proposal.changes[0].patch).sort(), ['description', 'motivation']);
const base = { characterId: character.characterId, description: 'old', motivation: 'old goal', assets: { currency: 5 } };
const applied = proposals.applyActionProposalProfilePatch(base, proposal);
assert.equal(applied.description, '新的背景描述');
assert.deepEqual(applied.assets, { currency: 5 }, 'proposal cannot touch economy fields');
assert.equal(proposals.validateActionProposal({ ...proposal, changes: [{ ...proposal.changes[0], patch: { assets: { currency: 0 } } }] }, [character.characterId]).ok, false);
assert.equal(proposals.validateActionProposal(proposal, []).ok, false, 'unknown identity must fail closed');

// Equipment validation runs below the UI: ownership, slot compatibility, duplication.
const sword = { id: 'i-sword', name: '练习剑', type: types.ItemType.SINGLE_HANDED_WEAPON };
const wrong = equipment.validateEquipRequest({ item: sword, slot: types.EquipmentSlot.SHOES, inventory: [sword], allCharacters: [{ name: '主角', equipment: {} }], targetCharacterName: '主角' });
assert.equal(wrong.ok, false);
assert.equal(equipment.validateEquipRequest({ item: sword, slot: types.EquipmentSlot.LEFT_HAND, inventory: [sword], allCharacters: [{ name: '主角', equipment: {} }], targetCharacterName: '主角' }).ok, true);
assert.equal(equipment.validateEquipRequest({ item: sword, slot: types.EquipmentSlot.LEFT_HAND, inventory: [], allCharacters: [{ name: '主角', equipment: {} }], targetCharacterName: '主角' }).ok, false);
assert.equal(equipment.validateEquipRequest({ item: sword, slot: types.EquipmentSlot.LEFT_HAND, inventory: [sword], allCharacters: [{ name: '主角', equipment: {} }, { name: 'NPC', equipment: { [types.EquipmentSlot.RIGHT_HAND]: sword } }], targetCharacterName: '主角' }).ok, false);

// Scheduler: deterministic LOD tiers and weekly schedule location/activity projection.
const npc = {
  characterId: 'char_abcdefgh', name: '值班 NPC', isFollowed: true, location: { countryName: '天元国', cityName: '云城' },
  lastWorldSimulationAt: 0,
  professions: [{ id: 'guard', schedule: { priority: 2, blocks: [{ daysOfWeek: [0], startHour: 8, endHour: 12, activity: '巡逻', location: { countryName: '天元国', cityName: '城门' } }] } }],
};
assert.equal(scheduler.classifyNpcSimulationLod({ character: npc, focusCharacterIds: [npc.characterId], nearbyCharacterIds: [] }), 0);
assert.equal(scheduler.classifyNpcSimulationLod({ character: npc, focusCharacterIds: [], nearbyCharacterIds: [npc.characterId] }), 1);
const plan = scheduler.planNpcScheduleUpdates({ characters: [npc], worldHour: 9, focusCharacterIds: [npc.characterId] });
assert.equal(plan.length, 1);
assert.equal(plan[0].activity, '巡逻');
assert.deepEqual(plan[0].location, { countryName: '天元国', cityName: '城门' });
assert.equal(scheduler.planNpcScheduleUpdates({ characters: [npc], worldHour: 2, focusCharacterIds: [] }).length, 0, 'background LOD obeys its lower simulation frequency');

// Deterministic combat: attributes/equipment-derived totals in, capped hit and DR curve out.
const stats = {
  totalHitRate: 250, totalDodgeRate: 5,
  totalPhysicalDamage: 30, totalEnergyDamage: 22, totalMentalDamage: 15,
  totalExternalDamageReduction: 50, totalInternalDamageReduction: 25,
  totalExternalHealth: 100, totalInternalHealth: 80,
};
const attacker = { characterId: 'char_attacker1', name: '攻击者', combatStats: stats, combatStatus: 'active' };
const defender = { characterId: 'char_defender1', name: '防御者', combatStats: { ...stats, totalDodgeRate: 10 }, combatResources: { currentExternalHealth: 100, currentInternalHealth: 80 }, combatStatus: 'active' };
const attackInput = { commandId: 'combat-seed-01', attacker, defender, damageType: types.DamageType.PHYSICAL };
const attack1 = combat.resolveBasicAttack(attackInput);
const attack2 = combat.resolveBasicAttack(attackInput);
assert.deepEqual(attack1, attack2, 'same command seed must resolve identically');
assert.equal(attack1.hitChance, 95, 'hit probability is capped');
assert.equal(attack1.damage, 20, 'resistance uses diminishing-return curve');
assert.equal(attack1.remainingExternalHealth, 80);
assert.equal(attack1.defeated, false);
assert.throws(() => combat.resolveBasicAttack({ ...attackInput, attacker: { ...attacker, characterId: defender.characterId } }), /cannot attack itself/);
assert.throws(() => combat.resolveBasicAttack({ ...attackInput, defender: { ...defender, combatStats: { ...stats, totalInternalHealth: Number.NaN } } }), /Invalid combat stat/);
assert.throws(() => combat.resolveBasicAttack({ ...attackInput, damageType: 'unknown' }), /Unsupported damage type/);

console.log('V20.3.0 domain tests: stable ID migration/rename, fail-closed snapshots, GameCommand conflicts/idempotency, ActionProposal allowlist, equipment validation, NPC LOD/schedules, deterministic combat — all passed.');
