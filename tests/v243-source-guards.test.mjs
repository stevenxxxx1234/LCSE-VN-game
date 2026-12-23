import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const action = read('../services/actionHandler.ts');
const character = read('../components/CharacterScreen.tsx');
const inventory = read('../components/InventoryScreen.tsx');
const equipment = read('../domain/itemTransaction.ts');
const lifecycle = read('../services/characterLifecycle.ts');
const types = read('../types.ts');
const calculator = read('../services/systemCalculator.ts');
const numericRules = read('../domain/numericRulePack.ts');
const gemini = read('../services/geminiProvider.ts');
const openAi = read('../services/openAICompatibleProvider.ts');
const portraitModal = read('../components/PortraitLibraryModal.tsx');

const narrative = action.slice(action.indexOf('async function processNarrativeAction'), action.indexOf('async function processSimulationAction'));
assert.doesNotMatch(narrative, /generateSpeech\(/, 'speech generation must not run inside the rollback-capable narrative pipeline');
const playerAction = action.slice(action.indexOf('export async function processPlayerAction'), action.indexOf('export async function handleStoryCruiseAction'));
assert.ok(playerAction.indexOf('await commitTurnTransaction(transactionId!)') < playerAction.indexOf('schedulePostCommitEroticSpeech(narrativeOutcome)'), 'narrative must commit before independent TTS starts');
assert.match(playerAction, /mayRollbackTransaction\s*&&\s*!turnCommitted/, 'committed turns cannot enter the rollback branch');
assert.doesNotMatch(playerAction, /await\s+generateSpeech\(/, 'game turn must not wait for TTS');
assert.match(action, /function schedulePostCommitEroticSpeech[\s\S]*?attachAudioToStorySegment\(/, 'TTS projection attaches by stable segment ID');
assert.match(action, /schedulePostCommitEroticStatusRefresh\(narrativeOutcome\.statusRefresh\)/, 'female status-card projection starts independently after commit');
assert.ok(playerAction.indexOf('schedulePostCommitEroticStatusRefresh(narrativeOutcome.statusRefresh)') < playerAction.indexOf('advanceWorldAfterCommittedNarrative('), 'status AI can start independently of world time');
assert.match(action, /async function advanceWorldAfterCommittedNarrative[\s\S]*?runPostCommitInternalProjection[\s\S]*?advanceTimeAndWorld\(hoursToAdvance\)/, 'world simulation uses a hidden post-commit rollback point and cannot revert the scene');
assert.match(action, /async function projectCommittedNarrativeRelationships[\s\S]*?runPostCommitInternalProjection/);
assert.doesNotMatch(narrative, /updateAffinitiesFromStory|synchronizeRelationEdgesFromCharacters/, 'relationship projections cannot roll back accepted text');

assert.match(character, /canWearEroticAttire\s*=\s*!isProtagonist\s*&&\s*isFemaleSex\(character\.gender\)/, 'erotic attire slots belong to all female NPCs, independent of charm');
assert.doesNotMatch(character, /baseCharm\s*>=\s*70/, 'charm tier must not hide female NPC slots');
assert.match(character, /上传立绘\s*\/\s*管理男女立绘库/, 'portrait upload/library entry remains prominent in the character panel');
assert.match(character, /<PortraitLibraryModal targetCharacter=\{character\}/, 'portrait library modal remains mounted from the character panel');
const picker = inventory.slice(inventory.indexOf('const filteredInventory'), inventory.indexOf('const handleEquipAndClose'));
assert.match(picker, /allowedTypes\.includes\(item\.type\)/, 'each erotic attire slot must filter its exact item type');
assert.doesNotMatch(picker, /category\s*===\s*ItemCategory\.EROTIC_ATTIRE/, 'erotic slot pickers cannot mix lingerie and stockings');
assert.match(equipment, /canCharacterUseEroticAttireSlots\(targets\[0\],\s*slot,\s*protagonistId\)/, 'authoritative equip planner enforces female-NPC-only rule');
assert.match(equipment, /Number\(target\.charm\) < 70/, 'authoritative equip planner enforces the female-NPC charm threshold');
assert.match(lifecycle, /delete cards\[characterName\]/, 'full character purge continues removing the female NPC erotic status card');
assert.match(lifecycle, /_internal_removeCharacter\(characterName, true\)/, 'full character purge continues removing the character identity');
assert.match(types, /LINGERIE = '情爱内衣'/);
assert.match(types, /STOCKINGS = '情爱丝袜'/);
assert.match(calculator, /case ItemCategory\.EROTIC_ATTIRE:[\s\S]*?charmBonus = Math\.round\(grade\.tier \* ITEM_NUMERIC_RULES_V1\.attireCharmPerTierAndRarity \* grade\.rarityTier\)/, 'erotic attire charm bonus calculation remains wired through the numeric rule pack');
assert.match(numericRules, /attireCharmPerTierAndRarity:\s*2/, 'numeric rule pack preserves the original erotic attire coefficient');
assert.match(calculator, /if \(name\.includes\('露乳'\)\)[\s\S]*?if \(name\.includes\('黑丝袜'\)\)/, 'erotic-tag generation remains intact');
for (const [providerName, provider] of [['Gemini', gemini], ['OpenAI', openAi]]) {
  assert.match(provider, /情爱内衣:[\s\S]*?eroticTags/);
  assert.match(provider, /情爱丝袜:[\s\S]*?eroticTags/);
  assert.match(provider, /当前情爱妆扮与加成/);
}
assert.match(portraitModal, /男性立绘库/);
assert.match(portraitModal, /女性立绘库/);
assert.match(portraitModal, /上传并保存整组立绘/);
assert.match(portraitModal, /替换上半身/);
assert.match(portraitModal, /替换全身/);
assert.match(portraitModal, /删除资源组/);

console.log('V20.43 source guards: TTS commit boundary, portrait manager visibility, female-NPC-only erotic slots, and full-purge cleanup passed.');
