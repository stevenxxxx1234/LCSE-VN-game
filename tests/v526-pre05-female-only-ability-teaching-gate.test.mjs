import assert from 'node:assert/strict';
import fs from 'node:fs';

const source = fs.readFileSync(new URL('../services/abilityService.ts', import.meta.url), 'utf8');
const characterScreen = fs.readFileSync(new URL('../components/CharacterScreen.tsx', import.meta.url), 'utf8');
const inventoryScreen = fs.readFileSync(new URL('../components/InventoryScreen.tsx', import.meta.url), 'utf8');
const start = source.indexOf('export async function teachAbility(');
const end = source.indexOf('\n}', start);
assert.ok(start >= 0 && end > start, 'teachAbility service entry point must remain identifiable');
const body = source.slice(start, end);

const preflight = body.indexOf('assertDualCultivationAccess(teacher, ability)');
const mutation = body.indexOf('assertDualCultivationAccess(currentTeacher, latestAbility)');
const recipientLearning = body.indexOf('validateAbilityLearning(ability, buildAbilityLearningContext(recipient');
assert.ok(preflight >= 0 && preflight < recipientLearning,
  'the teaching actor must pass female-only eligibility before any teaching interaction is initiated');
assert.ok(mutation > preflight,
  'the teaching actor eligibility must be revalidated against authoritative state inside the command mutation');
assert.ok(body.includes('validateAbilityLearning(latestAbility, buildAbilityLearningContext(target'),
  'recipient learning eligibility remains independently validated at commit time');
assert.ok(body.includes('origin: \'ability:teach\''),
  'the established teaching command identity and transaction boundary remain unchanged');


// CharacterScreen must not expose female-NPC-only dual-cultivation insight
// branches to a male protagonist or male NPC; service guards remain authoritative.

assert.match(characterScreen, /canCreateDualCultivation = !isProtagonist && isFemaleSex\(character\.gender\)/,
  'only a female NPC character may receive dual-cultivation insight options; female protagonists are also excluded by the established femaleNpcOnly design');
assert.match(characterScreen, /sub === '双修'\) \|\| canCreateDualCultivation/,
  'male protagonists and male NPCs do not receive the secret-art dual-cultivation insight branch');
assert.match(characterScreen, /canCreateDualCultivation && <option value="dualCultivation">/,
  'the auxiliary-technique dual-cultivation branch is not rendered for ineligible characters');
assert.match(characterScreen, /const canCharacterUseAbility = \(ability: AbilityRecord\): boolean =>[\s\S]*?!techniqueIsFemaleOnly\(ability\) \|\| isFemaleSex\(character\.gender\)[\s\S]*?!techniqueIsFemaleNpcOnly\(ability\) \|\| \(!isProtagonist && isFemaleSex\(character\.gender\)\)/,
  'the CharacterScreen derives female-only and female-NPC-only access from character gender and protagonist identity');
assert.match(characterScreen, /disabled=\{!!busyKey \|\| !teachingTargetId \|\| !abilityAllowedByGender\}[\s\S]*?actionHandler\.teachAbility/,
  'the UI teaching action is absent as an enabled interaction for ineligible characters');
assert.match(characterScreen, /disabled=\{!!busyKey \|\| !abilityAllowedByGender\}[\s\S]*?actionHandler\.trainAbility/,
  'the UI training action is blocked for ineligible characters');

const combatPanelStart = characterScreen.indexOf('const CombatRoundPanel:');
const combatPanelEnd = characterScreen.indexOf('const ProfessionPanel:', combatPanelStart);
assert.ok(combatPanelStart >= 0 && combatPanelEnd > combatPanelStart, 'combat selection panel boundary must remain identifiable');
const combatPanel = characterScreen.slice(combatPanelStart, combatPanelEnd);
assert.match(combatPanel, /const femaleOnly = ability\.femaleOnly === true \|\| dualMarked[\s\S]*?const femaleNpcOnly = ability\.femaleNpcOnly === true \|\| dualMarked[\s\S]*?const genderEligible = \(!femaleOnly \|\| isFemaleSex\(character\.gender\)\)[\s\S]*?!isProtagonist && isFemaleSex\(character\.gender\)/,
  'combat ability options must filter female-only and female-NPC-only skills by gender and protagonist identity before rendering');
assert.match(combatPanel, /if \(selectedAbilityId && !combatAbilities\.some\(ability => ability\.id === selectedAbilityId\)\)[\s\S]*?setSelectedAbilityId\(''\)/,
  'a previously selected female-only combat ability is cleared when the actor becomes ineligible');

assert.match(inventoryScreen, /femaleOnlyEquipAllowed = item\.femaleOnly !== true \|\| isFemaleSex\(equipmentOwner\?\.gender\)/,
  'female-only equipment action eligibility is derived from the actual equipment owner, including the protagonist');
assert.match(inventoryScreen, /const canEquip = onEquip && femaleOnlyEquipAllowed && \(/,
  'the Equip action is not rendered for a non-female owner of a female-only item');
assert.match(inventoryScreen, /actionHandler\.transferItem\(item\.id, ownerCharacterId/,
  'female-only ownership transfer remains independently available and is not coupled to use/equip eligibility');
assert.match(inventoryScreen, /!ownerCharacterId && <button type="button" onClick=\{handleSell\}/,
  'the protagonist inventory sale action remains independent of female-only use/equip eligibility');



console.log('PRE-05/V526-01 female-only ability teaching actor gate — PASS');
