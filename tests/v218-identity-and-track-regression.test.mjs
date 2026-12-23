import assert from 'node:assert/strict';
import fs from 'node:fs';
const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

const action = read('services/actionHandler.ts');
const lifecycle = read('services/characterLifecycle.ts');
const engine = read('services/interactionEngine.ts');
const calculator = read('services/systemCalculator.ts');
const driftRules = read('domain/affinityDriftRules.ts');
const affinityRules = read('domain/affinityRules.ts');
const relationshipTypes = read('types.ts');
const characterScreen = read('components/CharacterScreen.tsx');
const socialGraphScreen = read('components/SocialGraphScreen.tsx');
const ui = read('components/CharacterScreen.tsx');

// Gender is identity-defining: no code path may mutate the existing Character.gender.
const genderApi = action.match(/export async function changeCharacterGender[\s\S]*?\n}\n/);
assert.ok(genderApi, 'legacy gender API remains explicitly guarded');
assert.match(genderApi[0], /throw new Error\('人物性别不可直接修改/);
assert.doesNotMatch(genderApi[0], /_internal_updateCharacter|sanitizeAndCalculateStats|upsertCard/);
assert.match(ui, /vn-gender-replace/);
assert.match(ui, /replaceCharacterWithGenderForm/);

// Replacement must purge first, release the purged name, and never wait for generation success.
const replacement = action.match(/export async function replaceCharacterWithGenderForm[\s\S]*?\n}\n/);
assert.ok(replacement);
assert.match(replacement[0], /assertUniqueCharacterDisplayName\(currentCharacters, form\.name, oldCharacter\.characterId\)/);
assert.doesNotMatch(replacement[0], /newName === oldName/);
assert.match(replacement[0], /await characterLifecycle\.purgeCharacterCompletely\(oldName\)/);
assert.ok(replacement[0].indexOf('purgeCharacterCompletely(oldName)') < replacement[0].indexOf('createCharacterFromTempForm('));
assert.doesNotMatch(replacement[0], /replaceExistingCharacterName/);
assert.match(ui, /name: '',[\s\S]*?gender: d\.to/);
assert.doesNotMatch(ui, /tempForm\.name\.trim\(\) === genderModal\.name/);
assert.match(ui, /placeholder="可沿用原姓名；也可输入其他未被占用的姓名"/);
assert.match(lifecycle, /fully purged identity leaves no name reservation/);
assert.doesNotMatch(lifecycle, /先完成新人物生成与基础校验，再进行旧人物删除/);
assert.match(lifecycle, /_internal_removeCharacter\(characterName, true\)/);
const characterStore = read('stores/useCharacterStore.ts');
assert.match(characterStore, /_internal_removeCharacter: \(name: string, forcePurge = false\)/);
assert.match(characterStore, /if \(!forcePurge && \(personalBag.length > 0 \|\| equippedItems.length > 0\)\)/);
assert.match(characterStore, /delete nextInventories\[char\.characterId \|\| ''\]/);
assert.match(lifecycle, /discardedPersonalBagCount/);
assert.match(lifecycle, /worldEvents: \(world\.worldEvents \|\| \[\]\)\.filter/);
assert.match(lifecycle, /charactersInScene: \(segment\.charactersInScene \|\| \[\]\)\.filter/);
assert.match(lifecycle, /useTurnHistoryStore\.getState\(\)\.clearSnapshots\(\)/);
assert.match(lifecycle, /applications = \(f\.applications \|\| \[\]\)\.filter/);
assert.match(lifecycle, /scrubCharacterPurgeReferences/);
assert.match(action, /await processPlayerAction\(prompt, false, \{ generateText: true, hoursToAdvance: 0/);
assert.match(action, /_setStoryHistory\(useGameStore\.getState\(\)\.storyHistory\.slice\(0, -1\)\)/);

// One relationship, one numeric value: mode scales only the submitted delta.
assert.match(affinityRules, /normalizeAffinityRecords/);
assert.match(affinityRules, /calculateModeAffinityDelta/);
assert.match(engine, /calculateModeAffinityDelta\(value, deltaMode\)/);
assert.match(engine, /isEroticAffinityPair\(mode, sourceChar\.characterId, targetChar\.characterId, protagonistId/);
assert.match(engine, /updateAffinitiesFromStory\(storySegment: StorySegment, allCharacters: Character\[\], mode:/);
assert.doesNotMatch(engine, /aff\.track|row\.track/);
assert.match(driftRules, /row\.targetName === targetName/);
assert.doesNotMatch(driftRules, /row\.track/);
assert.doesNotMatch(calculator, /if \(track === 'erotic'\)/);
assert.doesNotMatch(relationshipTypes, /AFFECTION|INTIMACY|TRUE_LOVE|ETERNAL|普通轨道|情爱轨道/);
assert.doesNotMatch(`${characterScreen}\n${socialGraphScreen}`, /RelationshipState\.(AFFECTION|INTIMACY|TRUE_LOVE|ETERNAL)/);
assert.match(action, /projectCommittedNarrativeRelationships[\s\S]*?updateAffinitiesFromStory\([\s\S]*?mode === 'interaction' \? 'erotic' : 'story'/);
assert.doesNotMatch(action.slice(action.indexOf('async function processNarrativeAction'), action.indexOf('async function processSimulationAction')), /updateAffinitiesFromStory/);
assert.match(action, /return processPlayerAction\(request\.prompt, request\.mode === 'erotic'/, 'mode-specific action pipeline routing remains');

console.log('V20.36 identity purge and single-relationship regression guards passed');
