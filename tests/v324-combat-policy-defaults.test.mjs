import assert from 'node:assert/strict';
import { COMBAT_POLICY_DEFAULTS_V1, getDefaultCombatSkillAward, resolveCombatEscape, resolveSparringStop, resolveSparringAffinityGain, resolveRansomAcceptance } from '../.test-build/domain/combatEncounterPolicy.js';
const p = COMBAT_POLICY_DEFAULTS_V1;
assert.equal(p.schemaVersion, 1);
assert.equal(p.escape.bands.length, 6);
assert.equal(p.battleSkill.tierThresholds.length, 12);
assert.equal(p.battleSkill.masteryThresholds.length, 5);
assert.deepEqual(p.battleSkill.masteryNames, ['初识','熟练','精通','化境','宗师']);
assert.equal(getDefaultCombatSkillAward('standard','win'), 24);
assert.equal(getDefaultCombatSkillAward('standard','loss'), 16);
assert.equal(getDefaultCombatSkillAward('standard','draw'), 12);
assert.equal(getDefaultCombatSkillAward('standard','escaped'), 8);
assert.equal(getDefaultCombatSkillAward('sparring','win'), 10);
assert.equal(getDefaultCombatSkillAward('sparring','escaped'), 0);
assert.equal(resolveCombatEscape({actorAgility: 16,pursuerAgility:10,deterministicRollBasisPoints:8999,rules:p.escape}).escaped,true);
assert.equal(resolveCombatEscape({actorAgility:4,pursuerAgility:10,deterministicRollBasisPoints:500,rules:p.escape}).escaped,false);
const stop = resolveSparringStop({attackerExternal:20,attackerInternal:100,attackerMaxExternal:100,attackerMaxInternal:100,defenderExternal:90,defenderInternal:100,defenderMaxExternal:100,defenderMaxInternal:100});
assert.equal(stop.stop,true); assert.equal(stop.attackerExternal,30); assert.equal(stop.attackerReached,true);
assert.deepEqual(resolveSparringAffinityGain({actorInterest:100,recipientInterest:0}),{actorGain:6,recipientGain:2});
assert.throws(()=>resolveSparringStop({attackerExternal:-1,attackerInternal:1,attackerMaxExternal:100,attackerMaxInternal:100,defenderExternal:90,defenderInternal:100,defenderMaxExternal:100,defenderMaxInternal:100}));
console.log('V20.68.8 versioned combat defaults, escape mapping, 12-tier/five-realm growth, sparring stop and directional affinity schedule passed.');

import { readFileSync } from 'node:fs';
const combatService = readFileSync(new URL('../services/combatService.ts', import.meta.url), 'utf8');
const combatUi = readFileSync(new URL('../components/CharacterScreen.tsx', import.meta.url), 'utf8');
assert.match(combatService, /resolveSparringStop\(/u);
assert.match(combatService, /getDefaultCombatSkillAward\(encounterIntent/u);
assert.match(combatService, /export async function executeCombatEscape/u);
assert.match(combatService, /resolveCombatEscape\(/u);
assert.match(combatService, /battleSkillProgression/u);
assert.match(combatUi, /尝试逃跑（按敏捷差判定）/u);
assert.match(combatUi, /生命降至各自上限30%时点到为止/u);

assert.deepEqual(resolveRansomAcceptance({demandedValue:100,payerLiquidCurrency:1000,payerAssetValue:0,factionAvailableValue:0,deterministicRollBasisPoints:9999}),
  {accepted:true,willingnessCeiling:250,acceptanceBasisPoints:10000});
assert.equal(resolveRansomAcceptance({demandedValue:300,payerLiquidCurrency:1000,payerAssetValue:0,factionAvailableValue:0,deterministicRollBasisPoints:0}).accepted,false);
